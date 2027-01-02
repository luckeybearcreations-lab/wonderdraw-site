// WonderDraw site helpers: mobile menu and date-limited notices.
(function () {
  var btn = document.querySelector(".menu-toggle");
  var nav = document.getElementById("nav");
  if (btn && nav) {
    btn.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }
  // Anything marked data-until="ISO date" disappears after that moment,
  // and data-after="ISO date" only shows after it. Keeps holiday copy honest.
  var now = Date.now();
  // Valentine's 2027: the banner opens the gift page, and gives the late date from January 23 to 29.
  document.querySelectorAll('.notice[data-until="2027-01-23T05:59:00Z"]').forEach(function (el) {
    var late = now > Date.parse("2027-01-23T05:59:00Z");
    if (late) el.setAttribute("data-until", "2027-01-30T05:59:00Z");
    el.firstElementChild.innerHTML = late
      ? 'Running late for Valentine\'s Day? Order by <b>January 29</b>. <a href="/valentines">See what still works</a>'
      : 'For Valentine\'s Day, order by <b>January 22</b>. <a href="/valentines">See the gifts</a>';
  });
  document.querySelectorAll("[data-until]").forEach(function (el) {
    if (now > Date.parse(el.getAttribute("data-until"))) el.hidden = true;
  });
  document.querySelectorAll("[data-after]").forEach(function (el) {
    // Written hidden in the page, so it never flashes early or without JavaScript.
    var until = el.getAttribute("data-until");
    el.hidden = now < Date.parse(el.getAttribute("data-after")) || Boolean(until && now > Date.parse(until));
  });
  // Contact form: topic is a row of tap cards. Prefill it from the link (?topic=keepsake&item=mug).
  var form = document.getElementById("contact-form");
  if (form) {
    var q = new URLSearchParams(location.search);
    var pickRadio = function (name, value) {
      var el = value && form.querySelector('input[name="' + name + '"][value="' + value.replace(/[^a-z-]/g, "") + '"]');
      if (el) el.checked = true;
    };
    pickRadio("topic", q.get("topic"));
    pickRadio("item", q.get("item"));
    if (q.get("order") && form.order) form.order.value = q.get("order").slice(0, 40);
    var itemBox = document.getElementById("item-pick");
    var syncItem = function () {
      var t = form.querySelector('input[name="topic"]:checked');
      var on = Boolean(t && t.value === "keepsake");
      if (itemBox) {
        itemBox.hidden = !on;
        itemBox.querySelectorAll("input").forEach(function (i) { i.disabled = !on; });
      }
    };
    form.addEventListener("change", syncItem);
    syncItem();
  }
  // Keepsakes page: the "Request" button carries the tapped keepsake to the contact form.
  var keep = document.getElementById("keep-pick"), keepGo = document.getElementById("keep-go");
  if (keep && keepGo) {
    keep.addEventListener("change", function () {
      var c = keep.querySelector("input:checked");
      keepGo.href = "/contact?topic=keepsake&item=" + (c ? c.value : "canvas");
    });
  }
  // Home: "Not sure which one?" picker. One tap-answer question at a time, then our pick.
  var picker = document.getElementById("pkg-picker");
  if (picker) {
    var answers = {};
    var steps = picker.querySelectorAll("[data-step]");
    var go = function (name) { steps.forEach(function (st) { st.hidden = st.getAttribute("data-step") !== name; }); };
    var R = {
      spark: ["Spark Sketch, $24", "One drawing, one art style, with a private proof first.", "/go/spark"],
      reveal: ["Magic Reveal, $49", "The art plus a before-and-after reveal video, and 1 round of changes.", "/go/reveal"],
      bundle: ["Big Imagination Bundle, $79", "The art, the reveal video and a background scene you describe, with up to 2 rounds of changes.", "/go/bundle"],
      club: ["WonderDraw Club, $19 a month", "Up to 4 drawings turned into art every month. Cancel anytime.", "/go/club"],
      giftclub: ["Gift the Club, from $57", "3, 6 or 12 prepaid months, up to 4 drawings a month. Nothing renews.", "/gift"]
    };
    var show = function (key) {
      var r = R[key];
      picker.querySelector('[data-r="name"]').textContent = r[0];
      picker.querySelector('[data-r="why"]').textContent = r[1] + (answers.who === "gift" && key !== "giftclub" ? " After checkout you can email the upload link to them." : "");
      picker.querySelector('[data-r="go"]').href = r[2];
      go("result");
    };
    picker.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      if (b.hasAttribute("data-restart")) { answers = {}; go("who"); return; }
      var step = b.closest("[data-step]").getAttribute("data-step"), a = b.getAttribute("data-a");
      answers[step] = a;
      if (step === "who") go("how");
      else if (step === "how") { if (a === "lots") show(answers.who === "gift" ? "giftclub" : "club"); else go("want"); }
      else if (step === "want") show(a);
    });
  }
})();
