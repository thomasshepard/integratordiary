// Tests for the server function, with every outside service faked. Run from the repo root:
//   node --test _server/test/*.test.ts
// (Node 22.18 or newer runs .ts files directly. Deno works too: deno test _server/test/)
import { test } from "node:test";
import assert from "node:assert/strict";
import { handle, escapeHtml, notify, DEFAULT_FALLBACK_MODEL } from "../supabase/functions/diary/handler.ts";

type Call = { url: string; body: any; headers: Record<string, string> };

const REPORT = {
  stand: "Further along than most.",
  picks: [
    { title: "Quote writer", area: "quotes", what: "Drafts quotes.", hours_low: 2, hours_high: 5 },
    { title: "Lead replies", area: "calls", what: "Drafts first replies.", hours_low: 1, hours_high: 2 },
    { title: "Rain-day texts", area: "scheduling", what: "Drafts reschedule texts.", hours_low: 1, hours_high: 1 },
  ],
  prompt: "Ask me about my yard.",
  skip: ["Phone bots"],
  this_week: "Write one paragraph.",
};

// A fake fetch: records every call, answers Resend with resendStatus, the AI with REPORT
// (or with the statuses in aiStatus, one per AI call, until they run out),
// and Supabase with ok (cap checks say "under the cap").
function fakeFetch(opts: { resendStatus?: number; resendThrows?: boolean; aiFails?: boolean; aiStatus?: number[] } = {}) {
  const calls: Call[] = [];
  const aiStatus = [...(opts.aiStatus || [])];
  const f = (async (url: string, init: any = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ url, body, headers: init.headers || {} });
    if (url.startsWith("https://api.resend.com")) {
      if (opts.resendThrows) throw new Error("network down");
      return new Response(JSON.stringify({ id: "x" }), { status: opts.resendStatus ?? 200 });
    }
    if (url.includes("openrouter")) {
      if (opts.aiFails) return new Response("nope", { status: 500 });
      const st = aiStatus.shift();
      if (st) return new Response("nope", { status: st });
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(REPORT) } }] }), { status: 200 });
    }
    if (url.includes("/rpc/diary_bump")) return new Response("true", { status: 200 });
    return new Response(null, { status: 201 });
  }) as unknown as typeof fetch;
  return { f, calls, ai: () => calls.filter((c) => c.url.includes("openrouter")), resend: () => calls.filter((c) => c.url.startsWith("https://api.resend.com")) };
}

const BASE_ENV = {
  AI_API_KEY: "ai-key",
  AI_MODEL: "free-model",
  SUPABASE_URL: "https://db.example",
  SUPABASE_SERVICE_ROLE_KEY: "service-key",
};
const ALERT_ENV = { ...BASE_ENV, RESEND_API_KEY: "re_test", NOTIFY_TO: "owner@example.com" };

