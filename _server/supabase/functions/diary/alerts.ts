// The three alert emails the site owner gets: a new signup, an AI check, and a free check request.
// Each one has a subject that says who or what, a short HTML layout that reads well in light and dark mode
// on a phone, and a plain-text copy. Everything a visitor typed is escaped before it goes into the HTML.

export type Alert = { subject: string; text: string; html: string; replyTo?: string };

export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const SITE = "https://integratordiary.com";

export const AREA_NAMES: Record<string, string> = {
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
// The labels the visitor saw on the AI check form, so the email doesn't show codes like "under-50".
const SIZE: Record<string, string> = { "1": "Just me", "2-5": "2 to 5 people", "6-20": "6 to 20 people", "20+": "More than 20 people" };
const TOOLS: Record<string, string> = {
  paper: "Paper or a notebook", phone: "Phone and texts", email: "Email", spreadsheets: "Spreadsheets",
  "bookkeeping-software": "Bookkeeping software", "job-software": "Job software", other: "Something else",
};
const AI_USE: Record<string, string> = { never: "Never used AI", tried: "Tried AI once or twice", weekly: "Uses AI most weeks" };
const TECH: Record<string, string> = { "rather-not": "Would rather not try new tech", "get-by": "Gets by with new tech", "like-it": "Likes trying new tech" };
const BUDGET: Record<string, string> = { free: "Free only", "under-50": "Under $50 a month", "50-200": "$50 to $200 a month", more: "More if it pays for itself" };
const PAGES: Record<string, string> = {
  "/": "Home page", "/ai-check/": "AI check page", "/ask/": "Free check page", "/about/": "About page",
  "/tools/": "Tools page", "/builds/": "Builds page", "/privacy/": "Privacy page",
};

export function escapeHtml(v: string): string {
  return v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
export function oneLine(v: string): string {
  return v.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim();
}
function nameOf(map: Record<string, string>, v: unknown): string {
  const s = String(v ?? "");
  return map[s] ?? s;
}

// "Sat, Dec 6 at 10:29 AM CT", always in Cookeville time.
export function chicagoTime(d: Date): string {
  const day = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "short", month: "short", day: "numeric" }).format(d);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit" }).format(d);
  return `${day} at ${time} CT`;
}

// A readable name and the full link for a page path like "/posts/mowed-to-paid/".
export function pageLabel(path: string, site = SITE): { name: string; url: string } {
  if (!path) return { name: "Unknown page", url: "" };
  const base = /^https:\/\/[\w.-]+\/?$/.test(site) ? site.replace(/\/+$/, "") : SITE;
  const url = base + path;
  if (PAGES[path]) return { name: PAGES[path], url };
  const post = path.match(/^\/posts\/([\w-]+)\/?$/);
  if (post) {
    const words = post[1].replace(/-/g, " ");
    return { name: `Post: ${words.charAt(0).toUpperCase()}${words.slice(1)}`, url };
  }
  return { name: path, url };
}

// ---- Layout pieces. Colors follow the site (warm paper in light mode, warm dark in dark mode).
// Mail apps that understand prefers-color-scheme get the dark colors; Gmail recolors on its own.
const C = { bg: "#FAF5EC", card: "#FFFDF8", ink: "#2B2118", muted: "#6B5D4F", line: "#E6D8C3", pine: "#2F5D46", clay: "#B04B24", onClay: "#FFFDF8" };
const FONT = `-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif`;

type Field = { label: string; value: string; href?: string; pre?: boolean };
type Section = { title: string; html: string };
type Button = { label: string; href: string };

