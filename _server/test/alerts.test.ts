// Tests for the alert email templates. Run from the repo root: node --test _server/test/*.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { signupAlert, aiCheckAlert, askAlert, pageLabel, chicagoTime, phoneDigits } from "../supabase/functions/diary/alerts.ts";

const NOW = new Date("2026-12-06T16:29:00Z"); // 10:29 AM in Cookeville

test("time is shown in Cookeville time, standard and daylight", () => {
  assert.equal(chicagoTime(NOW), "Sun, Dec 6 at 10:29 AM CT");
  assert.equal(chicagoTime(new Date("2026-07-04T17:05:00Z")), "Sat, Jul 4 at 12:05 PM CT");
});

test("page labels name the page and give the full link", () => {
  assert.deepEqual(pageLabel("/"), { name: "Home page", url: "https://integratordiary.com/" });
  assert.deepEqual(pageLabel("/ai-check/"), { name: "AI check page", url: "https://integratordiary.com/ai-check/" });
  assert.equal(pageLabel("/posts/the-automations-i-turned-off/").name, "Post: The automations i turned off");
  assert.equal(pageLabel("").name, "Unknown page");
  assert.equal(pageLabel("/x/", "*").url, "https://integratordiary.com/x/", "a bad site setting falls back to the real site");
});

test("signup alert: subject names the address, Reply-To is them, the count shows when known", () => {
  const a = signupAlert({ email: "new@example.com", source: "/", now: NOW, total: 12 });
  assert.equal(a.subject, "New subscriber: new@example.com");
  assert.equal(a.replyTo, "new@example.com");
  assert.ok(a.text.includes("Signed up from: Home page (https://integratordiary.com/)"));
  assert.ok(a.text.includes("When: Sun, Dec 6 at 10:29 AM CT"));
  assert.ok(a.text.includes("You have 12 subscribers now."));
  assert.ok(a.html.includes("prefers-color-scheme:dark"), "has dark mode colors");
  assert.ok(a.html.includes('href="https://integratordiary.com/"'));
  assert.ok(!signupAlert({ email: "a@b.co", source: "/", now: NOW }).text.includes("subscribers now"));
  assert.ok(signupAlert({ email: "a@b.co", source: "/", now: NOW, total: 1 }).text.includes("You have 1 subscriber now."));
});

test("AI check alert without an email says so and has no Reply-To", () => {
  const a = aiCheckAlert({
    answers: { business: "Pressure washing", size: "2-5", week: ["calls"], tools: [], handoff: "", ai_use: "never", tech: "get-by", budget: "free" },
    email: "", subscribe: false, report: null, now: NOW,
  });
  assert.equal(a.subject, "AI check failed: Pressure washing");
  assert.equal(a.replyTo, undefined);
  assert.ok(a.text.includes("Email: Not given"));
  assert.ok(a.html.includes("no way to reach them"));
  assert.ok(a.text.includes("2 to 5 people, Never used AI, Free only"));
});

test("ask alert: call gets a tel link, email gets Reply-To, odd contacts get no link", () => {
  const base = { name: "Sam", business: "Roofing", help: "", note: "", writeup: false };
  const call = askAlert({ ask: { ...base, reach: "call", contact: "(931) 555-0100" }, now: NOW });
  assert.ok(call.html.includes('href="tel:9315550100"'));
  assert.ok(call.html.includes(">Call (931) 555-0100</a>"));
  assert.equal(call.replyTo, undefined);
  const mail = askAlert({ ask: { ...base, reach: "email", contact: "sam@roof.example" }, now: NOW });
  assert.equal(mail.replyTo, "sam@roof.example");
  assert.ok(mail.html.includes('href="mailto:sam@roof.example?subject=Your%20free%20AI%20check"'));
  const odd = askAlert({ ask: { ...base, reach: "call", contact: "ask for Jo" }, now: NOW });
  assert.ok(!odd.html.includes("tel:"));
  assert.ok(odd.text.includes("Reach them by call: ask for Jo"));
});

test("visitor text can't break out of a link or the HTML", () => {
  const a = askAlert({ ask: { name: `"><script>x</script>`, business: "B", reach: "email", contact: `a"@b.co`, help: "", note: "", writeup: false }, now: NOW });
  assert.ok(!a.html.includes("<script>"));
  assert.equal(phoneDigits("555"), "");
  assert.equal(phoneDigits("+1 931-555-0100"), "+19315550100");
});
