// Integrator Diary server function: writes AI check reports, takes the free check form and email signups,
// and emails the site owner about each one.
// Routes: POST .../diary/ai-check, POST .../diary/subscribe and POST .../diary/ask
// Every outside service is optional and set by environment settings, so a provider can be plugged in later.

export type Env = Record<string, string | undefined>;
type Fetch = typeof fetch;

const AREAS = ["calls", "quotes", "scheduling", "invoicing", "bookkeeping", "marketing", "hiring", "paperwork", "followup"];
const AREA_NAMES: Record<string, string> = {
  calls: "Calls and texts",
  quotes: "Quotes and estimates",
  scheduling: "Scheduling",
  invoicing: "Invoicing and chasing payments",
  bookkeeping: "Bookkeeping",
  marketing: "Marketing and posts",
  hiring: "Hiring and training",
  paperwork: "Paperwork",
  followup: "Following up with customers",
};
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;

export const SYSTEM_PROMPT = `You write a short AI check report for a small, owner-run business, for the Integrator Diary, a blog by a business owner in Cookeville, Tennessee.

Rules:
- Plain words, short sentences, no hype. Write like a practical neighbor, not a salesperson.
- Only suggest things that fit the business's size, comfort with tech, and monthly budget.
- Name the kind of tool first. Name a brand only as an example.
- Never promise dollar savings. Hours back are a rough guess, given as a low and high number.
- If an answer is too thin to judge, say in "stand" what you couldn't tell.
- No dashes used as punctuation. Use commas or periods.
- The prompt is for pick 1 only. It must work pasted into the free version of ChatGPT, Claude or Gemini, with [brackets] for anything the owner fills in.

Reply with JSON only, in exactly this shape:
{
  "stand": "2 or 3 sentences on how ready the business is",
  "picks": [
    {
      "title": "short name of the pick",
      "area": "one of: ${AREAS.join(", ")}",
      "what": "what AI would do, one sentence",
      "takes_off": "what it takes off their plate",
      "setup_time": "about how long it takes to set up",
      "cost": "rough monthly cost",
      "hours_low": 1,
      "hours_high": 3,
      "first_step": "the first step, one sentence"
    }
  ],
  "prompt": "a prompt to paste for pick 1",
  "skip": ["one or two things to skip for now, each with why, one sentence each"],
  "this_week": "one thing to do in under an hour this week"
}
Give exactly 3 picks, best first.`;

function json(body: unknown, status: number, origin: string): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
    },
  });
}

function clip(v: unknown, n: number): string {
  return typeof v === "string" ? v.trim().slice(0, n) : "";
}
function list(v: unknown, allowed?: string[], max = 9): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x) => typeof x === "string" && (!allowed || allowed.includes(x))).slice(0, max).map((x) => (x as string).slice(0, 40));
}
function noDashes(s: string): string {
  return s.replace(/\s*[\u2013\u2014]\s*/g, ", ");
}

// ---- Daily cap, kept in Supabase (diary_bump). With no database settings, the cap is skipped.
async function underCap(env: Env, f: Fetch, kind: string, cap: number): Promise<boolean> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return true;
  const r = await f(`${env.SUPABASE_URL}/rest/v1/rpc/diary_bump`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    },
    body: JSON.stringify({ p_kind: kind, p_cap: cap }),
  });
  if (!r.ok) throw new Error(`cap check failed: ${r.status}`);
  return (await r.json()) === true;
}

// ---- AI call. Any service with an OpenAI-style chat endpoint works (OpenRouter by default).
export function normalize(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const picks = (Array.isArray(r.picks) ? r.picks : []).slice(0, 3).map((p) => {
    const q = (p ?? {}) as Record<string, unknown>;
    let lo = Math.max(0, Math.min(40, Math.round(Number(q.hours_low))));
    let hi = Math.max(0, Math.min(40, Math.round(Number(q.hours_high))));
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) { lo = NaN; hi = NaN; }
    if (lo > hi) [lo, hi] = [hi, lo];
    return {
      title: noDashes(clip(q.title, 120)),
      area: AREAS.includes(q.area as string) ? q.area : "",
      what: noDashes(clip(q.what, 400)),
      takes_off: noDashes(clip(q.takes_off, 300)),
      setup_time: noDashes(clip(q.setup_time, 120)),
      cost: noDashes(clip(q.cost, 120)),
      hours_low: Number.isFinite(lo) ? lo : null,
      hours_high: Number.isFinite(hi) ? hi : null,
      first_step: noDashes(clip(q.first_step, 300)),
    };
  }).filter((p) => p.title);
  if (!picks.length) return null;
  return {
    stand: noDashes(clip(r.stand, 800)),
    picks,
    prompt: clip(r.prompt, 2000),
    skip: (Array.isArray(r.skip) ? r.skip : []).slice(0, 2).map((s) => noDashes(clip(s, 300))).filter(Boolean),
    this_week: noDashes(clip(r.this_week, 400)),
  };
}

