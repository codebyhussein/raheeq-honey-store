/* ---- مقدمة الموقع ----
   النسخة الافتراضية (honey): قطرة عسل بتنزل وتضرب السطح، السطح بيرد بموجتين رقيقتين ووهج دافي،
   والحبيبات اللي مليانة الشاشة بتتسحب من الأطراف لجوه وتكوّن اللوجو، ويقف لحظة، وبعدها الصفحة بتفتح.
   النسخة القديمة (crumble) لسه موجودة للمقارنة: افتح الموقع بـ ?intro=crumble
   وإيقاف المقدمة خالص: ?intro=off
*/
(function () {
  "use strict";
  var wrap = document.getElementById("rkIntro");
  if (!wrap) return;

  var finished = false, failsafe;

  function done() {
    if (finished) return;
    finished = true;
    clearTimeout(failsafe);
    wrap.classList.add("is-done");
    document.documentElement.classList.remove("rk-intro-active");
    setTimeout(function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 420);
  }

  var param = "";
  try { param = String(new URLSearchParams(location.search).get("intro") || "").toLowerCase(); } catch (e) { }
  if (param === "off" || param === "0" || param === "none") { done(); return; }

  var reduced = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

  function once(key) {
    try {
      if (sessionStorage.getItem(key) === "1") return false;
      sessionStorage.setItem(key, "1");
    } catch (e) { }
    return true;
  }

  var crumble = param === "crumble";
  if (reduced || !once(crumble ? "rk_intro_v3" : "rk_intro_v7")) { done(); return; }

  document.documentElement.classList.add("rk-intro-active");
  wrap.addEventListener("pointerdown", done, { passive: true });
  addEventListener("keydown", done, { once: true });

  var canvas = document.createElement("canvas");
  wrap.appendChild(canvas);
  var ctx = canvas.getContext("2d");
  if (!ctx) { done(); return; }

  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var W = canvas.width = Math.round(innerWidth * dpr);
  var H = canvas.height = Math.round(innerHeight * dpr);
  var cx0 = W / 2, cy0 = H / 2;
  var ease = function (t) { return 1 - Math.pow(1 - t, 3); };

  failsafe = setTimeout(done, 4200);

  var logo = new Image();
  logo.decoding = "async";
  logo.src = "assets/logo/raheeq-logo-640.webp";

  if (crumble) runCrumble(); else runHoney();

  /* ================= قطرة العسل + خلية سداسية ================= */
  function runHoney() {
    var FALL = 760;                          // نزول القطرة
    var BURST = 300;                         // البكسلات تتنطر بره من الضربة
    var GATHER_START = FALL + 340;
    var GATHER = 620;                        // ترجع تتلم وتكوّن اللوجو
    var GATHER_END = GATHER_START + GATHER;  // ~1720
    var HOLD_END = 2150;                     // وقفة على اللوجو الكامل
    var OPEN = 380;
    var TOTAL = HOLD_END + OPEN;

    var drops = [];
    for (var k = 0; k < 9; k++) {
      var ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.7;
      var sp = (150 + Math.random() * 240) * dpr;
      drops.push({ vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: (1.5 + Math.random() * 2.0) * dpr });
    }

    var logoSprite = null, logoW = 0, logoH = 0, logoR = 0, logoParts = null, logoImg = null;
    var buckets = [], bucketMap = {}, partSize = 3;

    function ensureLogo() {
      if (logoSprite || !logo.complete || !logo.naturalWidth) return;
      var box = Math.min(W * 0.46, 380 * dpr);
      var sc = Math.min(box / logo.naturalWidth, (H * 0.3) / logo.naturalHeight);
      logoW = Math.round(logo.naturalWidth * sc);
      logoH = Math.round(logo.naturalHeight * sc);
      logoR = Math.max(logoW, logoH) / 2;
      // اللوجو النهائي عنصر <img> من الأصل نفسه: حاد بأي كثافة بكسلات، من غير أي تقطيع
      if (!logoImg) {
        logoImg = document.createElement("img");
        logoImg.src = logo.src;
        logoImg.alt = "";
        logoImg.setAttribute("aria-hidden", "true");
        logoImg.style.cssText = "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);" +
          "width:" + (logoW / (W / innerWidth)).toFixed(2) + "px;height:" + (logoH / (W / innerWidth)).toFixed(2) + "px;" +
          "opacity:0;pointer-events:none;";
        wrap.appendChild(logoImg);
      }
      var oc = document.createElement("canvas");
      oc.width = logoW; oc.height = logoH;
      var octx = oc.getContext("2d");
      if (!octx) return;
      octx.drawImage(logo, 0, 0, logoW, logoH);
      logoSprite = oc;
      try {
        var data = octx.getImageData(0, 0, logoW, logoH).data;
        var step = Math.max(2, Math.round(logoW / 118));   // حبيبات ناعمة مش مكعبات
        partSize = Math.max(1.5, step * 0.92);
        var raw = [], x, y;
        for (y = 0; y < logoH; y += step) {
          for (x = 0; x < logoW; x += step) {
            var i4 = (y * logoW + x) * 4, a4 = data[i4 + 3];
            if (a4 < 180) continue;                        // من غير حواف ناعمة باهتة
            var rr2 = data[i4], gg2 = data[i4 + 1], bb2 = data[i4 + 2];
            var bkey = (rr2 >> 6) + "_" + (gg2 >> 6) + "_" + (bb2 >> 6) + "_" + (a4 > 215 ? 1 : 0);
            var bk = bucketMap[bkey];
            if (!bk) {
              bk = bucketMap[bkey] = { css: "rgb(" + rr2 + "," + gg2 + "," + bb2 + ")", al: a4 > 215 ? 1 : 0.72, xs: [] };
              buckets.push(bk);
            }
            raw.push({ hx: x, hy: y, bk: bk });
          }
        }
        // عدد الحبيبات على قد مساحة الشاشة، عشان التوزيع يغطي العرض والطول بالكامل
        var target = Math.max(3200, Math.min(13000, Math.round((W * H) / 430)));
        if (raw.length > target) {
          for (var si = raw.length - 1; si > 0; si--) { var sj = (Math.random() * (si + 1)) | 0; var tsw = raw[si]; raw[si] = raw[sj]; raw[sj] = tsw; }
          raw.length = target;
        }
        // توزيع مستطيل على كامل الشاشة (شبكة + عشوائية) — مفيش أي حد دايرة ولا تجمع دايرة
        var N = raw.length;
        var cols = Math.max(1, Math.round(Math.sqrt(N * (W / H))));
        var rows = Math.ceil(N / cols);
        var cw = W / cols, chh = H / rows;
        var cells = [];
        for (var r0 = 0; r0 < rows; r0++) { for (var c0 = 0; c0 < cols; c0++) cells.push([c0, r0]); }
        for (var ci = cells.length - 1; ci > 0; ci--) { var cj = (Math.random() * (ci + 1)) | 0; var tc = cells[ci]; cells[ci] = cells[cj]; cells[cj] = tc; }
        var parts = [];
        var maxDist = 1;
        for (var qi = 0; qi < N; qi++) {
          var cell = cells[qi], cxx = cell[0], cyy = cell[1];
          var sx0 = cxx * cw + Math.random() * cw;
          var sy0 = cyy * chh + Math.random() * chh;
          if (cxx === 0) sx0 = Math.random() * Math.min(cw, 7 * dpr);
          else if (cxx === cols - 1) sx0 = W - Math.random() * Math.min(cw, 7 * dpr);
          if (cyy === 0) sy0 = Math.random() * Math.min(chh, 7 * dpr);
          else if (cyy === rows - 1) sy0 = H - Math.random() * Math.min(chh, 7 * dpr);
          var hxa = (cx0 - logoW / 2) + raw[qi].hx, hya = (cy0 - logoH / 2) + raw[qi].hy;
          var dd = Math.sqrt((hxa - sx0) * (hxa - sx0) + (hya - sy0) * (hya - sy0));
          if (dd > maxDist) maxDist = dd;
          parts.push({ hx: raw[qi].hx, hy: raw[qi].hy, bk: raw[qi].bk, sx: sx0, sy: sy0, d: Math.random(), dist: dd });
        }
        // كل حبيبة بتبدأ تتحرك في وقت مختلف، فالحقل يفضل مليان الشاشة لآخر لحظة
        var t0a = FALL + 50, t0b = GATHER_END - 430;
        for (var qj = 0; qj < N; qj++) {
          var pp = parts[qj];
          var dur = 380 + (pp.dist / maxDist) * 260;
          var st1 = t0a + pp.d * (t0b - t0a);
          if (st1 + dur > GATHER_END - 20) st1 = GATHER_END - 20 - dur;
          if (st1 < t0a) st1 = t0a;
          pp.t0 = st1;
          pp.t1 = st1 + dur;
        }
        logoParts = parts;
      } catch (e) { }
    }

    var start = 0;
    function frame(now) {
      if (finished) return;
      if (!start) start = now;
      var t = now - start;
      window.__rkT = t;
      ctx.clearRect(0, 0, W, H);
      ensureLogo();
      if (!logoParts) { requestAnimationFrame(frame); return; }
      var ox = cx0 - logoW / 2, oy = cy0 - logoH / 2;

      // 1) القطرة بتنزل من فوق، بسرعة متزايدة، بلمعة وذيل رفيع
      if (t < FALL) {
        var dp = t / FALL;
        var fallDist = Math.min(H * 0.44, 560 * dpr);
        var dy0 = cy0 - fallDist * (1 - Math.pow(dp, 1.85));
        var rad = 10 * dpr, len = rad * (2.0 + 1.2 * dp);
        var trail = ctx.createLinearGradient(cx0, dy0 - len * 3.4, cx0, dy0 - len * 0.7);
        trail.addColorStop(0, "rgba(224,161,58,0)");
        trail.addColorStop(1, "rgba(214,146,40," + (0.20 * Math.min(1, dp * 2)).toFixed(3) + ")");
        ctx.fillStyle = trail;
        ctx.beginPath();
        ctx.moveTo(cx0 - rad * 0.30, dy0 - len * 0.7);
        ctx.lineTo(cx0, dy0 - len * 3.4);
        ctx.lineTo(cx0 + rad * 0.30, dy0 - len * 0.7);
        ctx.closePath();
        ctx.fill();
        var gd = ctx.createLinearGradient(cx0 - rad, dy0 - len, cx0 + rad, dy0 + rad);
        gd.addColorStop(0, "#f4c96f");
        gd.addColorStop(0.45, "#e0a13a");
        gd.addColorStop(1, "#bf7d16");
        ctx.fillStyle = gd;
        ctx.beginPath();
        ctx.moveTo(cx0, dy0 - len);
        ctx.bezierCurveTo(cx0 + rad * 0.95, dy0 - len * 0.45, cx0 + rad, dy0 + rad * 0.35, cx0, dy0 + rad);
        ctx.bezierCurveTo(cx0 - rad, dy0 + rad * 0.35, cx0 - rad * 0.95, dy0 - len * 0.45, cx0, dy0 - len);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(255,252,242,0.85)";
        ctx.beginPath();
        ctx.ellipse(cx0 - rad * 0.26, dy0 - rad * 0.2, rad * 0.2, rad * 0.3, -0.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2) السطح بيرد بموجتين عسل رقيقتين + وهج دافي خفيف ورا اللوجو
      if (t >= FALL) {
        var glowA = (t > TOTAL - 260 ? Math.max(0, (TOTAL - t) / 260) : 1) * Math.min(1, (t - FALL) / 420);
        var glowR = logoR * 2.5;
        var gl = ctx.createRadialGradient(cx0, cy0, 0, cx0, cy0, glowR);
        gl.addColorStop(0, "rgba(230,168,66," + (0.34 * glowA).toFixed(3) + ")");
        gl.addColorStop(0.34, "rgba(230,168,66," + (0.20 * glowA).toFixed(3) + ")");
        gl.addColorStop(0.66, "rgba(230,168,66," + (0.07 * glowA).toFixed(3) + ")");
        gl.addColorStop(1, "rgba(230,168,66,0)");
        ctx.fillStyle = gl;
        ctx.beginPath();
        ctx.arc(cx0, cy0, glowR, 0, Math.PI * 2);
        ctx.fill();

        for (var wv = 0; wv < 2; wv++) {
          var wp = (t - FALL - wv * 260) / 1000;
          if (wp <= 0) continue;
          if (wp > 1) wp = 1;
          var wr = 10 * dpr + logoR * 2.55 * ease(wp);
          ctx.strokeStyle = "rgba(198,126,26," + (0.55 * (1 - wp) * (1 - wp)).toFixed(3) + ")";
          ctx.lineWidth = Math.max(1, 2.0 * dpr * (1 - wp * 0.75));
          ctx.beginPath();
          ctx.arc(cx0, cy0, wr, 0, Math.PI * 2);
          ctx.stroke();
        }

        // رشة عسل صغيرة من الضربة
        var tt2 = (t - FALL) / 1000;
        if (tt2 > 0 && tt2 < 0.42) {
          for (var di = 0; di < drops.length; di++) {
            var dd = drops[di];
            ctx.fillStyle = "rgba(224,161,58," + (0.6 * (1 - tt2 / 0.42)).toFixed(3) + ")";
            ctx.beginPath();
            ctx.arc(cx0 + dd.vx * tt2 * 0.6, cy0 + dd.vy * tt2 * 0.6 + 620 * dpr * tt2 * tt2, dd.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 4) الحبيبات: الشاشة كلها مليانة بيها، وبتتسحب من الأطراف لجوه وتكوّن اللوجو
      var fieldA = 0;
      if (t < GATHER_END) {
        var TRAVEL_START = FALL + 40;
        fieldA = Math.min(1, Math.max(0, (t - TRAVEL_START) / 200));
        for (var bi = 0; bi < buckets.length; bi++) buckets[bi].n = 0;
        for (var pi = 0; pi < logoParts.length; pi++) {
          var q2 = logoParts[pi];
          var st0 = q2.t0;
          if (t <= st0) continue;
          var gp = (t - st0) / (q2.t1 - st0);
          if (gp > 1) gp = 1;
          var ge;
          if (gp < 0.5) ge = 4 * gp * gp * gp;
          else { var w2 = 2 - 2 * gp; ge = 1 - w2 * w2 * w2 * 0.5; }
          var hx0 = ox + q2.hx, hy0 = oy + q2.hy;
          var arr2 = q2.bk.xs, nn = q2.bk.n || 0;
          arr2[nn] = q2.sx + (hx0 - q2.sx) * ge;
          arr2[nn + 1] = q2.sy + (hy0 - q2.sy) * ge;
          q2.bk.n = nn + 2;
        }
        for (var bj = 0; bj < buckets.length; bj++) {
          var bk2 = buckets[bj];
          if (!bk2.n) continue;
          ctx.globalAlpha = bk2.al * fieldA;
          ctx.fillStyle = bk2.css;
          ctx.beginPath();
          for (var k2 = 0; k2 < bk2.n; k2 += 2) ctx.rect(bk2.xs[k2], bk2.xs[k2 + 1], partSize, partSize);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // 5) اللوجو بيكمل لما البكسلات تلم، وبعدها الأصل الحاد نفسه
      if (t >= GATHER_END - 160 && t < GATHER_END) {
        var la2 = Math.min(1, (t - (GATHER_END - 160)) / 160);
        ctx.globalAlpha = la2;
        ctx.drawImage(logoSprite, ox, oy);
        ctx.globalAlpha = 1;
      }
      if (logoImg) logoImg.style.opacity = t >= GATHER_END ? "1" : "0";

      if (t >= TOTAL) { done(); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* ================= النسخة القديمة: اللوجو بيتفتّت بيكسل ================= */
  function runCrumble() {
    var HOLD = 1500, SCATTER = 950, TOTAL = HOLD + SCATTER;

    var img = new Image();
    img.onerror = done;
    img.onload = function () {
      if (finished) return;
      var target = Math.min(innerWidth * 0.44, 360) * dpr;
      var scale = Math.min(target / img.width, (innerHeight * 0.34 * dpr) / img.height);
      var w = Math.round(img.width * scale), h = Math.round(img.height * scale);
      var off = document.createElement("canvas");
      off.width = w; off.height = h;
      var octx = off.getContext("2d");
      octx.drawImage(img, 0, 0, w, h);
      var data = octx.getImageData(0, 0, w, h).data;
      var step = Math.max(2, Math.round(w / 95));
      var ox = (W - w) / 2, oy = (H - h) / 2;
      var parts = [], spread = Math.max(W, H) * 0.55, i, x, y;
      for (y = 0; y < h; y += step) {
        for (x = 0; x < w; x += step) {
          i = (y * w + x) * 4;
          var a = data[i + 3];
          if (a < 40) continue;
          var px = ox + x, py = oy + y;
          var ang = Math.random() * Math.PI * 2;
          var dist = spread * (0.25 + Math.random() * 1.1);
          parts.push({
            px: px, py: py,
            tx: px + Math.cos(ang) * dist, ty: py + Math.sin(ang) * dist,
            r: data[i], g: data[i + 1], b: data[i + 2], a: a / 255,
            d: Math.random() * 90, s: Math.max(1.4, step * 0.85)
          });
        }
      }

      var start = 0;
      function frame(now) {
        if (finished) return;
        if (!start) start = now;
        var t = now - start;
        ctx.clearRect(0, 0, W, H);
        if (t < HOLD) {
          var a1 = Math.min(1, t / 320), s1 = 0.96 + 0.04 * a1;
          ctx.globalAlpha = a1;
          ctx.save();
          ctx.translate(W / 2, H / 2); ctx.scale(s1, s1); ctx.translate(-W / 2, -H / 2);
          ctx.drawImage(off, ox, oy, w, h);
          ctx.restore();
          ctx.globalAlpha = 1;
        } else {
          var p = Math.min(1, (t - HOLD) / SCATTER);
          for (var k = 0; k < parts.length; k++) {
            var q = parts[k];
            var lp = Math.max(0, Math.min(1, (t - HOLD - q.d) / (SCATTER - q.d)));
            if (lp <= 0) continue;
            var e = ease(lp);
            ctx.globalAlpha = (1 - Math.pow(lp, 1.8)) * q.a;
            ctx.fillStyle = "rgb(" + q.r + "," + q.g + "," + q.b + ")";
            ctx.fillRect(q.px + (q.tx - q.px) * e, q.py + (q.ty - q.py) * e, q.s, q.s);
          }
          ctx.globalAlpha = 1;
          if (p >= 1 && t >= TOTAL) { done(); return; }
        }
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    };
    img.src = "assets/logo/raheeq-logo-640.webp";
  }
})();