function fieldsHtml(fields: Field[]): string {
  return fields.map((f) => {
    const v = f.value ? escapeHtml(f.value) : `<span class="muted" style="color:${C.muted}">Not given</span>`;
    const val = f.href && f.value ? `<a class="accent" href="${escapeHtml(f.href)}" style="color:${C.pine};text-decoration:underline">${v}</a>` : v;
    return `<tr><td style="padding:0 0 14px 0">` +
      `<div class="muted" style="color:${C.muted};font-size:13px;line-height:18px">${escapeHtml(f.label)}</div>` +
      `<div class="ink" style="color:${C.ink};font-size:16px;line-height:23px${f.pre ? ";white-space:pre-wrap" : ""}">${val}</div>` +
      `</td></tr>`;
  }).join("");
}
function fieldsText(fields: Field[]): string[] {
  return fields.map((f) => `${f.label}: ${f.value || "Not given"}${f.href && f.value && f.href.startsWith("http") ? ` (${f.href})` : ""}`);
}
function sectionHtml(s: Section): string {
  return `<tr><td style="padding:8px 0 4px 0;border-top:1px solid ${C.line}" class="line">` +
    `<div class="accent" style="color:${C.pine};font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;line-height:18px;padding:10px 0 10px 0">${escapeHtml(s.title)}</div>` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0">${s.html}</table></td></tr>`;
}
function buttonsHtml(buttons: Button[]): string {
  if (!buttons.length) return "";
  return `<tr><td style="padding:4px 0 18px 0">` + buttons.map((b) =>
    `<a class="btn" href="${escapeHtml(b.href)}" style="display:inline-block;background:${C.clay};color:${C.onClay};font-size:15px;font-weight:600;line-height:20px;padding:11px 18px;border-radius:8px;text-decoration:none;margin:0 8px 8px 0">${escapeHtml(b.label)}</a>`
  ).join("") + `</td></tr>`;
}

function page(o: { preheader: string; kind: string; headline: string; headlineHref?: string; sub: string; buttons?: Button[]; top?: Field[]; sections?: Section[]; foot: string[] }): string {
  const head = escapeHtml(o.headline);
  const headline = o.headlineHref ? `<a class="ink" href="${escapeHtml(o.headlineHref)}" style="color:${C.ink};text-decoration:none">${head}</a>` : head;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">` +
    `<style>:root{color-scheme:light dark;supported-color-schemes:light dark}` +
    `@media (prefers-color-scheme:dark){.bg{background:#17130F!important}.card{background:#231D17!important;border-color:#3A3028!important}` +
    `.ink{color:#F4EBDD!important}.muted{color:#BDAE9A!important}.accent{color:#8CC5A2!important}.line{border-color:#3A3028!important}` +
    `.btn{background:#F08A5D!important;color:#1A120C!important}.warn{color:#F08A5D!important}}</style></head>` +
    `<body class="bg" style="margin:0;padding:0;background:${C.bg}">` +
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(o.preheader)}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>` +
    `<table role="presentation" class="bg" width="100%" cellspacing="0" cellpadding="0" style="background:${C.bg};font-family:${FONT}"><tr><td align="center" style="padding:16px 12px">` +
    `<table role="presentation" class="card" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:${C.card};border:1px solid ${C.line};border-radius:12px"><tr><td style="padding:22px 20px 8px 20px">` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0">` +
    `<tr><td class="accent" style="color:${C.pine};font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;line-height:18px;padding:0 0 6px 0">${escapeHtml(o.kind)}</td></tr>` +
    `<tr><td class="ink" style="color:${C.ink};font-size:24px;font-weight:700;line-height:30px;padding:0 0 6px 0;word-break:break-word">${headline}</td></tr>` +
    `<tr><td class="muted" style="color:${C.muted};font-size:15px;line-height:22px;padding:0 0 18px 0">${o.sub}</td></tr>` +
    buttonsHtml(o.buttons ?? []) +
    (o.top?.length ? fieldsHtml(o.top) : "") +
    (o.sections ?? []).map(sectionHtml).join("") +
    `</table></td></tr></table>` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px"><tr><td class="muted" style="color:${C.muted};font-size:12px;line-height:18px;padding:12px 20px 0 20px">` +
    o.foot.join("<br>") + `<br><a class="accent" href="${SITE}/" style="color:${C.pine}">integratordiary.com</a></td></tr></table>` +
    `</td></tr></table></body></html>`;
}

function mailto(email: string, subject?: string): string {
  return `mailto:${encodeURIComponent(email).replace(/%40/g, "@")}${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`;
}
// A phone number good enough for a tel: or sms: link (7 to 15 digits), or "".
export function phoneDigits(v: string): string {
  const d = v.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
  const n = d.replace(/\D/g, "").length;
  return n >= 7 && n <= 15 ? d : "";
}

