// /gift page: Gift the Club form. Saves the gift details, then hands off to Stripe checkout.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var q = new URLSearchParams(location.search);
  if (q.get("done")) { $("gift-start").hidden = true; $("gift-done").hidden = false; return; }
  var form = $("club-gift-form");
  if (!form) return;
  // The gift card picture fills in as they type.
  var card = document.querySelector(".gcard");
  function show(key, text) { var el = card && card.querySelector('[data-g="' + key + '"]'); if (el) el.textContent = text; }
  form.addEventListener("input", function () {
    show("to", form.toName.value.trim() || "someone who draws");
    show("from", form.from.value.trim() || "you");
    show("months", (form.querySelector("input[name=plan]:checked") || {}).value || "3");
  });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var err = $("club-gift-error"), btn = form.querySelector("button[type=submit]");
    err.textContent = "";
    var data = {
      plan: (form.querySelector("input[name=plan]:checked") || {}).value,
      start: (form.querySelector("input[name=start]:checked") || {}).value,
      toName: form.toName.value, to: form.to.value, from: form.from.value, note: form.note.value,
    };
    if (!data.toName.trim() || !data.from.trim()) { err.textContent = "Please add their name and yours."; return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.to.trim())) { err.textContent = "Please check their email address."; return; }
    btn.disabled = true; btn.textContent = "One moment...";
    fetch("/api/club-gift", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (res) {
        if (res.ok && res.url) { location.href = res.url; return; }
        err.textContent = res.error || "Something went wrong. Please try again.";
        btn.disabled = false; btn.textContent = "Continue to payment";
      })
      .catch(function () { err.textContent = "Couldn't connect. Please try again."; btn.disabled = false; btn.textContent = "Continue to payment"; });
  });
})();
