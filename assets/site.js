// Category filter for the post list. The posts all show without this script.
(function () {
  var group = document.querySelector(".filters");
  if (!group) return;
  var items = document.querySelectorAll(".lead-post, .post-list li");
  var none = document.getElementById("none");
  var buttons = group.querySelectorAll("button");
  group.hidden = false;
  buttons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var f = btn.getAttribute("data-f");
      var shown = 0;
      buttons.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
      items.forEach(function (el) {
        var on = f === "all" || el.getAttribute("data-cat") === f;
        el.hidden = !on;
        if (on) shown++;
      });
      if (none) none.hidden = shown > 0;
    });
  });
})();
