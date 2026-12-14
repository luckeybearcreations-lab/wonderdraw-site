// /thanks page: finds the paid order (Stripe session or Club monthly credit),
// then lets the parent upload the drawing. Also handles "send this as a gift".
(function () {
  var q = new URLSearchParams(location.search);
  var sessionId = q.get("session_id") || "";
  var credit = q.get("credit") || "";
  var $ = function (id) { return document.getElementById(id); };
  var show = function (id) { ["checking", "missing", "done", "upload", "sent"].forEach(function (s) { var el = $(s); if (el) el.hidden = s !== id; }); };
  var MAX = 15 * 1024 * 1024;
  var total = 1;
  // Club months hold several drawings: say how many are left, and offer "send another".
  function leftLine(left) {
    var el = $("left-line"); if (!el) return;
    el.hidden = total < 2;
    el.textContent = left === total ? "You can send up to " + total + " drawings with this link, one at a time." : left + " of " + total + " drawings left with this link.";
  }
  function doneLine(left) {
    var el = $("more-line"), btn = $("another"); if (!el || !btn) return;
    el.hidden = btn.hidden = !(total > 1 && left > 0);
    if (total > 1) el.textContent = left > 0 ? "You can send " + left + " more with this same link, now or later this month." : "That's all " + total + " drawings for this link.";
    if (total > 1 && left === 0) el.hidden = false;
  }

  function api(path) {
    var p = new URLSearchParams();
    if (sessionId) p.set("session_id", sessionId);
    if (credit) p.set("credit", credit);
    return path + "?" + p.toString();
  }

  if (!sessionId && !credit) { show("missing"); return; }

  fetch(api("/api/session")).then(function (r) { return r.json().catch(function () { return { ok: false }; }); }).then(function (info) {
    if (!info.ok) { show("missing"); return; }
    document.querySelectorAll("[data-package]").forEach(function (el) { el.textContent = info.package; });
    total = info.total || 1;
    if (info.uploaded) { doneLine(0); show("done"); return; }
    leftLine(info.left);
    if (info.key === "bundle") $("scene-field").hidden = false;
    if (info.month) $("month-line").hidden = false, $("month-name").textContent = info.month;
    show("upload");
    if (info.giftable) $("gift-box").hidden = false;
  }).catch(function () { show("missing"); });

  // ----- photo picker with preview -----
  var input = $("photo"), zone = $("dropzone"), preview = $("preview"), label = $("drop-label");
  var chosen = null;
  function pick(file) {
    if (!file) return;
    chosen = file;
    $("upload-error").textContent = "";
    label.textContent = file.name + " (" + (file.size / 1048576).toFixed(1) + " MB)";
    if (/^image\/(jpeg|png|webp)$/.test(file.type)) {
      preview.src = URL.createObjectURL(file);
      preview.hidden = false;
    } else {
      preview.hidden = true; // HEIC can't preview in most browsers; it still uploads fine.
    }
  }
  if (input) {
    input.addEventListener("change", function () { pick(input.files[0]); });
    ["dragenter", "dragover"].forEach(function (ev) { zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.add("drag"); }); });
    ["dragleave", "drop"].forEach(function (ev) { zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.remove("drag"); }); });
    zone.addEventListener("drop", function (e) { if (e.dataTransfer.files[0]) pick(e.dataTransfer.files[0]); });
  }

  // Big phone photos get shrunk in the browser so uploads are quick and under the limit.
  function shrink(file) {
    return new Promise(function (resolve) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || (file.size < 4 * 1048576)) return resolve(file);
      var img = new Image();
      img.onload = function () {
        var max = 3200, r = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement("canvas");
        c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (b) { resolve(b ? new File([b], "drawing.jpg", { type: "image/jpeg" }) : file); }, "image/jpeg", 0.9);
      };
      img.onerror = function () { resolve(file); };
      img.src = URL.createObjectURL(file);
    });
  }

  var form = $("upload-form");
  if (form) form.addEventListener("submit", function (e) {
    e.preventDefault();
    var err = $("upload-error");
    if (!chosen) { err.textContent = "Please choose a photo of the drawing."; return; }
    if (!form.consent.checked) { err.textContent = "Please confirm you're the child's parent or guardian."; return; }
    var btn = form.querySelector("button[type=submit]");
    btn.disabled = true; btn.textContent = "Uploading…";
    $("bar").hidden = false;
    shrink(chosen).then(function (file) {
      if (file.size > MAX) { throw new Error("That photo is over 15 MB. Try a screenshot of it, or email it to us."); }
      var fd = new FormData(form);
      fd.set("photo", file, file.name || "drawing.jpg");
      if (sessionId) fd.set("session_id", sessionId);
      if (credit) fd.set("credit", credit);
      return new Promise(function (resolve, reject) {
        var x = new XMLHttpRequest();
        x.open("POST", "/api/order");
        x.upload.onprogress = function (ev) { if (ev.lengthComputable) $("bar-fill").style.width = Math.round(ev.loaded / ev.total * 100) + "%"; };
        x.onload = function () { var d = {}; try { d = JSON.parse(x.responseText); } catch (_) {} if (x.status < 300 && d.ok) resolve(d); else reject(new Error(d.error || "Upload failed. Please try again.")); };
        x.onerror = function () { reject(new Error("The upload didn't go through. Check your connection and try again.")); };
        x.send(fd);
      });
    }).then(function (d) { doneLine(d.left || 0); show("done"); window.scrollTo(0, 0); })
      .catch(function (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = "Send the drawing"; $("bar").hidden = true; });
  });

  var another = $("another");
  if (another) another.addEventListener("click", function () { location.reload(); });

  // ----- gift: email the upload link to someone else -----
  var gift = $("gift-form");
  if (gift) gift.addEventListener("submit", function (e) {
    e.preventDefault();
    var msg = $("gift-msg"); msg.textContent = "";
    var btn = gift.querySelector("button"); btn.disabled = true;
    var body = { to: gift.to.value, from: gift.from.value, note: gift.note.value, session_id: sessionId, credit: credit };
    fetch("/api/gift", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (d.ok) { show("sent"); $("sent-to").textContent = gift.to.value; } else { msg.textContent = d.error || "That didn't send. Please try again."; btn.disabled = false; } })
      .catch(function () { msg.textContent = "That didn't send. Please try again."; btn.disabled = false; });
  });
})();