// ---- 1. New email signup
export function signupAlert(o: { email: string; source: string; now: Date; site?: string; total?: number | null }): Alert {
  const p = pageLabel(o.source, o.site);
  const when = chicagoTime(o.now);
  const count = o.total ? ` You have ${o.total} ${o.total === 1 ? "subscriber" : "subscribers"} now.` : "";
  const subject = oneLine(`New subscriber: ${o.email}`).slice(0, 150);
  const top: Field[] = [
    { label: "Signed up from", value: p.name, href: p.url || undefined },
    { label: "When", value: when },
  ];
  const html = page({
    preheader: `Signed up from the ${p.name.toLowerCase()}.${count}`,
    kind: "New subscriber",
    headline: o.email,
    headlineHref: mailto(o.email),
    sub: `Joined the Diary email list.${escapeHtml(count)}`,
    top,
    foot: [`Hit Reply to write to ${escapeHtml(o.email)}.`, `Sent by the Diary site, ${escapeHtml(when)}.`],
  });
  const text = [
    `New subscriber: ${o.email}`, `Joined the Diary email list.${count}`, "",
    ...fieldsText(top), "",
    `Hit Reply to write to ${o.email}.`, `${SITE}/`,
  ].join("\n");
  return { subject, text, html, replyTo: o.email };
}

// ---- 2. AI check
type Pick = Record<string, unknown>;
export function aiCheckAlert(o: { answers: Record<string, unknown>; email: string; subscribe: boolean; report: Record<string, unknown> | null; now: Date }): Alert {
  const a = o.answers;
  const business = String(a.business ?? "");
  const picks = (o.report?.picks as Pick[] | undefined) ?? [];
  const when = chicagoTime(o.now);
  const subject = oneLine(`${o.report ? "AI check" : "AI check failed"}: ${business}${o.email ? ` (${o.email})` : ""}`).slice(0, 150);
  const quick = [nameOf(SIZE, a.size), nameOf(AI_USE, a.ai_use), nameOf(BUDGET, a.budget)].filter(Boolean).join(", ");

  const contact: Field[] = o.email
    ? [{ label: "Email", value: o.email, href: mailto(o.email, "Your AI check") }, { label: "Wants new posts", value: o.subscribe ? "Yes" : "No" }]
    : [{ label: "Email", value: "" }];
  const answers: Field[] = [
    { label: "Where the week goes", value: ((a.week as string[]) ?? []).map((w) => AREA_NAMES[w] ?? w).join(", ") },
    { label: "One job they'd hand off", value: String(a.handoff ?? ""), pre: true },
    { label: "Runs things on", value: ((a.tools as string[]) ?? []).map((t) => TOOLS[t] ?? t).join(", ") },
    { label: "Feelings about new tech", value: nameOf(TECH, a.tech) },
  ];

  let reportHtml: string;
  const reportText: string[] = [];
  if (!o.report) {
    reportHtml = `<tr><td class="warn" style="color:${C.clay};font-size:16px;line-height:23px;padding:0 0 14px 0">The AI call failed, so they saw an error and got no report.</td></tr>`;
    reportText.push("The AI call failed, so they saw an error and got no report.");
  } else {
    const stand = String(o.report.stand ?? "");
    const rows: string[] = [];
    if (stand) {
      rows.push(`<tr><td class="ink" style="color:${C.ink};font-size:15px;line-height:22px;padding:0 0 14px 0">${escapeHtml(stand)}</td></tr>`);
      reportText.push(stand, "");
    }
    picks.forEach((p, i) => {
      const hours = p.hours_low != null ? `About ${p.hours_low} to ${p.hours_high} hrs a week back` : "";
      const meta = [hours, p.cost ? `Cost: ${p.cost}` : ""].filter(Boolean).join(". ");
      rows.push(`<tr><td style="padding:0 0 14px 0">` +
        `<div class="ink" style="color:${C.ink};font-size:16px;font-weight:700;line-height:23px">${i + 1}. ${escapeHtml(String(p.title ?? ""))}</div>` +
        (p.what ? `<div class="ink" style="color:${C.ink};font-size:15px;line-height:22px">${escapeHtml(String(p.what))}</div>` : "") +
        (meta ? `<div class="muted" style="color:${C.muted};font-size:13px;line-height:19px">${escapeHtml(meta)}</div>` : "") +
        `</td></tr>`);
      reportText.push(`${i + 1}. ${p.title}`);
      if (p.what) reportText.push(`   ${p.what}`);
      if (meta) reportText.push(`   ${meta}`);
    });
    const week = String(o.report.this_week ?? "");
    if (week) {
      rows.push(`<tr><td style="padding:0 0 14px 0"><div class="muted" style="color:${C.muted};font-size:13px;line-height:18px">This week</div>` +
        `<div class="ink" style="color:${C.ink};font-size:15px;line-height:22px">${escapeHtml(week)}</div></td></tr>`);
      reportText.push("", `This week: ${week}`);
    }
    reportHtml = rows.join("");
  }

  const first = picks[0]?.title ? `Top pick: ${picks[0].title}.` : "The report failed.";
  const html = page({
    preheader: `${first} ${o.email ? "Left an email." : "No email left."}`,
    kind: o.report ? "AI check" : "AI check, report failed",
    headline: business,
    sub: escapeHtml(quick),
    buttons: o.email ? [{ label: "Email them", href: mailto(o.email, "Your AI check") }] : [],
    top: contact,
    sections: [
      { title: "What the report told them", html: reportHtml },
      { title: "Their answers", html: fieldsHtml(answers) },
    ],
    foot: [o.email ? `Hit Reply to write to ${escapeHtml(o.email)}.` : "They left no email, so there's no way to reach them.", `Sent by the Diary site, ${escapeHtml(when)}.`],
  });
  const text = [
    `${o.report ? "AI check" : "AI check, report failed"}: ${business}`, quick, "",
    ...fieldsText(contact), "",
    "WHAT THE REPORT TOLD THEM", ...reportText, "",
    "THEIR ANSWERS", ...fieldsText(answers), "",
    `${when}. ${SITE}/`,
  ].join("\n");
  return { subject, text, html, replyTo: o.email || undefined };
}