function describe(a: Record<string, unknown>): string {
  const week = (a.week as string[]).map((w) => AREA_NAMES[w] ?? w).join(", ");
  return [
    `Business: ${a.business}`,
    `People: ${a.size}`,
    `Where the week goes: ${week}`,
    `Runs things on: ${(a.tools as string[]).join(", ") || "not given"}`,
    `One job they'd hand off: ${a.handoff || "not given"}`,
    `AI use so far: ${a.ai_use}`,
    `Feelings about new tech: ${a.tech}`,
    `Monthly budget for a tool: ${a.budget}`,
  ].join("\n");
}

// Backup model for when the main one is busy (429) or down (5xx). Only used on OpenRouter unless AI_MODEL_FALLBACK is set.
export const DEFAULT_FALLBACK_MODEL = "nvidia/nemotron-3-ultra-550b-a55b:free";
function fallbackModel(env: Env): string {
  const m = env.AI_MODEL_FALLBACK ?? (env.AI_API_URL ? "" : DEFAULT_FALLBACK_MODEL);
  return m === "off" || m === env.AI_MODEL ? "" : m;
}

async function askAI(env: Env, f: Fetch, answers: Record<string, unknown>) {
  let r = await callAI(env, f, env.AI_MODEL as string, answers);
  const backup = fallbackModel(env);
  if ((r.status === 429 || r.status >= 500) && backup) {
    console.warn(`AI call failed: ${r.status}, trying ${backup}`);
    r = await callAI(env, f, backup, answers);
  }
  if (!r.ok) throw new Error(`AI call failed: ${r.status}`);
  const data = await r.json();
  const text: string = data?.choices?.[0]?.message?.content ?? "";
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("AI reply had no JSON");
  return normalize(JSON.parse(text.slice(start, end + 1)));
}

function callAI(env: Env, f: Fetch, model: string, answers: Record<string, unknown>) {
  return f(env.AI_API_URL || "https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.AI_API_KEY}` },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      max_tokens: 1800,
      // Free thinking models spend the whole budget thinking unless this is off (OpenRouter setting).
      ...(env.AI_REASONING === "off" ? { reasoning: { enabled: false } } : {}),
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: describe(answers) },
      ],
    }),
  });
}

// ---- Email. Sending (report copies, form alerts) and the list are separate, so each can be any service.
// The diary's own Resend key wins, so other projects' RESEND_API_KEY can stay as it is.
function resendKey(env: Env): string {
  return env.DIARY_RESEND_API_KEY || env.RESEND_API_KEY || "";
}
async function sendEmail(env: Env, f: Fetch, to: string, subject: string, text: string): Promise<boolean> {
  if (env.EMAIL_SEND_PROVIDER === "resend" && resendKey(env) && env.EMAIL_FROM) {
    const r = await f("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${resendKey(env)}` },
      body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, text }),
    });
    return r.ok;
  }
  return false; // No sending service set up yet.
}

