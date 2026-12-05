// Tests for the server function, with every outside service faked. Run from the repo root:
//   node --test _server/test/*.test.ts
// (Node 22.18 or newer runs .ts files directly. Deno works too: deno test _server/test/)
import { test } from "node:test";
import assert from "node:assert/strict";
import { handle, escapeHtml, alertBodies, notify } from "../supabase/functions/diary/handler.ts";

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

// A fake fetch: records every call, answers Resend with resendStatus, the AI with REPORT,
// and Supabase with ok (cap checks say "under the cap").
function fakeFetch(opts: { resendStatus?: number; resendThrows?: boolean; aiFails?: boolean } = {}) {
  const calls: Call[] = [];
  const f = (async (url: string, init: any = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ url, body, headers: init.headers || {} });
    if (url.startsWith("https://api.resend.com")) {
      if (opts.resendThrows) throw new Error("network down");
      return new Response(JSON.stringify({ id: "x" }), { status: opts.resendStatus ?? 200 });
    }
    if (url.includes("openrouter")) {
      if (opts.aiFails) return new Response("nope", { status: 500 });
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(REPORT) } }] }), { status: 200 });
    }
    if (url.includes("/rpc/diary_bump")) return new Response("true", { status: 200 });
    return new Response(null, { status: 201 });
  }) as unknown as typeof fetch;
  return { f, calls, resend: () => calls.filter((c) => c.url.startsWith("https://api.resend.com")) };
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
  assert.match(m.subject, /^AI check: Lawn care/);
  assert.ok(!m.html.includes("<script>"), "raw script tag must not reach the HTML");
  assert.ok(m.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(m.html.includes("Quotes &amp; estimates"));
  assert.ok(m.text.includes("Where the week goes: Quotes and estimates, Scheduling"));
  assert.ok(m.text.includes("Email: visitor@example.com"));
  assert.ok(m.text.includes("Wants new posts: yes"));
  assert.ok(m.text.includes("1. Quote writer"));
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
  assert.ok(resend()[0].body.text.includes("Report: failed"));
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
  assert.equal(m.subject, "New email signup");
  assert.ok(m.text.includes("Email: new@example.com"));
  assert.ok(m.text.includes("Signed up on: /posts/mowed-to-paid/"));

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
  assert.ok(m.text.includes("Reach by: text, 555-0100"));
  assert.ok(m.text.includes("OK to write it up: yes"));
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

test("helpers: escapeHtml, alertBodies and NOTIFY_FROM / several NOTIFY_TO", async () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  const b = alertBodies("T", [["Empty", ""]]);
  assert.ok(b.text.includes("Empty: not given"));
  const { f, resend } = fakeFetch();
  const ok = await notify({ RESEND_API_KEY: "k", NOTIFY_TO: "a@example.com, b@example.com", NOTIFY_FROM: "Diary <hi@example.com>" }, f, "S", []);
  assert.equal(ok, true);
  assert.deepEqual(resend()[0].body.to, ["a@example.com", "b@example.com"]);
  assert.equal(resend()[0].body.from, "Diary <hi@example.com>");
});