// ---- 3. Free check request (the /ask/ form)
export function askAlert(o: { ask: { name: string; business: string; reach: string; contact: string; help: string; note: string; writeup: boolean }; now: Date }): Alert {
  const a = o.ask;
  const when = chicagoTime(o.now);
  const email = a.reach === "email" && EMAIL_RE.test(a.contact) ? a.contact : "";
  const phone = a.reach !== "email" ? phoneDigits(a.contact) : "";
  const how = a.reach === "call" ? "Call" : a.reach === "text" ? "Text" : "Email";
  const button: Button[] = email
    ? [{ label: `Email ${a.name}`, href: mailto(email, "Your free AI check") }]
    : phone ? [{ label: `${how} ${a.contact}`, href: `${a.reach === "text" ? "sms" : "tel"}:${phone}` }] : [];
  const subject = oneLine(`Free check request: ${a.name}, ${a.business}`).slice(0, 150);
  const top: Field[] = [
    { label: `Reach them by ${a.reach}`, value: a.contact, href: button[0]?.href },
    { label: "Help with first", value: a.help, pre: true },
    { label: "Note", value: a.note, pre: true },
    { label: "OK to write it up", value: a.writeup ? "Yes, no name unless they say so" : "No" },
  ];
  const html = page({
    preheader: `${how} at ${a.contact}.${a.help ? ` Help with: ${a.help}` : ""}`,
    kind: "Free check request",
    headline: a.name,
    sub: escapeHtml(a.business),
    buttons: button,
    top,
    foot: [email ? `Hit Reply to write to ${escapeHtml(email)}.` : `They asked for a ${escapeHtml(a.reach)}, not an email.`, `Sent by the Diary site, ${escapeHtml(when)}.`],
  });
  const text = [
    `Free check request: ${a.name}`, a.business, "",
    ...fieldsText(top), "",
    `${when}. ${SITE}/`,
  ].join("\n");
  return { subject, text, html, replyTo: email || undefined };
}
