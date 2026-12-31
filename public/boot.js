"use strict";
// بيجيب الأسعار الحالية من السيرفر (اللي بيعدّلها صاحب المتجر من الأدمن) قبل ما الموقع يشتغل.
// لو السيرفر اتأخر أكتر من ثانيتين أو فشل، الموقع بيشتغل بالأسعار المكتوبة فيه.
(function () {
  // شريط التحميل: بيتحرك مع المراحل الحقيقية (بداية، الأسعار وصلت، الموقع اشتغل)
  var bar = document.getElementById("loadBar"), root = document.documentElement;
  window.__rkLoad = function (p) {
    if (bar) bar.style.setProperty("--lp", String(p));
    if (p >= 1) setTimeout(function () { root.classList.add("rk-loaded"); }, 250);
  };
  window.__rkLoad(0.3);
  // لو السكريبت الأساسي ما اشتغلش لأي سبب: الهيرو يظهر والشريط يختفي بدل ما الصفحة تفضل فاضية
  setTimeout(function () { var h = document.getElementById("hero"); if (h) h.classList.add("is-ready"); window.__rkLoad(1); }, 6000);
  var done = false;
  function go() { if (done) return; done = true; window.__rkLoad(0.7); var pc = document.createElement("script"); pc.src = "phone-country.js?v=67"; pc.onload = function () { var s = document.createElement("script"); s.src = "app.js?v=71"; document.body.appendChild(s); }; document.body.appendChild(pc); }
  var t = setTimeout(go, 2000);
  try {
    fetch("/api/prices", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!(d && d.ok && Array.isArray(d.products))) return;
        window.__PRICES = d.products;
        // وصلت متأخرة؟ بنطبّقها ونعيد الرسم بدل ما منتج يفضل «السعر عند الطلب»
        if (done && typeof window.__applyPrices === "function") {
          try {
            if (window.__applyPrices(d.products) && typeof window.renderProducts === "function") window.renderProducts();
          } catch (e) { /* ignore */ }
        }
      })
      .catch(function () {}).then(function () { clearTimeout(t); go(); });
  } catch (e) { clearTimeout(t); go(); }
})();
