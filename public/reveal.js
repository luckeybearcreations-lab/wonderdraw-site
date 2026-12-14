// Before/after slider plus a "download reveal video" button.
// The video is drawn on a canvas and recorded in the browser: 6 seconds,
// drawing first, then a soft wipe to the finished art.
(function () {
  document.querySelectorAll("[data-reveal]").forEach(function (box) {
    var range = box.querySelector('input[type="range"]');
    var before = box.querySelector(".reveal-before");
    var handle = document.createElement("span");
    handle.className = "handle";
    box.appendChild(handle);
    function set(v) {
      before.style.clipPath = "inset(0 " + (100 - v) + "% 0 0)";
      handle.style.left = v + "%";
    }
    range.addEventListener("input", function () { set(range.value); });
    set(range.value);
  });

  var rec = document.querySelector("[data-record]");
  if (!rec) return;
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { rec.hidden = true; return; }
  rec.addEventListener("click", function () {
    var box = document.querySelector("[data-reveal]");
    var art = box.querySelector(":scope > img");
    var drawing = box.querySelector(".reveal-before img");
    var w = Math.min(art.naturalWidth || 1080, 1080);
    var h = Math.round(w * ((art.naturalHeight || 1080) / (art.naturalWidth || 1080)));
    var c = document.createElement("canvas");
    c.width = w; c.height = h;
    var ctx = c.getContext("2d");
    var types = ["video/mp4", "video/webm;codecs=vp9", "video/webm"];
    var type = types.find(function (t) { return MediaRecorder.isTypeSupported(t); }) || "";
    var stream = c.captureStream(30);
    var mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    var chunks = [];
    mr.ondataavailable = function (e) { if (e.data.size) chunks.push(e.data); };
    mr.onstop = function () {
      var blob = new Blob(chunks, { type: mr.mimeType || "video/webm" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "wonderdraw-reveal." + (blob.type.indexOf("mp4") > -1 ? "mp4" : "webm");
      document.body.appendChild(a); a.click(); a.remove();
      rec.disabled = false; rec.textContent = "Download reveal video";
    };
    function fit(img) {
      var r = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      var iw = img.naturalWidth * r, ih = img.naturalHeight * r;
      return [(w - iw) / 2, (h - ih) / 2, iw, ih];
    }
    function ease(t) { return t * t * (3 - 2 * t); }
    var start = performance.now(), dur = 6000;
    rec.disabled = true; rec.textContent = "Making your video…";
    mr.start();
    (function frame(now) {
      var t = Math.min((now - start) / dur, 1);
      var p = t < 0.25 ? 0 : t > 0.75 ? 1 : ease((t - 0.25) / 0.5);
      var a = fit(art), d = fit(drawing);
      ctx.drawImage(art, a[0], a[1], a[2], a[3]);
      ctx.save(); ctx.beginPath(); ctx.rect(w * p, 0, w * (1 - p), h); ctx.clip();
      ctx.drawImage(drawing, d[0], d[1], d[2], d[3]); ctx.restore();
      if (p > 0 && p < 1) { ctx.fillStyle = "#fff"; ctx.fillRect(w * p - 2, 0, 4, h); }
      if (t < 1) requestAnimationFrame(frame); else setTimeout(function () { mr.stop(); }, 150);
    })(start);
  });
})();
