// The AI check: 8 questions, sent to the server function, then the report drawn on the page.
// Add ?demo=1 to the address to see a sample report without calling anything.
(function () {
  var cfg = window.DIARY || {};
  var kit = window.DiaryKit;
  var form = document.getElementById("check-form");
  if (!form || !kit) return;
  var el = kit.el;
  var demo = /[?&]demo=1\b/.test(location.search);
  var on = !!cfg.functionUrl || demo;

  var AREAS = {
    calls: "Calls and texts",
    quotes: "Quotes and estimates",
    scheduling: "Scheduling",
    invoicing: "Invoicing and chasing payments",
    bookkeeping: "Bookkeeping",
    marketing: "Marketing and posts",
    hiring: "Hiring and training",
    paperwork: "Paperwork",
    followup: "Following up with customers"
  };

  var off = document.getElementById("check-off");
  var busy = document.getElementById("check-busy");
  var errorBox = document.getElementById("check-error");
  var report = document.getElementById("report");
  var status = document.getElementById("check-status");

  // The form shows by default. With nowhere to send answers, swap it for a short note.
  if (!on) {
    form.hidden = true;
    off.hidden = false;
  }
  if (demo) document.getElementById("demo-note").hidden = false;

  // Only 3 week areas can be picked
  var weekBoxes = form.querySelectorAll("input[name=week]");
  weekBoxes.forEach(function (box) {
    box.addEventListener("change", function () {
      var picked = form.querySelectorAll("input[name=week]:checked").length;
      weekBoxes.forEach(function (b) { b.disabled = !b.checked && picked >= 3; });
    });
  });

  // The new-posts tick only means something with an email
  var emailInput = form.elements.email;
  var subscribe = form.elements.subscribe;
  function syncTick() { subscribe.disabled = !emailInput.value.trim(); if (subscribe.disabled) subscribe.checked = false; }
  emailInput.addEventListener("input", syncTick);
  syncTick();

  var started = false;
  form.addEventListener("change", function () {
    if (!started) { started = true; kit.count("ai-check-started"); }
  });

  function values(name) {
    return Array.prototype.map.call(form.querySelectorAll("input[name=" + name + "]:checked"), function (i) { return i.value; });
  }
  function one(name) {
    var v = form.querySelector("input[name=" + name + "]:checked");
    return v ? v.value : "";
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var answers = {
      business: form.elements.business.value.trim(),
      size: one("size"),
      week: values("week"),
      tools: values("tools"),
      handoff: form.elements.handoff.value.trim(),
      ai_use: one("ai_use"),
      tech: one("tech"),
      budget: one("budget")
    };
    if (!answers.week.length) {
      status.textContent = "Pick at least one place your week goes.";
      form.querySelector("input[name=week]").focus();
      return;
    }
    var email = emailInput.value.trim();
    var btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    errorBox.hidden = true;
    busy.hidden = true;
    status.textContent = "Writing your report. This takes about 20 seconds.";

    var done = function (data) {
      btn.disabled = false;
      status.textContent = "";
      if (data && data.busy) { busy.hidden = false; busy.focus(); return; }
      if (!data || !data.report) { errorBox.hidden = false; errorBox.focus(); return; }
      draw(data.report, answers, data, email);
    };

    if (demo) { setTimeout(function () { done({ report: SAMPLE, emailed: false }); }, 400); return; }

    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 60000);
    fetch(cfg.functionUrl.replace(/\/$/, "") + "/ai-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answers: answers, email: email, subscribe: subscribe.checked, website: form.elements.website.value }),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      clearTimeout(timer);
      if (r.status === 429) return { busy: true };
      return r.ok ? r.json() : null;
    }).then(done).catch(function () { clearTimeout(timer); done(null); });
  });

  function section(title) {
    var s = el("section", { "class": "rsec" });
    s.appendChild(el("h2", null, title));
    report.appendChild(s);
    return s;
  }
  function fact(parent, label, text) {
    if (!text) return;
    var p = el("p");
    p.appendChild(el("b", null, label + " "));
    p.appendChild(document.createTextNode(text));
    parent.appendChild(p);
  }

  function draw(r, answers, data, email) {
    report.textContent = "";
    var head = el("div", { "class": "rhead" });
    head.appendChild(el("h2", null, "Your AI check" + (answers.business ? ": " + answers.business : "")));
    if (demo) head.appendChild(el("p", { "class": "fine" }, "Sample report for a made-up lawn care business. Your answers weren't sent anywhere."));
    report.appendChild(head);

    var stand = section("Where you stand");
    stand.appendChild(el("p", null, r.stand || ""));

    var start = section("Start here");
    var ol = el("ol", { "class": "picks" });
    var picks = (r.picks || []).slice(0, 3);
    picks.forEach(function (p, i) {
      var li = el("li");
      li.appendChild(el("h3", null, p.title));
      if (p.what) li.appendChild(el("p", null, p.what));
      fact(li, "Takes off your plate:", p.takes_off);
      fact(li, "Setup:", p.setup_time);
      fact(li, "Rough cost:", p.cost);
      if (p.hours_low != null && p.hours_high != null) {
        fact(li, "Time back:", "about " + p.hours_low + " to " + p.hours_high + " hours a week. That's a guess, not a promise.");
      }
      fact(li, "First step:", p.first_step);
      var rel = el("div", { "class": "prel", hidden: "" });
      rel.appendChild(el("b", null, "On the Diary"));
      rel.appendChild(el("ul"));
      li.appendChild(rel);
      relatedFor(p.area, answers.week, rel, i);
      ol.appendChild(li);
    });
    start.appendChild(ol);

    if (r.prompt && picks[0]) {
      var ps = section("Paste this prompt");
      ps.appendChild(el("p", null, "For your first pick, " + picks[0].title.toLowerCase() + ". Paste it into the free version of ChatGPT, Claude or Gemini and fill in the brackets."));
      var pre = el("pre", { "class": "prompt", "data-copy": "prompt" }, r.prompt);
      ps.appendChild(pre);
      kit.addCopy(pre);
    }

    if (r.skip && r.skip.length) {
      var sk = section("Skip for now");
      var ul = el("ul");
      r.skip.slice(0, 2).forEach(function (s) { ul.appendChild(el("li", null, s)); });
      sk.appendChild(ul);
    }

    if (r.this_week) {
      var tw = section("This week");
      tw.appendChild(el("p", null, r.this_week));
    }

    var offer = el("div", { "class": "offer" });
    offer.appendChild(el("p", null, "Want a hand setting up your first pick? It's free. I'm in Cookeville and can sit down with you or talk by phone."));
    var q = new URLSearchParams();
    if (answers.business) q.set("business", answers.business);
    if (picks[0]) q.set("pick", picks[0].title);
    offer.appendChild(el("a", { href: "/ask/?" + q.toString() }, "Ask for a free check"));
    report.appendChild(offer);

    var tools = el("p", { "class": "rtools" });
    var printBtn = el("button", { type: "button" }, "Print or save");
    printBtn.addEventListener("click", function () { window.print(); });
    var again = el("button", { type: "button" }, "Start over");
    again.addEventListener("click", function () { report.hidden = true; form.hidden = false; form.reset(); weekBoxes.forEach(function (b) { b.disabled = false; }); syncTick(); window.scrollTo(0, 0); });
    tools.appendChild(printBtn);
    tools.appendChild(again);
    report.appendChild(tools);

    report.appendChild(el("p", { "class": "fine" }, email && data.emailed
      ? "A copy is on its way to " + email + "."
      : "To keep this report, use Print or save it as a PDF."));
    report.appendChild(el("p", { "class": "fine" }, "Written by AI from your answers. It can be wrong, so check anything before you spend money on it."));

    form.hidden = true;
    report.hidden = false;
    report.focus();
    window.scrollTo(0, report.offsetTop - 10);
    kit.count("ai-check-finished");
  }

  // Up to two posts per pick, matched by the week area the pick is about, then the areas they chose.
  var usedPosts = {};
  function relatedFor(area, chosen, box, index) {
    if (index === 0) usedPosts = {};
    kit.loadPosts().then(function (posts) {
      var want = [area].concat(chosen || []).filter(Boolean);
      var found = [];
      want.forEach(function (a) {
        posts.forEach(function (p) {
          if (found.length < 2 && (p.areas || []).indexOf(a) !== -1 && found.indexOf(p) === -1 && !usedPosts[p.url]) found.push(p);
        });
      });
      if (!found.length) return;
      found.forEach(function (p) { usedPosts[p.url] = true; box.querySelector("ul").appendChild(kit.postLink(p)); });
      box.hidden = false;
    });
  }

  var SAMPLE = {
    stand: "You run most of the business from your phone and a notebook, and invoices plus customer calls eat the most time. You're open to trying things, so a couple of simple tools will go a long way. Start with the money side, because it pays for itself the fastest.",
    picks: [
      {
        title: "Invoices that go out the day the lawn is cut",
        area: "invoicing",
        what: "A job app or invoicing tool sends the invoice when you mark a visit done, and sends a polite reminder if it's late.",
        takes_off: "Writing invoices at night and chasing late payers.",
        setup_time: "About 2 hours to load your regular customers.",
        cost: "Free to about $30 a month.",
        hours_low: 2,
        hours_high: 4,
        first_step: "List your regular customers with their price per visit."
      },
      {
        title: "A text back for every missed call",
        area: "calls",
        what: "When you can't pick up, the caller gets a text right away so they don't call the next company.",
        takes_off: "Losing new jobs while you're on the mower.",
        setup_time: "About 1 hour.",
        cost: "About $10 to $30 a month.",
        hours_low: 1,
        hours_high: 2,
        first_step: "Check whether your phone carrier or job app already has this built in."
      },
      {
        title: "Quotes drafted from a few notes",
        area: "quotes",
        what: "You jot the yard size and the work, and AI drafts a clean quote in your words.",
        takes_off: "Typing the same quote over and over.",
        setup_time: "Under an hour.",
        cost: "Free.",
        hours_low: 1,
        hours_high: 2,
        first_step: "Save two of your past quotes so the AI can copy your style."
      }
    ],
    prompt: "You are helping me run a small lawn care business. I mark a mowing visit done and need a short, friendly invoice message I can send by text or email. Customer name: [name]. Service: [mowing, edging, blowing]. Price: [$]. Due date: [date]. Payment options: [card link, check]. Keep it to three sentences, plain words, no exclamation points.",
    skip: [
      "An AI chatbot on your website. With a business your size, a fast text back does more.",
      "Paid all-in-one software with a long contract, until you know which parts you use."
    ],
    this_week: "Write down every customer who paid late in the last two months and how you found out. That list tells you which reminder to set up first."
  };
})();