// ---- Alerts to the site owner: one email per AI check, free check request and signup, through Resend.
// Needs DIARY_RESEND_API_KEY (or RESEND_API_KEY) and NOTIFY_TO (both function secrets, never in the repo). Missing either: no email, no error.
// From defaults to onboarding@resend.dev, which Resend lets send to the account's own address with no domain set up.
export function escapeHtml(v: string): string {
  return v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
function oneLine(v: string): string {
  return v.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim();
}
export type Field = [string, string];
export function alertBodies(title: string, fields: Field[]): { text: string; html: string } {
  const text = [title, "", ...fields.map(([k, v]) => `${k}: ${v || "not given"}`)].join("\n");
  const rows = fields.map(([k, v]) =>
    `<tr><th align="left" valign="top" style="padding:4px 12px 4px 0">${escapeHtml(k)}</th><td style="padding:4px 0;white-space:pre-wrap">${escapeHtml(v || "not given")}</td></tr>`
  ).join("");
  const html = `<p><b>${escapeHtml(title)}</b></p><table cellspacing="0" cellpadding="0">${rows}</table>`;
  return { text, html };
}
export async function notify(env: Env, f: Fetch, subject: string, fields: Field[]): Promise<boolean> {
  const key = resendKey(env);
  if (!key || !env.NOTIFY_TO) return false;
  const to = env.NOTIFY_TO.split(",").map((x) => x.trim()).filter(Boolean);
  if (!to.length) return false;
  const title = oneLine(subject).slice(0, 150);
  const { text, html } = alertBodies(title, fields);
  try {
    const r = await f("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ from: env.NOTIFY_FROM || "Integrator Diary <onboarding@resend.dev>", to, subject: title, text, html }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) console.error(`alert email failed: ${r.status}`);
    return r.ok;
  } catch (err) {
    console.error("alert email failed", err);
    return false;
  }
}

function answerFields(a: Record<string, unknown>): Field[] {
  return [
    ["Business", String(a.business ?? "")],
    ["People", String(a.size ?? "")],
    ["Where the week goes", (a.week as string[]).map((w) => AREA_NAMES[w] ?? w).join(", ")],
    ["Runs things on", (a.tools as string[]).join(", ")],
    ["One job they'd hand off", String(a.handoff ?? "")],
    ["AI use so far", String(a.ai_use ?? "")],
    ["Feelings about new tech", String(a.tech ?? "")],
    ["Monthly budget", String(a.budget ?? "")],
  ];
}

// Adds an address to the email list as unconfirmed, so the service sends its own confirm email.
async function addToList(env: Env, f: Fetch, email: string): Promise<boolean> {
  if (env.LIST_PROVIDER === "buttondown" && env.BUTTONDOWN_API_KEY) {
    const r = await f("https://api.buttondown.com/v1/subscribers", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Token ${env.BUTTONDOWN_API_KEY}` },
      body: JSON.stringify({ email_address: email, type: "unactivated", tags: ["ai-check"] }),
    });
    return r.ok;
  }
  if (env.LIST_PROVIDER === "mailerlite" && env.MAILERLITE_API_KEY) {
    const r = await f("https://connect.mailerlite.com/api/subscribers", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.MAILERLITE_API_KEY}` },
      body: JSON.stringify({ email, status: "unconfirmed", groups: env.MAILERLITE_GROUP_ID ? [env.MAILERLITE_GROUP_ID] : [] }),
    });
    return r.ok;
  }
  return false;
}

// Saves an address to diary_subscribers in your own database. A repeat signup is quietly ignored.
async function saveSubscriber(env: Env, f: Fetch, email: string, source: string): Promise<boolean> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return false;
  const r = await f(`${env.SUPABASE_URL}/rest/v1/diary_subscribers?on_conflict=email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      Prefer: "resolution=ignore-duplicates,return=minimal",
    },
    body: JSON.stringify({ email: email.toLowerCase(), source }),
  });
  return r.ok;
}

// A per-visitor key for the signup limit: a one-way hash of the IP address and the day, so no IP is stored.
export async function visitorKey(req: Request, env: Env): Promise<string> {
  const ip = (req.headers.get("x-forwarded-for") || req.headers.get("cf-connecting-ip") || "unknown").split(",")[0].trim();
  const day = new Date().toISOString().slice(0, 10);
  const data = new TextEncoder().encode(`${ip}|${day}|${env.SUPABASE_SERVICE_ROLE_KEY || ""}`);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(hash.slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}

function footer(env: Env, why: string): string {
  return `\n\n--\nIntegrator Diary, integratordiary.com\n${why}\n${env.MAILING_ADDRESS || "[MAILING ADDRESS]"}`;
}

export function reportText(r: Record<string, unknown>, business: string): string {
  const picks = r.picks as Record<string, unknown>[];
  const lines = [`Your AI check${business ? ": " + business : ""}`, "", "WHERE YOU STAND", String(r.stand ?? ""), "", "START HERE"];
  picks.forEach((p, i) => {
    lines.push(`${i + 1}. ${p.title}`);
    if (p.what) lines.push(`   ${p.what}`);
    if (p.takes_off) lines.push(`   Takes off your plate: ${p.takes_off}`);
    if (p.setup_time) lines.push(`   Setup: ${p.setup_time}`);
    if (p.cost) lines.push(`   Rough cost: ${p.cost}`);
    if (p.hours_low != null) lines.push(`   Time back: about ${p.hours_low} to ${p.hours_high} hours a week. That's a guess.`);
    if (p.first_step) lines.push(`   First step: ${p.first_step}`);
  });
  if (r.prompt) lines.push("", "PASTE THIS PROMPT (for your first pick)", String(r.prompt));
  const skip = r.skip as string[];
  if (skip?.length) lines.push("", "SKIP FOR NOW", ...skip.map((s) => `- ${s}`));
  if (r.this_week) lines.push("", "THIS WEEK", String(r.this_week));
  lines.push("", "Want a hand setting up your first pick? It's free: https://integratordiary.com/ask/");
  return lines.join("\n");
}

