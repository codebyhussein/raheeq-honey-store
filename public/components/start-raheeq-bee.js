/* بيشغّل بابل «هل تعلم» ببطاقات بنك المعرفة المعتمد (نصها بس، من غير توليد).
   وكمان بيمنع الكارت إنه يغطي شريط سعر الهيرو أو زر «اطلب دلوقتي»: بيثبّته تحت الهيدر فوق الصورة. */
(function () {
  "use strict";
  var MARGIN = 10;
  var GAP_TOP = 8;

  function headerBottom() {
    var t = document.querySelector(".topbar");
    if (!t) return 8;
    var r = t.getBoundingClientRect();
    return Math.max(8, r.bottom + GAP_TOP);
  }

  /* الكارت لازم يفضل تحت الهيدر الثابت، وفوق شريط سعر الهيرو، ومش فوق زر الطلب.
     لو مفيش مساحة كفاية بينهم: نخفي الكارت في الدورة دي بدل ما يبان مقصوص. */
  function clampCard() {
    var b = document.querySelector(".raheeq-bee");
    if (!b) return;
    var r = b.getBoundingClientRect();
    if (!r.height) return;
    var minTop = headerBottom();                                  // تحت الهيدر الثابت
    var pill = document.querySelector(".hs__copy");
    var limitBottom = pill ? pill.getBoundingClientRect().top - MARGIN : window.innerHeight - 12; // فوق شريط السعر/زر الطلب
    var room = limitBottom - minTop;
    if (room < r.height + 4) {                                    // مفيش مساحة نظيفة: نتخطى الدورة
      b.style.visibility = "hidden";
      b.style.pointerEvents = "none";
      return;
    }
    b.style.visibility = "";
    b.style.pointerEvents = "";
    // الكارت بيتوسّط نفسه بـ translate(-50%,-50%)، فالـ top معناه مركز الكارت مش حافته
    var centre = r.top + r.height / 2;
    var minCentre = minTop + r.height / 2;
    var maxCentre = limitBottom - r.height / 2;
    var next = Math.min(Math.max(centre, minCentre), maxCentre);
    if (Math.abs(next - centre) > 0.5) {
      b.style.setProperty("--rb-y", Math.round(next) + "px");
      b.style.top = Math.round(next) + "px";
    }
  }

  function watch() {
    clampCard();
    try { new MutationObserver(clampCard).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"] }); } catch (e) { }
    window.addEventListener("resize", clampCard, { passive: true });
    window.addEventListener("scroll", clampCard, { passive: true });
    setInterval(clampCard, 900);
  }

  var KEY = "raheeq:bee-facts:dismissed:v1";
  function off() { try { return window.localStorage.getItem(KEY) === "1"; } catch (e) { return false; } }
  function rememberOff() { try { window.localStorage.setItem(KEY, "1"); } catch (e) { } }

  function go() {
    if (!window.ReheeqBee) return;
    if (off()) return;
    document.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest(".raheeq-bee button") : null;
      if (btn) rememberOff();
    }, true);
    fetch("/api/assistant", { headers: { Accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.ok || !Array.isArray(j.facts)) return;
        var facts = j.facts.map(function (f) { return f && f.text; }).filter(function (t) { return typeof t === "string" && t.trim(); });
        if (!facts.length) return;
        window.ReheeqBee.start({
          facts: facts,
          beeSrc: "assets/brand/bee-natural.webp",
          avoidSelector: ".rk-fab,.cartbar,.topbar,.hs__copy,.hs__acts",
          pauseSelector: ".rk-panel"
        });
        watch();
      })
      .catch(function () { });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();