function post(path: string, body: unknown) {
  return new Request(`https://fn.example/functions/v1/diary${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "1.2.3.4" },
    body: JSON.stringify(body),
  });
}

const CHECK = {
  answers: {
    business: "Lawn care <script>alert(1)</script>",
    size: "1",
    week: ["quotes", "scheduling"],
    tools: ["phone"],
    handoff: "Quotes & estimates",
    ai_use: "weekly",
    tech: "like-it",
    budget: "under-50",
  },
  email: "visitor@example.com",
  subscribe: true,
};

test("AI check sends one alert with the answers, escaped in the HTML", async () => {
  const { f, resend } = fakeFetch();
  const r = await handle(post("/ai-check", CHECK), ALERT_ENV, f);
  assert.equal(r.status, 200);
  const sent = resend();
  assert.equal(sent.length, 1);
  const m = sent[0].body;
  assert.deepEqual(m.to, ["owner@example.com"]);
  assert.equal(m.from, "Integrator Diary <onboarding@resend.dev>");
  assert.equal(sent[0].headers.Authorization, "Bearer re_test");
  assert.match(m.subject, /^AI check: Lawn care .* \(visitor@example\.com\)$/);
  assert.equal(m.reply_to, "visitor@example.com");
  assert.ok(!m.html.includes("<script>"), "raw script tag must not reach the HTML");
  assert.ok(m.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(m.html.includes("Quotes &amp; estimates"));
  assert.ok(m.text.includes("Where the week goes: Quotes and estimates, Scheduling"));
  assert.ok(m.text.includes("Email: visitor@example.com"));
  assert.ok(m.text.includes("Wants new posts: Yes"));
  assert.ok(m.text.includes("1. Quote writer"));
  assert.ok(m.text.includes("Runs things on: Phone and texts"), "form codes become the labels the visitor saw");
  assert.ok(m.text.includes("Likes trying new tech"));
  assert.ok(m.text.includes("Under $50 a month"));
  assert.ok(m.html.includes("About 2 to 5 hrs a week back"));
  assert.ok(m.html.includes("Write one paragraph."));
});

test("AI check still returns the report when the alert email fails", async () => {
  for (const opts of [{ resendStatus: 500 }, { resendThrows: true }]) {
    const { f, resend } = fakeFetch(opts);
    const r = await handle(post("/ai-check", CHECK), ALERT_ENV, f);
    assert.equal(r.status, 200);
    const data = await r.json();
    assert.equal(data.report.picks[0].title, "Quote writer");
    assert.equal(resend().length, 1);
  }
});

test("AI check alert says the report failed when the AI call fails", async () => {
  const { f, resend } = fakeFetch({ aiFails: true });
  const r = await handle(post("/ai-check", CHECK), ALERT_ENV, f);
  assert.equal(r.status, 502);
  const m = resend()[0].body;
  assert.match(m.subject, /^AI check failed: /);
  assert.ok(m.text.includes("The AI call failed"));
});

test("no alert and no error when RESEND_API_KEY or NOTIFY_TO is missing", async () => {
  for (const env of [BASE_ENV, { ...BASE_ENV, RESEND_API_KEY: "re_test" }, { ...BASE_ENV, NOTIFY_TO: "owner@example.com" }]) {
    const { f, resend } = fakeFetch();
    const r1 = await handle(post("/ai-check", CHECK), env, f);
    const r2 = await handle(post("/subscribe", { email: "a@example.com", source: "/" }), env, f);
    const r3 = await handle(post("/ask", { name: "Pat", business: "HVAC", reach: "call", contact: "555", help: "", note: "" }), env, f);
    assert.deepEqual([r1.status, r2.status, r3.status], [200, 200, 200]);
    assert.equal(resend().length, 0);
  }
});

test("signup sends one alert and still succeeds if Resend is down", async () => {
  const ok = fakeFetch();
  const r = await handle(post("/subscribe", { email: "New@Example.com", source: "/posts/mowed-to-paid/" }), ALERT_ENV, ok.f);
  assert.equal(r.status, 200);
  const m = ok.resend()[0].body;
  assert.equal(m.subject, "New subscriber: new@example.com");
  assert.equal(m.reply_to, "new@example.com");
  assert.ok(m.text.includes("Signed up from: Post: Mowed to paid (https://integratordiary.com/posts/mowed-to-paid/)"));
  assert.ok(m.html.includes('href="https://integratordiary.com/posts/mowed-to-paid/"'));

  const down = fakeFetch({ resendThrows: true });
  const r2 = await handle(post("/subscribe", { email: "b@example.com", source: "/" }), ALERT_ENV, down.f);
  assert.equal(r2.status, 200);
});

test("ask form sends one alert with every field, escaped", async () => {
  const { f, resend } = fakeFetch();
  const r = await handle(post("/ask", {
    name: "Pat <b>",
    business: "HVAC\r\nBcc: someone",
    reach: "text",
    contact: "555-0100",
    help: "Quotes",
    note: "Call after 5 & before 8",
    writeup: true,
  }), ALERT_ENV, f);
  assert.equal(r.status, 200);
  const m = resend()[0].body;
  assert.ok(!/[\r\n]/.test(m.subject), "no line breaks in the subject");
  assert.ok(m.html.includes("Pat &lt;b&gt;"));
  assert.ok(m.html.includes("Call after 5 &amp; before 8"));
  assert.equal(m.subject, "Free check request: Pat <b>, HVAC Bcc: someone");
  assert.equal(m.reply_to, undefined, "no Reply-To when they asked for a text");
  assert.ok(m.text.includes("Reach them by text: 555-0100"));
  assert.ok(m.html.includes('href="sms:5550100"'));
  assert.ok(m.text.includes("OK to write it up: Yes"));
});

test("ask form still works with the alert down, as long as the request was saved", async () => {
  const { f } = fakeFetch({ resendStatus: 500 });
  const r = await handle(post("/ask", { name: "Pat", business: "HVAC", reach: "call", contact: "555" }), ALERT_ENV, f);
  assert.equal(r.status, 200);
});

test("bots that fill the hidden field get no alert", async () => {
  const { f, resend } = fakeFetch();
  const r = await handle(post("/ask", { name: "x", business: "y", reach: "call", contact: "1", website: "spam.example" }), ALERT_ENV, f);
  assert.equal(r.status, 200);
  assert.equal(resend().length, 0);
});

test("helpers: escapeHtml and NOTIFY_FROM / several NOTIFY_TO", async () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  const { f, resend } = fakeFetch();
  const ok = await notify({ RESEND_API_KEY: "k", NOTIFY_TO: "a@example.com, b@example.com", NOTIFY_FROM: "Diary <hi@example.com>" }, f, { subject: "S", text: "t", html: "<p>t</p>" });
  assert.equal(ok, true);
  assert.deepEqual(resend()[0].body.to, ["a@example.com", "b@example.com"]);
  assert.equal(resend()[0].body.from, "Diary <hi@example.com>");
});

test("AI check tries the backup model once when the main one is busy, and counts one report", async () => {
  const { f, calls, ai } = fakeFetch({ aiStatus: [429] });
  const r = await handle(post("/ai-check", CHECK), { ...BASE_ENV, AI_REASONING: "off" }, f);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).report.picks.length, 3);
  assert.deepEqual(ai().map((c) => c.body.model), ["free-model", DEFAULT_FALLBACK_MODEL]);
  assert.ok(ai().every((c) => c.body.reasoning?.enabled === false));
  const bumps = calls.filter((c) => c.url.includes("/rpc/diary_bump") && c.body.p_kind === "ai-check");
  assert.equal(bumps.length, 1);
  assert.equal(bumps[0].body.p_cap, 30);
});

test("backup model: 5xx retries with AI_MODEL_FALLBACK, 4xx and \"off\" don't retry", async () => {
  let t = fakeFetch({ aiStatus: [503, 500] });
  let r = await handle(post("/ai-check", CHECK), { ...BASE_ENV, AI_MODEL_FALLBACK: "backup-model" }, t.f);
  assert.equal(r.status, 502);
  assert.deepEqual(t.ai().map((c) => c.body.model), ["free-model", "backup-model"]);

  t = fakeFetch({ aiStatus: [400] });
  r = await handle(post("/ai-check", CHECK), BASE_ENV, t.f);
  assert.equal(r.status, 502);
  assert.equal(t.ai().length, 1);

  t = fakeFetch({ aiStatus: [429] });
  r = await handle(post("/ai-check", CHECK), { ...BASE_ENV, AI_MODEL_FALLBACK: "off" }, t.f);
  assert.equal(r.status, 502);
  assert.equal(t.ai().length, 1);
});

test("alerts use DIARY_RESEND_API_KEY first, then RESEND_API_KEY", async () => {
  let t = fakeFetch();
  await handle(post("/subscribe", { email: "c@example.com", source: "/" }), { ...ALERT_ENV, DIARY_RESEND_API_KEY: "re_diary" }, t.f);
  assert.equal(t.resend()[0].headers.Authorization, "Bearer re_diary");

  t = fakeFetch();
  const { RESEND_API_KEY: _drop, ...noShared } = ALERT_ENV;
  await handle(post("/subscribe", { email: "d@example.com", source: "/" }), { ...noShared, DIARY_RESEND_API_KEY: "re_diary" }, t.f);
  assert.equal(t.resend().length, 1);
  assert.equal(t.resend()[0].headers.Authorization, "Bearer re_diary");

  t = fakeFetch();
  await handle(post("/subscribe", { email: "e@example.com", source: "/" }), ALERT_ENV, t.f);
  assert.equal(t.resend()[0].headers.Authorization, "Bearer re_test");
});

test("signup alert shows the list size when the database gives a count, and skips it when not", async () => {
  const sent: any[] = [];
  const f = (async (url: string, init: any = {}) => {
    if (url.startsWith("https://api.resend.com")) { sent.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); }
    if (url.includes("/rpc/diary_bump")) return new Response("true", { status: 200 });
    if (url.includes("diary_subscribers?select=")) return new Response("[]", { status: 200, headers: { "Content-Range": "0-0/42" } });
    return new Response(null, { status: 201 });
  }) as unknown as typeof fetch;
  const r = await handle(post("/subscribe", { email: "f@example.com", source: "/" }), ALERT_ENV, f);
  assert.equal(r.status, 200);
  assert.ok(sent[0].text.includes("You have 42 subscribers now."));

  const t = fakeFetch();
  await handle(post("/subscribe", { email: "g@example.com", source: "/" }), ALERT_ENV, t.f);
  assert.ok(!t.resend()[0].body.text.includes("subscribers now"));
});
