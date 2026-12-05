// Small helpers for the Diary. Every page reads fine without this script.
(function () {
  var cfg = window.DIARY || {};
  var CATS = { "ai-checks": "AI checks", "builds": "Builds", "maps": "Maps", "notes": "Notes" };

  // ---- Light and dark mode. Follows the phone until the visitor taps the button, then remembers it on this device.
  var toggle = document.querySelector(".theme-toggle");
  if (toggle) {
    var root = document.documentElement;
    var darkQuery = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    var theme = function () {
      return root.getAttribute("data-theme") || (darkQuery && darkQuery.matches ? "dark" : "light");
    };
    var label = function () {
      toggle.setAttribute("aria-label", theme() === "dark" ? "Switch to light mode" : "Switch to dark mode");
    };
    toggle.hidden = false;
    label();
    if (darkQuery && darkQuery.addEventListener) darkQuery.addEventListener("change", label);
    toggle.addEventListener("click", function () {
      var next = theme() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("diary-theme", next); } catch (e) {}
      label();
    });
  }

  // ---- Visitor counts (GoatCounter, no cookies). Off until goatcounterUrl is set.
  if (cfg.goatcounterUrl) {
    var gc = document.createElement("script");
    gc.async = true;
    gc.src = "https://gc.zgo.at/count.js";
    gc.setAttribute("data-goatcounter", cfg.goatcounterUrl);
    document.head.appendChild(gc);
  }
  var queue = [];
  function count(name) {
    if (!cfg.goatcounterUrl) return;
    queue.push(name);
    (function flush(tries) {
      if (window.goatcounter && window.goatcounter.count) {
        while (queue.length) {
          var n = queue.shift();
          window.goatcounter.count({ path: "event-" + n, title: n, event: true });
        }
      } else if (tries < 20) {
        setTimeout(function () { flush(tries + 1); }, 500);
      }
    })(0);
  }

  // ---- Post list from /assets/posts.json
  var postsPromise = null;
  function loadPosts() {
    if (!postsPromise) {
      postsPromise = fetch("/assets/posts.json")
        .then(function (r) { return r.ok ? r.json() : []; })
        .catch(function () { return []; });
    }
    return postsPromise;
  }
  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }
  function postLink(p) {
    var li = el("li");
    li.appendChild(el("a", { href: p.url }, p.title));
    if (p.blurb) li.appendChild(el("span", { "class": "blurb" }, p.blurb));
    return li;
  }

  // ---- Copy buttons for anything marked data-copy
  function copyText(node) {
    if (node.tagName === "UL" || node.tagName === "OL") {
      return Array.prototype.map.call(node.querySelectorAll("li"), function (li) {
        return "[ ] " + li.textContent.trim();
      }).join("\n");
    }
    return node.textContent.trim();
  }
  function addCopy(node) {
    if (!navigator.clipboard || node.getAttribute("data-copy-ready")) return;
    node.setAttribute("data-copy-ready", "1");
    var what = node.getAttribute("data-copy") === "checklist" ? "Copy the checklist" : "Copy the prompt";
    var btn = el("button", { type: "button", "class": "copybtn" }, what);
    btn.addEventListener("click", function () {
      navigator.clipboard.writeText(copyText(node)).then(function () {
        btn.textContent = "Copied";
        setTimeout(function () { btn.textContent = what; }, 2000);
        count(node.getAttribute("data-copy") === "prompt" ? "prompt-copied" : "checklist-copied");
      });
    });
    node.insertAdjacentElement("afterend", btn);
  }
  document.querySelectorAll("[data-copy]").forEach(addCopy);

  // ---- Category filters on the home page. A post can carry more than one category.
  var group = document.querySelector(".filters");
  if (group) {
    var items = document.querySelectorAll(".lead-post, .post-list li, #list > li");
    var none = document.getElementById("none");
    var buttons = group.querySelectorAll("button");
    group.hidden = false;
    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var f = btn.getAttribute("data-f");
        var shown = 0;
        buttons.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
        items.forEach(function (item) {
          var cats = (item.getAttribute("data-cat") || "").split(/\s+/);
          var on = f === "all" || cats.indexOf(f) !== -1;
          item.hidden = !on;
          if (on) shown++;
        });
        if (none) none.hidden = shown > 0;
      });
    });
  }

  // ---- Two related posts from the same category, at the end of a post
  document.querySelectorAll("[data-related]").forEach(function (box) {
    var cats = box.getAttribute("data-related").split(/\s+/);
    var here = location.pathname.replace(/index\.html$/, "");
    loadPosts().then(function (posts) {
      var picks = posts
        .filter(function (p) {
          return p.url !== here && p.cats.some(function (c) { return cats.indexOf(c) !== -1; });
        })
        .sort(function (a, b) { return a.date < b.date ? 1 : -1; })
        .slice(0, 2);
      if (!picks.length) return;
      var ul = box.querySelector("ul");
      picks.forEach(function (p) { ul.appendChild(postLink(p)); });
      box.hidden = false;
    });
  });

  // ---- Email signup boxes. The form shows by default. With functionUrl set, addresses go to your own list (diary/subscribe).
  // Otherwise, with emailFormAction set, they go to the email service's own form and its confirm step.
  document.querySelectorAll("[data-signup]").forEach(function (box) {
    var form = box.querySelector("form");
    var off = box.querySelector(".signup-off");
    if (!form) return;
    if (cfg.functionUrl) {
      var input = form.querySelector("input[type=email]");
      var btn = form.querySelector("button[type=submit]");
      var done = box.querySelector(".signup-done");
      var fine = form.querySelector(".fine");
      // Hidden field that only bots fill in.
      var trap = document.createElement("input");
      trap.type = "text";
      trap.name = "website";
      trap.tabIndex = -1;
      trap.autocomplete = "off";
      trap.setAttribute("aria-hidden", "true");
      trap.style.cssText = "position:absolute;left:-9999px;width:1px;height:1px;opacity:0";
      form.appendChild(trap);
      if (fine) fine.innerHTML = 'No spam. Every email has an unsubscribe link. <a href="/privacy/">Privacy</a>';
      var status = document.createElement("p");
      status.className = "fine";
      status.setAttribute("role", "status");
      form.appendChild(status);
      form.hidden = false;
      if (off) off.hidden = true;
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        btn.disabled = true;
        status.textContent = "Sending...";
        fetch(cfg.functionUrl.replace(/\/$/, "") + "/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: input.value, source: location.pathname, website: trap.value })
        }).then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (d) {
            if (!r.ok) throw new Error(r.status === 400 ? "Check the email address and try again." : "busy");
            count("email-signup");
            form.hidden = true;
            if (done) {
              done.textContent = d.message || "Thanks, you're on the list.";
              done.hidden = false;
            }
          });
        }).catch(function (err) {
          btn.disabled = false;
          status.textContent = err && err.message === "Check the email address and try again." ? err.message : "That didn't go through. Try again in a minute.";
        });
      });
      return;
    }
    if (!cfg.emailFormAction) {
      // Nothing to send signups to: swap the form for a short note.
      form.hidden = true;
      if (off) off.hidden = false;
      return;
    }
    form.action = cfg.emailFormAction;
    form.method = "post";
    form.target = "_blank";
    form.querySelector("input[type=email]").name = cfg.emailFieldName || "email";
    form.hidden = false;
    if (off) off.hidden = true;
    form.addEventListener("submit", function () {
      count("email-signup");
      setTimeout(function () {
        form.hidden = true;
        var done = box.querySelector(".signup-done");
        if (done) done.hidden = false;
      }, 100);
    });
  });

  // ---- Ask form
  var ask = document.getElementById("ask-form");
  if (ask) {
    var params = new URLSearchParams(location.search);
    if (params.get("business")) ask.elements.business.value = params.get("business").slice(0, 120);
    if (params.get("pick")) ask.elements.help.value = params.get("pick").slice(0, 300);
    // The form shows by default. With nowhere to send it, swap it for a short note.
    if (!cfg.functionUrl) {
      ask.hidden = true;
      document.getElementById("ask-off").hidden = false;
    }
    var status = document.getElementById("ask-status");
    var contact = ask.elements.contact;
    var contactLabel = document.querySelector("label[for=ask-contact]");
    ask.querySelectorAll("input[name=reach]").forEach(function (r) {
      r.addEventListener("change", function () {
        var email = ask.elements.reach.value === "email";
        contact.type = email ? "email" : "tel";
        contact.autocomplete = email ? "email" : "tel";
        contactLabel.textContent = email ? "Your email" : "Your phone number";
      });
    });
    ask.addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = ask.querySelector("button[type=submit]");
      btn.disabled = true;
      status.textContent = "Sending...";
      var body = {
        name: ask.elements.name.value,
        business: ask.elements.business.value,
        reach: ask.elements.reach.value,
        contact: contact.value,
        help: ask.elements.help.value,
        note: ask.elements.note.value,
        writeup: ask.elements.writeup.checked,
        website: ask.elements.website.value
      };
      fetch(cfg.functionUrl.replace(/\/$/, "") + "/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      }).then(function (r) {
        if (!r.ok) throw new Error("not sent");
        count("ask-form-sent");
        ask.hidden = true;
        var done = document.getElementById("ask-done");
        done.hidden = false;
        done.focus();
      }).catch(function () {
        btn.disabled = false;
        status.textContent = "That didn't go through. Try again in a minute.";
      });
    });
  }

  window.DiaryKit = { count: count, loadPosts: loadPosts, addCopy: addCopy, el: el, postLink: postLink, CATS: CATS };
})();