// ---- Routes
export async function handle(req: Request, env: Env, f: Fetch = fetch): Promise<Response> {
  const origin = env.ALLOWED_ORIGIN || "https://integratordiary.com";
  if (req.method === "OPTIONS") return json(null, 204, origin);
  if (req.method !== "POST") return json({ error: "POST only" }, 405, origin);
  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad request" }, 400, origin);
  }
  if (clip(body.website, 200)) return json({ ok: true }, 200, origin); // Bot filled the hidden field.

  try {
    if (path.endsWith("/ai-check")) {
      const a = (body.answers ?? {}) as Record<string, unknown>;
      const answers = {
        business: clip(a.business, 80),
        size: clip(a.size, 10),
        week: list(a.week, AREAS, 3),
        tools: list(a.tools, undefined, 7),
        handoff: clip(a.handoff, 200),
        ai_use: clip(a.ai_use, 20),
        tech: clip(a.tech, 20),
        budget: clip(a.budget, 20),
      };
      if (!answers.business || !answers.week.length) return json({ error: "missing answers" }, 400, origin);
      if (!env.AI_API_KEY || !env.AI_MODEL) return json({ error: "not set up" }, 503, origin);
      if (!(await underCap(env, f, "ai-check", Number(env.DAILY_CAP || 30)))) return json({ busy: true }, 429, origin);

      let report: Record<string, unknown> | null = null;
      try {
        report = await askAI(env, f, answers);
      } catch (err) {
        console.error(err);
      }
      const email = clip(body.email, 254);
      const goodEmail = !!email && EMAIL_RE.test(email);
      await notify(env, f, `AI check: ${answers.business}`, [
        ...answerFields(answers),
        ["Email", goodEmail ? email : ""],
        ["Wants new posts", goodEmail && body.subscribe === true ? "yes" : "no"],
        ["Report", report ? (report.picks as Record<string, unknown>[]).map((p, i) => `${i + 1}. ${p.title}`).join("\n") : "failed, the visitor saw an error"],
      ]);
      if (!report) return json({ error: "no report" }, 502, origin);

      let emailed = false;
      if (goodEmail) {
        emailed = await sendEmail(env, f, email, "Your AI check report",
          reportText(report, answers.business) + footer(env, "You got this because you asked for a copy of your AI check."));
        if (body.subscribe === true) {
          await saveSubscriber(env, f, email, "/ai-check/");
          await addToList(env, f, email);
        }
      }
      return json({ report, emailed }, 200, origin);
    }

    if (path.endsWith("/subscribe")) {
      const email = clip(body.email, 254).toLowerCase();
      if (!EMAIL_RE.test(email)) return json({ error: "check the email address" }, 400, origin);
      const src = clip(body.source, 200);
      const source = /^\/[\w\-\/.]*$/.test(src) ? src : "";
      const perVisitor = Number(env.SUBSCRIBE_PER_VISITOR || 5);
      if (!(await underCap(env, f, `subscribe-ip:${await visitorKey(req, env)}`, perVisitor))) return json({ busy: true }, 429, origin);
      if (!(await underCap(env, f, "subscribe", Number(env.SUBSCRIBE_DAILY_CAP || 200)))) return json({ busy: true }, 429, origin);
      if (!(await saveSubscriber(env, f, email, source))) return json({ error: "nowhere to save it" }, 503, origin);
      await notify(env, f, "New email signup", [["Email", email], ["Signed up on", source]]);
      return json({ ok: true, message: "Thanks, you're on the list." }, 200, origin);
    }

    if (path.endsWith("/ask")) {
      const ask = {
        name: clip(body.name, 80),
        business: clip(body.business, 120),
        reach: ["call", "text", "email"].includes(body.reach as string) ? (body.reach as string) : "",
        contact: clip(body.contact, 120),
        help: clip(body.help, 300),
        note: clip(body.note, 1500),
        writeup: body.writeup === true,
      };
      if (!ask.name || !ask.business || !ask.reach || !ask.contact) return json({ error: "missing fields" }, 400, origin);
      if (!(await underCap(env, f, "ask", Number(env.ASK_DAILY_CAP || 50)))) return json({ busy: true }, 429, origin);

      let saved = false;
      if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
        const r = await f(`${env.SUPABASE_URL}/rest/v1/diary_asks`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: env.SUPABASE_SERVICE_ROLE_KEY,
            Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
            Prefer: "return=minimal",
          },
          body: JSON.stringify(ask),
        });
        saved = r.ok;
      }
      const told = await notify(env, f, `Free check request: ${ask.business}`, [
        ["Name", ask.name],
        ["Business", ask.business],
        ["Reach by", `${ask.reach}, ${ask.contact}`],
        ["Help with first", ask.help],
        ["Note", ask.note],
        ["OK to write it up", ask.writeup ? "yes, no name unless they say so" : "no"],
      ]);
      if (!saved && !told) return json({ error: "nowhere to send it" }, 503, origin);
      return json({ ok: true }, 200, origin);
    }
  } catch (err) {
    console.error(err);
    return json({ error: "server error" }, 500, origin);
  }
  return json({ error: "not found" }, 404, origin);
}
