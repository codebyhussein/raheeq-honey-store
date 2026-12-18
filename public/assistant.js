/* مساعد رحيق: شات النحلة. بيستخدم /api/assistant (موديل لغوي) للفهم،
   وبيستخدم نفس سلة وفلوم الموقع للطلب — مفيش أي كتابة مباشرة على قاعدة البيانات من هنا. */
(function () {
  "use strict";
  var API = "/api/assistant";
  var WA = "201220780112";
  var MAX = 24; // عدد الرسائل اللي بتتبعت للموديل في المرة الواحدة

  var S = { open: false, busy: false, msgs: [], step: "idle", ord: null, facts: [], tipIdx: 0, unread: 0, tipsOff: false, seen: false };
  // رسالة الترحيب: سطر واحد يتغيّر من هنا بس
  var GREET_TEXT = "أهلاً 👋 أنا رحيق، مساعد ذكي بالـ AI — اسألني عن أي عسل أو سعر.";
  var GREET_KEY = "raheeq:assistant:greeted:v1";
  var TIPS_KEY = "raheeq:bee-facts:dismissed:v1";
  var SEEN_KEY = "raheeq:assistant:seen:v1";

  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function $(id) { return document.getElementById(id); }
  function wa(text) { return "https://wa.me/" + WA + "?text=" + encodeURIComponent(text || "السلام عليكم، محتاج مساعدة من رحيق الدار"); }

  /* ---------- منتجات الموقع (نفس مصدر الصفحة) ---------- */
  function allProducts() { try { return typeof PRODUCTS !== "undefined" && Array.isArray(PRODUCTS) ? PRODUCTS : []; } catch (e) { return []; } }
  function byId(id) { return allProducts().filter(function (p) { return p.id === id; })[0] || null; }
  /* سعر الوحدة من نفس المصدر اللي السلة بتستخدمه (/api/prices).
     لو المصدر مالوش سعر: «السعر عند الطلب» — وممنوع أي رقم بديل يوصل للعميل أو لكارت المراجعة. */
  function priceOf(p) {
    if (!p || !p.sizes || !p.sizes.length) return null;
    var s = p.sizes[0];
    if (s.price != null) { logPrice(p.id, s.price, "api"); return s.price; }
    // لو السعر مش في الكتالوج المحلي، بنجرّب اللقطة اللايف اللي جاية من /api/assistant
    if (S && S.snapshot && S.snapshot[p.id] != null) { logPrice(p.id, S.snapshot[p.id], "snapshot"); return S.snapshot[p.id]; }
    logPrice(p.id, null, "ask");
    return null;
  }
  var priceLog = {};
  function logPrice(id, price, src) {
    var k = id + "|" + src + "|" + price;
    if (priceLog[k]) return;
    priceLog[k] = 1;
    try { console.info("[rk-price]", id, price == null ? "null" : price, "source=" + src); } catch (e) { }
  }

  function money(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "،") + " ج.م"; }
  function normPhone(v) {
    if (window.RKPhoneIntl && window.RKPhoneIntl.normalizePhone) return window.RKPhoneIntl.normalizePhone(v);
    var AR = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9" };
    var s = String(v || "").replace(/[٠-٩۰-۹]/g, function (d) { return AR[d]; }).replace(/[\s\-().\u00a0]/g, "");
    if (s.charAt(0) === "+") return "+" + s.slice(1).replace(/[^0-9]/g, "");
    return s.replace(/[^0-9]/g, "");
  }
  /* أي رقم دولي: ٧ لـ ١٥ رقم بعد شيل المسافات والشرطات. الرقم بيتحفظ زي ما الزائر كتبه. */
  function okPhone(s) {
    if (window.RKPhoneIntl && window.RKPhoneIntl.validPhone) return window.RKPhoneIntl.validPhone(s);
    var d = String(s || "").replace(/[^0-9]/g, ""); return d.length >= 7 && d.length <= 15;
  }

  /* قاعدة أمان ثابتة في الكود: عسل للرضّع ممنوع تحت سنة، مهما كان السؤال. */
  var INFANT_WARNING = "ممنوع تمامًا ندي عسل لأي طفل أقل من سنة كاملة، لأن العسل ممكن يكون فيه بكتيريا التسمم الوشقي (الرضّع) اللي خطرها على الرضّع كبير. بعد ما يكمل سنة، الموضوع بيختلف. ولو عندك سؤال عن طفلك تحديدًا، اسأل دكتور الأطفال.";

  var CHILD_OK = "بعد ما يتم سنة، العسل ينفع كأكل عادي للطفل، وأي كمية بتتحسب ضمن السكريات اليومية. تنبيه: العسل ممنوع قبل سنة.";
  function safetyAnswer(text) {
    var t = String(text || "").replace(/[إأآ]/g, "ا");
    var babyWords = /(طفل|طفله|طفلة|رضيع|رضيعه|رضيعة|بيبي|بيبه|مولود|ابني|بنتي|عيل|عيله)/.test(t);
    var ageWords = /(شهور|شهر|سنه|سنة|سنين|اسبوع|اسابيع|عمره|عمرها|اقل من سنه|تحت سنه)/.test(t);
    var ageNumbers = /([0-9٠-٩]|واحد|اتنين|تنين|تلات|ثلاثه|اربعه|خمسه|ست|سته|سبع|سبعه|تمان|تمن|تمانيه|تسع|تسعه|عشر|عشره|حداشر|اتناشر)/.test(t);
    var honeyWord = /(عسل|موالح|سدر|برسيم)/.test(t);
    var monthsMention = /(شهور|شهر|عمره|عمرها)/.test(t) && ageNumbers;
    var aboutChild = monthsMention || (babyWords && (ageWords || ageNumbers || honeyWord)) || (ageWords && ageNumbers && honeyWord);
    var aboutHoney = /(عسل|موالح|سدر|برسيم|خلطه|مكسرات|شمع|غذاء ملكات|لقاح)/.test(t);
    // سنّة أو أكتر: العسل ينفع، والرد يبقى مفيد مش تحذير
    var grown = /(?:^|[\s،,])([1-9]|1[0-7]|واحد|اتنين|تنين|تلات|ثلاثه|اربعه|خمسه|ست|سته|سبع|سبعه|تمان|تمن|تمانيه|تسع|تسعه|عشر|عشره)(\s*)(سنه|سنة|سنين|سنوات|سنة ونص|ونص)/.test(t);
    var infant = /(اقل من سنه|أقل من سنة|تحت سنه|تحت سنة|شهور|شهر|رضيع|رضيعه|رضيعة|بيبي|بيبه|مولود|لسه مولود)/.test(t);
    if (aboutChild && grown && !infant) return CHILD_OK;
    if (aboutChild) return INFANT_WARNING;   // عمر طفل بالشهور أو كلمة طفل = تحذير إلزامي، من غير شرط ذكر العسل
    return null;
  }

  function isCancel(text) {
    var t = String(text || "").replace(/[إأآ]/g, "ا").trim();
    if (/^(لا|لأ|لاء|مش عايز|مش عاوز|بلاش|خلص|كفايه)$/.test(t)) return true;
    return /(الغاء|الغي|بلاش|وقف|كفايه|مش عايز اكمل|مش عاوز اكمل|مش عايز اطلب|مش عاوز اطلب|لا مش عايز|لا مش عاوز|مش دلوقتي|لا شكرا|لأ شكرا|مش عايز حاجه|مش عاوز حاجه)/.test(t);
  }

  /* طلب صريح بس هو اللي يغيّر السلة (القاعدة والكميات في assistant-order.js). */
  function isOrderRequest(text) { return window.RKOrder ? window.RKOrder.isOrderRequest(text) : false; }
  function parsedItems(text) {
    if (!window.RKOrder) return { items: [], unclear: false };
    return window.RKOrder.parseItems(text, allProducts());
  }

  var TOPICS = [
    { k: ["توصيل", "شحن", "بيوصل", "يوصل", "مصاريف", "بتوصلوا", "توصلوا", "اسكندريه", "اسكندرية", "المحافظات", "منطقه", "منطقة", "القاهره", "الجيزه"], q: "توصيل" },
    { k: ["دفع", "ادفع", "فيزا", "كاش", "فودافون", "محفظه"], q: "دفع" },
    { k: ["مبيع", "الاكثر", "اشهر", "أشهر", "بتاعكم"], q: "مبيع" },
    { k: ["كحه", "سعال", "برد", "زكام", "رشح", "حلق"], q: "كحه" },
    { k: ["سكر", "سكري"], q: "سكر" },
    { k: ["حساسيه", "حساسية"], q: "حساسيه" },
    { k: ["حمل", "حامل", "رضاعه"], q: "حمل" },
    { k: ["تبلور", "متجمد", "جمد", "متحجر"], q: "تبلور" },
    { k: ["تخزين", "بيتخزن", "تتخزن", "احفظ", "بحفظ", "خزن", "التلاجه", "التلاجة"], q: "تخزين" },
    { k: ["مكسرات", "بالمكسرات"], q: "مكسرات" },
    { k: ["ملكات", "رويال"], q: "ملكات" },
    { k: ["لقاح", "بولن"], q: "لقاح" },
    { k: ["شمع"], q: "شمع" },
    { k: ["فرق", "الفرق", "مقارنه", "مقارنة", "احسن", "افضل"], q: "فرق" },
    { k: ["استبدال", "ارجاع", "ترجيع", "مرتجع"], q: "استبدال" }
  ];

  function matchQA(text) {
    var qa = S.qa || [];
    if (!qa.length) return null;
    var t = String(text || "").replace(/[إأآ]/g, "ا");
    for (var i = 0; i < TOPICS.length; i++) {
      var tp = TOPICS[i];
      var hit = tp.k.some(function (k) { return t.indexOf(k) >= 0; });
      if (!hit) continue;
      var found = qa.filter(function (item) { return item.q.replace(/[إأآ]/g, "ا").indexOf(tp.q) >= 0; })[0];
      return found || null;
    }
    var priceAsk = /(بكام|سعر|أسعار|اسعار)/.test(t) && !/(توصيل|شحن|مصاريف|رسوم)/.test(t);
    var best = (window.RKOrder && window.RKOrder.bestFaq) ? window.RKOrder.bestFaq(qa, t, allProducts()) : null;
    if (priceAsk && best && /(توصيل|شحن)/.test(best.q)) return null;
    return best;
  }

  function answerFromBank(item) {
    var text = item.a;
    if (item.mode === "verbatim" && window.RKOrder && window.RKOrder.verbatimAnswer) {
      var pid = item.priceBinding || (item.livePriceLine && item.livePriceLine.product_id);
      var prod = pid ? byId(pid) : null;
      var live = prod ? priceOf(prod) : null;
      var unit = (prod && prod.sizes && prod.sizes[0] && window.RKOrder.unitOf) ? window.RKOrder.unitOf(prod.sizes[0].label) : "";
      text = window.RKOrder.verbatimAnswer(item, live, unit) || item.a;
    }
    var w = push(stripInternal(text), "bot");
    /* المصادر والجُمل الداخلية للمراجعة بس — ممنوع تظهر للعميل. */
    return w;
  }

  /* ---------- بناء الواجهة ---------- */
  var fab, fabWrap, ground, greet, srBadge, panel, log, chips, input, sendBtn;

  function build() {
    if ($("rkFab")) return;
    fabWrap = el("div", "rk-fabwrap"); fabWrap.id = "rkFabWrap";
    fab = el("button", "rk-fab");
    fab.id = "rkFab"; fab.type = "button";
    fab.setAttribute("aria-label", "افتح مساعد رحيق الذكي");
    fab.setAttribute("aria-expanded", "false");
    var b = el("span", "rk-fab__bee");
    // نحلة العلامة نفسها اللي في الهيدر، كبيرة وواضحة
    var bi = document.createElement("img");
    bi.src = "assets/brand/bee-icon.svg"; bi.alt = ""; bi.setAttribute("aria-hidden", "true");
    bi.width = 46; bi.height = 46; bi.decoding = "async";
    b.appendChild(bi);
    fab.appendChild(b);
    var bd = el("span", "rk-fab__badge"); bd.id = "rkBadge"; bd.hidden = true;
    bd.setAttribute("aria-hidden", "true"); // العدّاد بصري؛ الإعلان بيتم من srBadge
    fab.appendChild(bd);
    srBadge = el("span", "rk-sr"); srBadge.id = "rkSr";
    srBadge.setAttribute("role", "status"); srBadge.setAttribute("aria-live", "polite");
    fab.appendChild(srBadge);
    fab.addEventListener("click", function () { S.open ? closePanel() : openPanel(); });
    // أرض الدايرة: ٤ نقط ذهبية بتنبض لحظة ما الدايرة تنزل عليهم
    ground = el("span", "rk-fab__ground"); ground.setAttribute("aria-hidden", "true");
    for (var gi = 0; gi < 4; gi++) ground.appendChild(el("i"));
    fabWrap.appendChild(fab);
    fabWrap.appendChild(ground);
    // فقاعة ترحيب مرة واحدة، مربوطة بالدايرة
    greet = el("div", "rk-greet");
    greet.id = "rkGreet";
    var gt = el("p", "rk-greet__t", GREET_TEXT);
    greet.appendChild(gt);
    var gx = el("button", "rk-greet__x", "×"); gx.type = "button";
    gx.setAttribute("aria-label", "اقفل رسالة الترحيب");
    gx.addEventListener("click", function (e) { e.stopPropagation(); dismissGreet(); });
    greet.appendChild(gx);
    greet.addEventListener("click", function () { dismissGreet(); if (!S.open) openPanel(); });
    fabWrap.appendChild(greet);
    document.body.appendChild(fabWrap);

    panel = el("div", "rk-panel"); panel.id = "rkPanel"; panel.hidden = true;
    panel.setAttribute("role", "dialog"); panel.setAttribute("aria-labelledby", "rkTitle");
    var head = el("div", "rk-head");
    var hb = el("span", "rk-head__bee"); var hi = el("img"); hi.src = "assets/brand/bee-icon.svg"; hi.alt = ""; hi.width = 28; hi.height = 28; hb.appendChild(hi);
    head.appendChild(hb);
    var ht = el("div");
    var t = el("p", "rk-head__t", "مساعد رحيق"); t.id = "rkTitle";
    ht.appendChild(t);
    ht.appendChild(el("p", "rk-head__s", "مساعد ذكي (AI) اتضاف للموقع — إجاباته من معلومات رحيق"));
    head.appendChild(ht);
    var x = el("button", "rk-x", "×"); x.type = "button"; x.setAttribute("aria-label", "اقفل الشات"); x.id = "rkClose";
    x.addEventListener("click", closePanel);
    head.appendChild(x);
    panel.appendChild(head);

    log = el("div", "rk-log"); log.id = "rkLog"; log.setAttribute("aria-live", "polite"); log.setAttribute("aria-relevant", "additions");
    panel.appendChild(log);
    chips = el("div", "rk-chips"); chips.id = "rkChips";
    panel.appendChild(chips);

    var form = el("form", "rk-form"); form.id = "rkForm";
    input = el("input"); input.id = "rkInput"; input.type = "text"; input.autocomplete = "off";
    input.placeholder = "اكتب سؤالك…"; input.setAttribute("aria-label", "رسالتك لمساعد رحيق"); input.maxLength = 400;
    sendBtn = el("button", "rk-send", "↑"); sendBtn.type = "submit"; sendBtn.setAttribute("aria-label", "أرسل");
    form.appendChild(input); form.appendChild(sendBtn);
    form.addEventListener("submit", function (e) { e.preventDefault(); var v = (input.value || "").trim(); if (!v || S.busy) return; input.value = ""; onUser(v); });
    panel.appendChild(form);
    panel.appendChild(el("p", "rk-note", "المساعد مش بيسجّل طلب لوحده — انت اللي بتأكد الطلب في الآخر."));
    document.body.appendChild(panel);

    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && S.open) closePanel(); });
    avoidOverlap();
    if (document.fonts && document.fonts.ready) { try { document.fonts.ready.then(function () { avoidOverlap(); setTimeout(avoidOverlap, 400); }); } catch (e) { } }
    window.addEventListener("scroll", avoidSoon, { passive: true });
    var psEl = document.getElementById("pageScroll");
    if (psEl) psEl.addEventListener("scroll", avoidSoon, { passive: true });
    window.addEventListener("resize", avoidOverlap, { passive: true });
    // فحص دوري: المؤقتات ممكن تتهدّ، وده بيضمن إن الدايرة بتصحّح مكانها لو الصفحة اتحركت
    (function tick() {
      try { avoidOverlap(); } catch (e) { }
      setTimeout(tick, 300);
    })();
    // الترحيب يظهر بعد ما الصفحة تستقر، ومرة واحدة بس للزائر
    if (!greetDone()) setTimeout(function () { if (!greetDone() && !S.open) { S.greetReady = true; avoidOverlap(); } }, 2600);

    // أي صورة بتوصل بتغيّر التخطيط: بنعيد الحساب بعدها
    Array.prototype.forEach.call(document.images, function (img) {
      if (img.complete) return;
      img.addEventListener("load", avoidSoon, { once: true });
      img.addEventListener("error", avoidSoon, { once: true });
    });
  }

  function greetDone() { return prefGet(GREET_KEY) === "1"; }
  function dismissGreet() {
    prefSet(GREET_KEY, "1");
    if (greet) { greet.classList.remove("is-on"); greet.setAttribute("aria-hidden", "true"); }
  }
  function cartHasItems() {
    return document.body.classList.contains("has-cartbar") || (function () { try { return typeof cart !== "undefined" && Array.isArray(cart) && cart.length > 0; } catch (e) { return false; } })();
  }
  function greetWanted() { return !!greet && !greetDone() && !S.open; }

  function prefGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function prefSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { } }

  /* «هل تعلم» كرسائل في نفس المحادثة، كل دقيقة ونص، وبتتجمّع */
  function tipMessage(fact) {
    var w = el("div", "rk-msg rk-msg--bot rk-msg--tip");
    w.appendChild(el("b", "rk-tip__t", "هل تعلم؟"));
    w.appendChild(el("p", "rk-tip__x", stripInternal(fact.text)));
    // زرار الإيقاف بيتحط على أحدث كارت بس (في dropTip) — الكروت القديمة تفضل معلومة عادية
    return w;
  }

  function stopTips() {
    S.tipsOff = true; prefSet(TIPS_KEY, "1");
    clearInterval(S.tipTimer); S.tipTimer = null;
    bot("تمام، وقفت رسائل «هل تعلم» نهائيًا. لو حبيت ترجعها اكتب «رجّع رسائل هل تعلم».");
  }

  function startTipsNow() {
    S.tipsOff = false; prefSet(TIPS_KEY, "");
    startTips();
    dropTip();
  }

  var TIP_KEY = "raheeq:assistant:tipstate:v1";
  function tipShuffle(n) {
    var a = []; for (var i = 0; i < n; i++) a.push(i);
    for (var j = n - 1; j > 0; j--) { var k = Math.floor(Math.random() * (j + 1)); var t = a[j]; a[j] = a[k]; a[k] = t; }
    return a;
  }
  /* كل معلومة تيجي مرة واحدة قبل ما الدورة تبدأ من جديد، مفيش تكرار متتالي، والمكان محفوظ بين الزيارات */
  function nextTipFact() {
    var n = (S.facts || []).length; if (!n) return null;
    var st = null;
    try { st = JSON.parse(prefGet(TIP_KEY) || "null"); } catch (e) { st = null; }
    if (!st || !st.order || st.order.length !== n || typeof st.i !== "number" || st.i < 0) st = { order: tipShuffle(n), i: 0, last: -1 };
    if (st.i >= st.order.length) { st.order = tipShuffle(n); st.i = 0; }
    if (n > 1 && st.order[st.i] === st.last) { var j = (st.i + 1) % n; var t = st.order[st.i]; st.order[st.i] = st.order[j]; st.order[j] = t; }
    var idx = st.order[st.i]; st.i++; st.last = idx;
    try { prefSet(TIP_KEY, JSON.stringify(st)); } catch (e) { }
    return S.facts[idx];
  }

  function dropTip() {
    if (S.tipsOff || !S.facts.length) return;
    var fact = nextTipFact(); if (!fact) return;
    var w = tipMessage(fact);
    if (!log) return;
    // الإيقاف يظهر مرة واحدة تحت أحدث كارت
    var olds = log.querySelectorAll(".rk-tip__off");
    for (var oi = 0; oi < olds.length; oi++) olds[oi].remove();
    var off = el("button", "rk-tip__off", "إيقاف رسائل هل تعلم نهائيًا");
    off.type = "button";
    off.addEventListener("click", function () { stopTips(); });
    w.appendChild(off);
    log.appendChild(w);
    // مانخليش الرسائل تكتر: أقدم 12 رسالة تلميح تتمسح
    var tips = log.querySelectorAll(".rk-msg--tip");
    if (tips.length > 12) tips[0].remove();
    scrollEnd();
    if (!S.open) { S.unread++; renderBadge(); pulseHead(); }
  }

  function startTips() {
    if (S.tipsOff) return;
    if (S.tipTimer) clearInterval(S.tipTimer);
    S.tipTimer = setInterval(dropTip, 90000);
  }

  function renderBadge() {
    var b = $("rkBadge");
    if (!b) return;
    b.textContent = S.unread > 9 ? "9+" : String(S.unread);
    b.hidden = S.unread === 0;
    // إعلان لقارئ الشاشة + اسم واضح للزر
    if (srBadge) {
      srBadge.textContent = S.unread ? ("وصلت " + S.unread + " رسالة جديدة من «هل تعلم» في مساعد رحيق") : "";
    }
    if (fab) {
      fab.setAttribute("aria-label", S.unread
        ? ("افتح مساعد رحيق — عندك " + S.unread + " رسالة جديدة من هل تعلم")
        : "افتح مساعد رحيق الذكي");
    }
  }

  function pulseHead() {
    var f = $("rkFab"); if (!f) return;
    f.classList.remove("is-pulse"); void f.offsetWidth; f.classList.add("is-pulse");
  }

  function loadBank() {
    if (S.qa && S.snapshot) return;
    fetch(API, { headers: { Accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.ok) return;
        if (Array.isArray(j.qa)) S.qa = j.qa;
        if (Array.isArray(j.facts)) S.facts = j.facts;
        if (Array.isArray(j.catalogue)) S.kb = j.catalogue;
        if (j.prices_snapshot) S.snapshot = j.prices_snapshot;
      })
      .catch(function () { });
  }

  function avoidOverlap() {
    if (!fab || !fabWrap) return;
    var bar = $("cartBar");
    var barUp = document.body.classList.contains("has-cartbar") && bar && bar.getBoundingClientRect().height > 20;
    if (barUp) {
      // الدايرة بتفضل في مكانها (يمين) وبحجمها الطبيعي، وبتترفع فوق الشريط — الشريط مش بيزحها ولا بيصغّرها
      var br = bar.getBoundingClientRect();
      fabWrap.classList.remove("is-docked");
      fabWrap.style.insetInlineStart = window.innerWidth <= 560 ? "12px" : "16px";
      fabWrap.style.bottom = Math.round(window.innerHeight - br.top + 12) + "px";
      fabWrap.classList.remove("is-tucked");
      // الفقاعة في مكانها الطبيعي جنب الدايرة، وفوق الشريط
      if (greet) {
        greet.style.position = ""; greet.style.bottom = ""; greet.style.right = ""; greet.style.left = "";
        var on = greetWanted() && S.greetReady;
        greet.classList.toggle("is-on", on);
        greet.setAttribute("aria-hidden", on ? "false" : "true");
      }
      return;
    }
    fabWrap.classList.remove("is-docked");
    // رجوع الفقاعة لمكانها الطبيعي جنب الدايرة
    if (greet) { greet.style.position = ""; greet.style.bottom = ""; greet.style.right = ""; greet.style.left = ""; }
    var base = Math.max(4, 16 - 11);      // مكان الدايرة الأصلي فوق النقط
    fabWrap.style.insetInlineStart = window.innerWidth <= 560 ? "12px" : "16px";

    var wpx = fabWrap.offsetWidth || 56, hpx = fabWrap.offsetHeight || 67;
    var rightOff = window.innerWidth <= 560 ? 12 : 16;
    var PAD = 11;                         // هامش حوالين الدايرة: ظلها والنطة
    function boxAt(bottom) {
      return {
        left: window.innerWidth - rightOff - wpx - PAD, right: window.innerWidth - rightOff + PAD,
        top: window.innerHeight - bottom - hpx - PAD, bottom: window.innerHeight - bottom + PAD
      };
    }
    function hits(box) {
      // شريط الطلب نفسه محمي: الفقاعة والدايرة ما يعدّوش عليه
      var barEl = $("cartBar");
      if (barEl && document.body.classList.contains("has-cartbar")) {
        var rb0 = barEl.getBoundingClientRect();
        if (rb0.height > 20 && !(rb0.left >= box.right || rb0.right <= box.left || rb0.top >= box.bottom || rb0.bottom <= box.top)) return true;
      }
      var list = document.querySelectorAll("a, button, input, select, textarea, [role=button], .card__price, .card__unit, .card__prow, .card__name, .cart__name, .cart__tag, .btn, .footer__pill");
      for (var i = 0; i < list.length; i++) {
        var el2 = list[i];
        if (fabWrap.contains(el2)) continue;
        var r = el2.getBoundingClientRect();
        if (!r.width || !r.height || r.bottom < 0 || r.top > window.innerHeight) continue;
        if (r.left >= box.right || r.right <= box.left) continue;
        if (r.top >= box.bottom || r.bottom <= box.top) continue;
        return true;
      }
      return false;
    }
    // حسم: بنعيد الحساب من الأول كل مرة — أقل مكان فاضي، وإلا تركن برّه خالص
    var cur = base, limit = base + 260, placed = false;
    for (; cur <= limit; cur += 4) {
      if (!hits(boxAt(cur))) { placed = true; break; }
    }
    if (!placed) { cur = base; fabWrap.classList.add("is-tucked"); }
    else fabWrap.classList.remove("is-tucked");
    fabWrap.style.bottom = Math.round(cur) + "px";

    // فقاعة الترحيب: نفس قاعدة الحماية — لو مش فاضي، تستنى أو تختفي
    if (greet) {
      var showGreet = false;
      if (greetWanted() && S.greetReady && !fabWrap.classList.contains("is-tucked")) {
        var gw = Math.min(236, Math.round(window.innerWidth * 0.6)), gh = 64;
        var gb = { right: boxAt(cur).left - 12, left: boxAt(cur).left - 12 - gw,
                   bottom: boxAt(cur).bottom - 12, top: boxAt(cur).bottom - 12 - gh };
        showGreet = !hits(gb);
      }
      greet.classList.toggle("is-on", showGreet);
      greet.setAttribute("aria-hidden", showGreet ? "false" : "true");
    }
  }

  // بنعيد الحساب بعد ما السكرول يهدى، عشان الدايرة ما ترقصش وهي بتتحرك
  var avoidTimer = null;
  function avoidSoon() {
    if (avoidTimer) clearTimeout(avoidTimer);
    avoidTimer = setTimeout(function () { avoidOverlap(); setTimeout(avoidOverlap, 260); }, 170);
  }

  function prefGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function prefSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { } }

  /* «هل تعلم» كرسائل في نفس المحادثة، كل دقيقة ونص، وبتتجمّع */
  function tipMessage(fact) {
    var w = el("div", "rk-msg rk-msg--bot rk-msg--tip");
    w.appendChild(el("b", "rk-tip__t", "هل تعلم؟"));
    w.appendChild(el("p", "rk-tip__x", fact.text));
    // زرار الإيقاف بيتحط على أحدث كارت بس (في dropTip) — الكروت القديمة تفضل معلومة عادية
    return w;
  }

  function stopTips() {
    S.tipsOff = true; prefSet(TIPS_KEY, "1");
    clearInterval(S.tipTimer); S.tipTimer = null;
    bot("تمام، وقفت رسائل «هل تعلم» نهائيًا. لو حبيت ترجعها اكتب «رجّع رسائل هل تعلم».");
  }

  function startTipsNow() {
    S.tipsOff = false; prefSet(TIPS_KEY, "");
    startTips();
    dropTip();
  }

  function dropTip() {
    if (S.tipsOff || !S.facts.length) return;
    var fact = nextTipFact(); if (!fact) return;
    var w = tipMessage(fact);
    if (!log) return;
    // الإيقاف يظهر مرة واحدة تحت أحدث كارت
    var olds = log.querySelectorAll(".rk-tip__off");
    for (var oi = 0; oi < olds.length; oi++) olds[oi].remove();
    var off = el("button", "rk-tip__off", "إيقاف رسائل هل تعلم نهائيًا");
    off.type = "button";
    off.addEventListener("click", function () { stopTips(); });
    w.appendChild(off);
    log.appendChild(w);
    // مانخليش الرسائل تكتر: أقدم 12 رسالة تلميح تتمسح
    var tips = log.querySelectorAll(".rk-msg--tip");
    if (tips.length > 12) tips[0].remove();
    scrollEnd();
    if (!S.open) { S.unread++; renderBadge(); pulseHead(); }
  }

  function startTips() {
    if (S.tipsOff) return;
    if (S.tipTimer) clearInterval(S.tipTimer);
    S.tipTimer = setInterval(dropTip, 90000);
  }

  function renderBadge() {
    var b = $("rkBadge");
    if (!b) return;
    b.textContent = S.unread > 9 ? "9+" : String(S.unread);
    b.hidden = S.unread === 0;
    // إعلان لقارئ الشاشة + اسم واضح للزر
    if (srBadge) {
      srBadge.textContent = S.unread ? ("وصلت " + S.unread + " رسالة جديدة من «هل تعلم» في مساعد رحيق") : "";
    }
    if (fab) {
      fab.setAttribute("aria-label", S.unread
        ? ("افتح مساعد رحيق — عندك " + S.unread + " رسالة جديدة من هل تعلم")
        : "افتح مساعد رحيق الذكي");
    }
  }

  function pulseHead() {
    var f = $("rkFab"); if (!f) return;
    f.classList.remove("is-pulse"); void f.offsetWidth; f.classList.add("is-pulse");
  }

  function loadBank() {
    if (S.qa && S.snapshot) return;
    fetch(API, { headers: { Accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.ok) return;
        if (Array.isArray(j.qa)) S.qa = j.qa;
        if (Array.isArray(j.facts)) S.facts = j.facts;
        if (Array.isArray(j.catalogue)) S.kb = j.catalogue;
        if (j.prices_snapshot) S.snapshot = j.prices_snapshot;
      })
      .catch(function () { });
  }


  function openPanel() {
    if (!panel) build();
    panel.hidden = false; panel.classList.add("is-in");
    S.open = true; S.unread = 0; renderBadge(); S.seen = true; prefSet(SEEN_KEY, "1");
    var lb = fab.querySelector(".rk-fab__txt"); if (lb) lb.hidden = true;
    fab.classList.add("is-round");
    fab.setAttribute("aria-expanded", "true");
    scrollEnd();
    loadBank();
    if (!S.msgs.length) {
      var g = bot(GREET_TEXT);
      // الترحيب يفضل أول المحادثة حتى لو وصلت رسائل «هل تعلم» قبل ما يفتحها
      if (g && log.firstChild && log.firstChild !== g) log.insertBefore(g, log.firstChild);
      setChips(["الأكثر مبيعًا", "الأسعار", "الفرق بين الأنواع", "التوصيل", "عايز أطلب"]);
    }
    try { window.ReheeqBee && window.ReheeqBee.pause(); } catch (e) { }
    setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) { } }, 60);
  }
  function closePanel() {
    if (!panel) return;
    panel.hidden = true; panel.classList.remove("is-in");
    S.open = false; if (fab) fab.setAttribute("aria-expanded", "false");
    try { window.ReheeqBee && window.ReheeqBee.resume(); } catch (e) { }
  }

  function setChips(list) {
    chips.textContent = "";
    (list || []).forEach(function (txt) {
      var c = el("button", "rk-chip", txt); c.type = "button";
      c.addEventListener("click", function () { onUser(txt); });
      chips.appendChild(c);
    });
  }

  function push(node, who) {
    var w = el("div", "rk-msg rk-msg--" + who);
    if (typeof node === "string") w.textContent = node; else w.appendChild(node);
    log.appendChild(w);
    scrollEnd();
    return w;
  }
  /* جُمل «مش عارفين» الداخلية (نقص بيانات عندنا) ممنوع تظهر للعميل. */
  var HEDGE_STRONG = /(مش\s*مؤكد|غير\s*مؤكد|مش\s*منشور|غير\s*منشور|مش\s*معروف|غير\s*معروف|مش\s*موضح|غير\s*موضح|مش\s*مذكور|غير\s*مذكور|مش\s*موصوف|غير\s*موصوف|ما\s*نقدرش\s*نوصف|مش\s*عندنا\s*بيانات|معلومة\s*غير\s*متاحة)/;
  var HEDGE_WEAK = /(محتاج(ة|ين)?\s*تأكيد|مش\s*متأكد|غير\s*متأكد)/;
  var DATA_WORD = /(معلومة|معلومات|بيانات|تفاصيل|مدة|بلد|منشأ|نوع|أنواع|نسب|سعر|ميعاد|مكونات|تحليل|حفظ|عبوة|العبوة)/;
  function isHedge(sentence) {
    if (HEDGE_STRONG.test(sentence)) return true;
    // «محتاجة تأكيد» و«مش متأكد» بيتشالوا بس لو الكلام عن بياناتنا، مش عن كلام العميل
    return HEDGE_WEAK.test(sentence) && DATA_WORD.test(sentence);
  }
  function stripHedges(text) {
    return String(text == null ? "" : text).split("\n").map(function (line) {
      return line.split(/(?<=[.!؟])\s+/).filter(function (s) {
        return s.trim() && !isHedge(s);
      }).join(" ").trim();
    }).filter(Boolean).join("\n").trim();
  }
  /* أي سطر مصدر أو كلام داخلي (نسخة المعاينة / staging) بيتشال قبل ما يظهر للعميل. */
  function stripInternal(text) {
    text = String(text == null ? "" : text).replace(/مش\s*متأكد\s*(إني|اني|أني|قصدك|من|ايه|إيه|لو)/g, "مش فاهم $1");
    var kept = String(text).split("\n").filter(function (line) {
      var l = line.trim();
      if (!l) return false;
      if (/^المصدر\s*:/.test(l)) return false;
      if (/(نسخة\s*المعاينة|المعاينة|staging|preview\.|workers\.dev)/i.test(l)) return false;
      if (/^رحيق الدار\s*:/.test(l)) return false;
      return true;
    }).join("\n");
    return stripHedges(kept);
  }
  /* آخر رسالة تبقى ظاهرة كاملة فوق الشرائح وصندوق الكتابة */
  function scrollEnd() {
    var go = function () { try { if (log) log.scrollTop = log.scrollHeight; } catch (e) { } };
    go();
    if (window.requestAnimationFrame) requestAnimationFrame(function () { go(); requestAnimationFrame(go); });
    setTimeout(go, 120);
  }
  /* شبكة أمان أخيرة: أي رقم للمتجر بيظهر في أي نص (من أي مصدر) بيتشال قبل العرض */
  function noStoreNumber(t) {
    return String(t == null ? "" : t)
      .replace(/[+]?\s*20?\s*1?2?\s*2\s*0?\s*7\s*8\s*0\s*1\s*1\s*2/g, "زر واتساب اللي في الموقع")
      .replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d) >= 0 ? String("٠١٢٣٤٥٦٧٨٩".indexOf(d)) : d; })
      .replace(/01220780112|201220780112/g, "زر واتساب اللي في الموقع");
  }
  function bot(text) {
    var w = push(noStoreNumber(stripInternal(typeof text === "string" ? text : text)), "bot");
    S.msgs.push({ role: "assistant", content: typeof text === "string" ? text : "" });
    return w;
  }
  function typing(on) {
    var ex = $("rkTyping");
    if (on && !ex) {
      var d = el("div", "rk-typing"); d.id = "rkTyping";
      d.appendChild(el("i")); d.appendChild(el("i")); d.appendChild(el("i"));
      d.appendChild(el("span", "rk-typing__t", "بكتب…"));
      log.appendChild(d); scrollEnd();
    }
    else if (!on && ex) ex.remove();
  }

  /* ---------- استقبال رسالة الزائر ---------- */
  function waitForReply(cb) {
    var t0 = Date.now();
    (function w() {
      if (!S.busy || Date.now() - t0 > 9000) return cb();
      setTimeout(w, 120);
    })();
  }

  function resumeStep() {
    var p = stepPrompt();
    if (p) bot(p);
  }

  function stepPrompt() {
    if (S.step === "name") return "وكمّل معايا: اسمك إيه؟";
    if (S.step === "phone") return "وكمّل معايا: رقم الموبايل؟";
    if (S.step === "address") return "وكمّل معايا: العنوان أو المحافظة؟";
    return null;
  }

  function onUser(text) {
    push(text, "me");
    // بيانات المتجر الحسّاسة: رد ثابت قبل أي حاجة، ومش بيوصل للموديل أصلاً
    if (window.RKOrder && window.RKOrder.isSensitiveAsk && window.RKOrder.isSensitiveAsk(text)) {
      bot(window.RKOrder.SENSITIVE_REPLY);
      setChips(["الأسعار", "عايز أطلب", "التوصيل"]);
      return;
    }
    // موجّه النوايا: بنفهم السؤال بأي صيغة ونجاوب من الكتالوج فورًا
    if (S.step === "idle" && window.RKOrder && window.RKOrder.detectIntent) {
      var qk = String(text || "");
      var it = window.RKOrder.detectIntent(qk);
      var ans = null;
      if (it.intent === "budget") ans = window.RKOrder.budgetAnswer(qk, allProducts());
      else if (it.intent === "gift") ans = window.RKOrder.giftAnswer(qk, allProducts());
      else if (it.intent === "best") ans = window.RKOrder.bestTypeAnswer(qk, allProducts());
      else if (it.intent === "qty") ans = window.RKOrder.qtyAnswer(qk, allProducts());
      else if (it.intent === "deliveryTime") ans = window.RKOrder.deliveryTimingAnswer(qk);
      else if (it.intent === "deliveryArea") ans = window.RKOrder.deliveryTimingAnswer(qk);
      else if (it.intent === "followup" && window.RKOrder.shopAnswer) { var sf = window.RKOrder.shopAnswer(qk, allProducts()); ans = sf && sf.text; }
      if (it.intent === "price" && it.product) {
        var pp0 = allProducts().filter(function (x) { return x.id === it.product; })[0];
        if (pp0) {
          try { productCard(pp0); return; }
          catch (e) {
            var unit0 = (pp0.sizes && pp0.sizes[0]) ? pp0.sizes[0] : null;
            var pr0 = unit0 ? unit0.price : null;
            bot(pp0.name + (unit0 ? " " + unit0.label : "") + ": " + (pr0 != null ? pr0 + " ج.م" + " / " + unit0.label : "السعر عند الطلب، وهنأكده معاك") + ". تحب أضيفه للسلة وأجهّزلك الطلب؟");
            return;
          }
        }
      }
      if (ans) { bot(ans); setChips(["عايز أطلب", "الأسعار", "التوصيل"]); return; }
    }
    // سياسة المتجر والهوية والحدود: رد محلي ثابت، من غير اختراع سياسة ولا كشف تعليمات
    var shop = (window.RKOrder && window.RKOrder.shopAnswer) ? window.RKOrder.shopAnswer(text, allProducts()) : null;
    if (shop) { bot(shop.text); setChips(["الأسعار", "عايز أطلب", "التوصيل"]); return; }
    // «هل تعلم»: تشغيل/إيقاف بالكلام — قبل أي حاجة تانية، ومش بيتلخبط مع «إلغاء» الطلب
    var ti = window.RKOrder && window.RKOrder.tipsIntent ? window.RKOrder.tipsIntent(text) : null;
    if (ti === "off") { stopTips(); resumeStep(); return; }
    if (ti === "on") { startTipsNow(); resumeStep(); return; }
    S.lastUser = text;
    if (window.RKOrder && window.RKOrder.isCancelText && window.RKOrder.isCancelText(text)) return cancelFlow();
    if (isCancel(text)) return cancelFlow();
    // رسالة من غير حروف خالص (إيموجي/رموز/حرف واحد): رد ودود بقايمة، مش موديل
    if (S.step === "idle" && (!/[\u0621-\u064AA-Za-z]/.test(String(text || "")) || String(text || "").trim().length <= 1)) {
      bot("أهلاً بيك 👋 أنا رحيق، مساعد المتجر. تحب تعرف أسعار العسل، الفرق بين الأنواع، ولا نجهّزلك طلب؟");
      setChips(["الأسعار", "الفرق بين الأنواع", "عايز أطلب"]);
      return;
    }
    // تحية/مجاملة: رد محلي فوري، مش محتاج موديل ولا سعر
    var greet = (window.RKOrder && window.RKOrder.greetingReply) ? window.RKOrder.greetingReply(text) : null;
    if (greet && S.step === "idle") { bot(greet); setChips(["الأسعار", "الفرق بين الأنواع", "عايز أطلب"]); return; }
    // داخل تايه ومش عارف يختار: بنعرّفه بينا وبنرشحله وبنوجّهه للطلب
    var unsure = (window.RKOrder && window.RKOrder.unsureOpener) ? window.RKOrder.unsureOpener(text, allProducts()) : null;
    if (unsure && S.step === "idle") { bot(unsure); setChips(["عايز أطلب", "الأسعار", "الفرق بين الأنواع"]); return; }
    var safe = safetyAnswer(text);
    if (safe) { S.babyTopic = true; bot(safe); setChips(["الأسعار", "عايز أطلب"]); return; }
    if (S.babyTopic && /(طفل|طفله|طفلة|رضيع|رضيعه|رضيعة|بيبي|بيبه|مولود|عمره|عمرها|شهور|شهر|سنه|سنة|سنين|عيل)/.test(String(text || ""))) {
      bot(INFANT_WARNING);
      return;
    }
    if (/(سعر|بكام|توصيل|شحن|طلب|الفرق|مبيع|ملكات|لقاح|شمع|مكسرات)/.test(String(text || ""))) S.babyTopic = false;
    // إلغاء بالكلام العادي («لأ خلاص مش عايز»، «بلاش»، «سيبك») وهو فاتح مراجعة
    if ((S.ord || S.step !== "idle") && window.RKOrder && window.RKOrder.isCancelText && window.RKOrder.isCancelText(text)) return cancelFlow();
    // خصوصية: بيانات الطلب (اسم/موبايل/عنوان) ما بتتبعتش للموديل الخارجي خالص.
    // جملة طلب وهو فاتح مراجعة: بنقراها ونكمّل بيها المراجعة، مش بنرفضها.
    if (S.ord && S.step !== "idle" && window.RKOrder && window.RKOrder.isOrderRequest(text)) return mergeIntoOrder(text);
    // أي جملة/سؤال/طلب في خطوات الاسم والموبايل والعنوان: بتترد عليها كرسالة، والخطوة زي ما هي
    if (S.step === "name" || S.step === "phone" || S.step === "address") {
      // جملة فيها بيانات (اسم/موبايل/عنوان) بتتملى كلها مرة واحدة، مش بتتبعت للموديل
      if (window.RKOrder && window.RKOrder.parseContact) {
        var cc0 = window.RKOrder.parseContact(text);
        if (cc0 && cc0.any) { applyContact(text); return advanceAfterContact(); }
      }
      var msgLike = !!(window.RKOrder && (window.RKOrder.isQuestion(text) || window.RKOrder.isOrderRequest(text)));
      if (S.step === "name" && looksLikeSentence(text)) msgLike = true;
      if (msgLike) {
        S.msgs.push({ role: "user", content: text });
        ask(text);
        // بعد ما نرد على الرسالة، بنفكّره إننا لسه في نفس الخطوة
        waitForReply(function () { var p = stepPrompt(); if (p) bot(p); });
        return;
      }
    }
    if (S.step === "name") return takeName(text);
    if (S.step === "phone") return takePhone(text);
    if (S.step === "address") return takeAddress(text);
    S.msgs.push({ role: "user", content: text });
    ask(text);
  }

  function ask(text) {
    if (window.RKOrder && window.RKOrder.isOrderRequest(text)) {
      // بيانات التواصل لو جت في نفس الجملة بتتسجل، ومش بنسأل عليها تاني
      var c0 = window.RKOrder.parseContact ? window.RKOrder.parseContact(text) : { any: false };
      if (c0 && c0.any) S.pending = Object.assign(S.pending || {}, { name: c0.name || undefined, phone: c0.phone || undefined, address: c0.address || undefined });
      var pz0 = parsedItems(text);
      if (pz0.unclear) return bot("عايز أتأكد من الكمية الأول: كام كيلو من كل نوع؟ اكتبلي الرقم وأنا أضيفه.");
      if (pz0.items.length) return startOrder(pz0.items);
      if (S.pending && (S.pending.name || S.pending.phone || S.pending.address)) {
        bot("سجّلت بياناتك. ناقص بس تقولي عايز إيه:");
      }
      return askWhichProducts();
    }
    if (localAnswer(text)) return;
    S.busy = true; sendBtn.disabled = true; typing(true); if (fab) fab.classList.add("is-typing");
    var myReq = (S.reqId = (S.reqId || 0) + 1);
    // سؤال مستقل: بيتبعت لوحده عشان الموديل ما يخلطوش بسؤال قديم. المتابعة القصيرة بس هي اللي بتاخد السياق
    var tq = String(text || "").trim();
    var pureFollow = tq.length <= 32 && /^(فوايده|فوائده|فايدته|بكام|سعره|منه|عنه|طعمه|شكله|ينفع|ايه رايك|إيه رأيك|وكمان|وامتى|وفين|طب|و)/.test(tq);
    var payload = { messages: pureFollow ? S.msgs.slice(-MAX) : [{ role: "user", content: tq }] };
    var ctl = new AbortController();
    var slow = setTimeout(function () { try { ctl.abort(); } catch (e) { } }, 14000);
    fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: ctl.signal })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: "bad" }; }).then(function (j) { return { status: r.status, j: j }; }); })
      .then(function (out) {
        clearTimeout(slow); typing(false); S.busy = false; sendBtn.disabled = false; if (fab) fab.classList.remove("is-typing");
        if (myReq !== S.reqId) return;
        if (out.status === 200 && out.j && out.j.ok) return handleAssistant(out.j);
        if (out.status === 429) return bot("بعتّ رسايل كتير في وقت قصير. استنى شوية وجرّب تاني.");
        // أي فشل (بما فيه أول رسالة في الجلسة): بنجاوب محليًا بدل رسالة عطل
        return localFallback(text);
      })
      .catch(function (err) {
        clearTimeout(slow); typing(false); S.busy = false; sendBtn.disabled = false; if (fab) fab.classList.remove("is-typing");
        if (myReq !== S.reqId) return;
        try { console.error("[rk-chat] failed", err && (err.stack || err.message || err)); } catch (e) { }
        // بطء أو فشل الموديل: منخلّيش الزائر يستنى — بنجاوب من الماتشر فورًا
        return localFallback(text);
      });
  }

  function showWaChip() {
    setChips(["جرّب تاني", "كلّمنا على واتساب"]);
    chips.firstChild && chips.firstChild.addEventListener("click", function () { ask("ممكن تساعدني؟"); });
    chips.lastChild && chips.lastChild.addEventListener("click", function () { window.open(wa(), "_blank", "noopener"); });
  }

  function handleAssistant(j) {
    var reply = String(j.reply || "");
    // المنتج اللي الموديل رد عليه بيبقى موضوع المتابعة
    var jp = (j.products || []).filter(function (id) { return byId(id); });
    if (jp.length === 1) S.lastProductId = jp[0];
    else if (!S.lastProductId) {
      var hits = namedProducts(reply);
      if (hits.length === 1) S.lastProductId = hits[0].id;
    }
    // التعريف بالنفس مرة واحدة بس: أي رد بعد الأول بيتشال منه سطر التعريف
    var hadReply = (S.msgs || []).some(function (m) { return m && m.role === "assistant"; });
    if (hadReply) {
      var stripped = reply.replace(/^\s*(أهلاً بيك[!،.]?\s*)?أنا\s+(نحلة رحيق الدار|رحيق)[^.!؟\n]{0,90}[.!]\s*/, "").trim();
      if (stripped.length >= 12) reply = stripped;
    }
    if (/مش متأكد إني فهمت|مش قادر أساعدك في ده/.test(reply) && window.RKOrder && window.RKOrder.fallbackReply) {
      reply = window.RKOrder.fallbackReply({ lastProductId: S.lastProductId }, allProducts());
    }
    bot(reply);
    var items = (j.items || []).filter(function (it) { return byId(it.id); });
    if (j.intent === "order") {
      var lu = String(S.lastUser || "");
      var orderOk = window.RKOrder && window.RKOrder.isOrderRequest ? window.RKOrder.isOrderRequest(lu) : false;
      var locked = S.cancelLock && (Date.now() - S.cancelLock < 15000);
      if (!orderOk || locked) { setChips(["الأسعار", "الفرق بين الأنواع", "عايز أطلب"]); return; }
      if (items.length) return startOrder(items);
      return askWhichProducts();
    }
    if (j.intent === "price" || j.intent === "products" || j.intent === "bestseller") setChips(["عايز أطلب", "الفرق بين الأنواع", "التوصيل"]);
    else if (j.intent === "delivery" || j.intent === "payment") setChips(["عايز أطلب", "الأسعار", "الاستبدال والاسترجاع"]);
    else setChips(["الأسعار", "الفرق بين الأنواع", "عايز أطلب"]);
    if (j.intent === "other") showWaChip();
  }

  /* ---------- مسار الطلب ---------- */
  function askWhichProducts() {
    var ps = allProducts();   // الكتالوج كله، من غير أي استبعاد
    var wrap = el("div", "rk-card");
    wrap.appendChild(el("b", null, "تحب تطلب إيه؟ اختار من دول:"));
    var box = el("div", "rk-card__acts");
    ps.forEach(function (p) {
      var un = (window.RKOrder && window.RKOrder.unitOf && p.sizes && p.sizes[0]) ? window.RKOrder.unitOf(p.sizes[0].label) : "";
      var b = el("button", "rk-btn rk-btn--line", p.name + (priceOf(p) != null ? " — " + money(priceOf(p)) + (un ? " / " + un : "") : ""));
      b.type = "button";
      b.addEventListener("click", function () { startOrder([{ id: p.id, qty: 1 }]); });
      box.appendChild(b);
    });
    wrap.appendChild(box);
    push(wrap, "bot");
    S.step = "items";
  }

  /* جملة طلب وهو فيه مراجعة مفتوحة: بناخد منها اللي ناقص ونكمّل، مش بنرفضها */
  function mergeIntoOrder(text) {
    applyContact(text);
    var pz = parsedItems(text);
    if (pz.items && pz.items.length) addItemsToOpenOrder(pz.items);
    renderSummary();
    advanceAfterContact();
  }

  function addItemsToOpenOrder(items) {
    items.forEach(function (it) {
      var p = byId(it.id); if (!p) return;
      var qty = Math.max(1, Math.min(20, it.qty || 1));
      var size = p.sizes && p.sizes.length ? p.sizes[0].label : null;
      var inquiry = priceOf(p) == null;
      try { if (typeof window.addToCart === "function") window.addToCart(p.id, qty, size, inquiry, false); } catch (e) { return; }
      S.ord.items.push({ id: p.id, name: p.name, qty: qty, size: size, price: priceOf(p), inquiry: inquiry });
    });
  }

  /* اللي كان في السلة قبل الطلب ده: بيتقال لوحده، وبعده اللي اتضاف دلوقتي */
  function priorCartNote(before, added) {
    var card = el("div", "rk-card");
    card.appendChild(el("b", null, "كان في سلتك قبل كده"));
    var ul = el("ul");
    before.forEach(function (b) {
      var p = byId(b.id); if (!p) return;
      ul.appendChild(el("li", null, p.name + " × " + b.qty + " — كان في السلة من قبل"));
    });
    card.appendChild(ul);
    card.appendChild(el("p", "rk-card__note", "اللي تحت هو السلة كلها بعد الإضافة، مش طلبك الجديد لوحده."));
    push(card, "bot");
  }

  function startOrder(items) {
    if (S.ord && S.step !== "idle") { addItemsToOpenOrder(items || []); renderSummary(); bot("ضفت الجديد على المراجعة المفتوحة فوق."); return; }
    var before = liveCart().map(function (it) { return { id: it.id, qty: it.qty }; });
    var added = [];
    items.forEach(function (it) {
      var p = byId(it.id); if (!p) return;
      var qty = Math.max(1, Math.min(20, it.qty || 1));
      var size = p.sizes && p.sizes.length ? p.sizes[0].label : null;
      var inquiry = priceOf(p) == null;
      try {
        if (typeof window.addToCart === "function") window.addToCart(p.id, qty, size, inquiry, false);
        else return;
      } catch (e) { return; }
      added.push({ id: p.id, name: p.name, qty: qty, size: size, price: priceOf(p), inquiry: inquiry });
    });
    if (!added.length) { bot("مش عارف أضيف المنتج للسلة. جرّب تختار من الكروت فوق."); return; }
    // لو السلة كان فيها حاجة من زيارة قديمة، بنقولها قبل الملخص عشان محدش يتفاجئ بإجمالي
    if (before.length) priorCartNote(before, added);
    var pend = S.pending || {};
    S.ord = { items: added, name: pend.name || "", phone: pend.phone || "", address: pend.address || "" };
    S.pending = null;
    S.cancelLock = 0;
    renderSummary();
    if (S.ord.name && S.ord.phone && S.ord.address) { S.step = "confirm"; return renderConfirm("بياناتك جاهزة من رسالتك."); }
    if (S.ord.name && S.ord.phone) { S.step = "address"; return bot("ناقص العنوان أو المحافظة بس."); }
    if (S.ord.name) { S.step = "phone"; return bot("تمام يا " + S.ord.name.split(" ")[0] + ". رقم الموبايل بتاعك؟"); }
    S.step = "name";
    bot("محتاج منك الاسم بس، وأنا كمّل معاك. (تقدر تعدّل الكميات من سلة الطلب في الصفحة.)");
    setChips([]);
  }

  function liveCart() {
    try { if (typeof cart !== "undefined" && Array.isArray(cart)) return cart; } catch (e) { }
    return (S.ord && S.ord.items) ? S.ord.items.map(function (it) { return { id: it.id, qty: it.qty, size: it.size, inquiry: it.inquiry }; }) : [];
  }

  /* البودي المبني من السلة الحقيقية = نفسه اللي هيتبعت */
  function cartPayload() {
    var RK = window.RKOrder;
    var c = liveCart();
    if (!RK) return { lines: [], items: [], total: 0, needsPricing: false, name: (S.ord && S.ord.name) || "", phone: (S.ord && S.ord.phone) || "", address: (S.ord && S.ord.address) || "" };
    return RK.buildPayload(allProducts(), c, S.ord || {});
  }

  function summaryCard(title, payload) {
    payload = payload || cartPayload();
    var card = el("div", "rk-card");
    card.appendChild(el("b", null, title));
    if (!payload.lines.length) { card.appendChild(el("p", null, "السلة فاضية دلوقتي.")); return card; }
    var ul = el("ul");
    payload.lines.forEach(function (l) {
      var t = l.name + (l.size ? " — " + l.size : "") + " × " + l.qty;
      t += l.unit != null ? " — " + money(l.unit) + " للوحدة = " + money(l.line) : " — السعر عند الطلب";
      ul.appendChild(el("li", null, t));
    });
    card.appendChild(ul);
    card.appendChild(el("p", "rk-card__total", "الإجمالي: " + money(payload.total) + (payload.needsPricing ? " + منتجات سعرها عند الطلب" : "")));
    card.appendChild(el("p", "rk-card__note", "الأسعار من غير التوصيل. مصاريف التوصيل وطريقة الدفع بيتأكدوا معاك على واتساب قبل الشحن."));
    return card;
  }

  function renderSummary() { push(summaryCard("ملخص طلبك"), "bot"); }

  function looksLikeSentence(text) {
    var s = String(text || "").replace(/\s+/g, " ").trim();
    if (/(اطلب|هطلب|اشتري|هشتري|عايز|عاوز|عايزه|عايزة|محتاج|ضيف|اضف|زود|كيلو|عسل|جرام|بكام|سعر|توصيل|اعرف|أسأل|اسأل|سؤال|ممكن|ينفع|فين|امتى|ازاي|ليه|كام|هل|ايه|الأسعار|الاسعار)/.test(s)) return true;
    if (s.split(" ").length > 4) return true;
    if (allProducts().some(function (p) { var sh = p.name.replace("عسل ", ""); return s.indexOf(sh) >= 0; })) return true;
    return false;
  }

  /* أي جملة فيها بيانات: بناخد الاسم والموبايل والعنوان مع بعض، ونكمّل على طول */
  function applyContact(text) {
    if (!S.ord || !window.RKOrder || !window.RKOrder.parseContact) return false;
    var c = window.RKOrder.parseContact(text);
    if (!c || !c.any) return false;
    if (c.name && !S.ord.name) S.ord.name = c.name;
    if (c.phone && !S.ord.phone) S.ord.phone = c.phone;
    if (c.address && !S.ord.address) S.ord.address = c.address;
    return true;
  }
  function advanceAfterContact() {
    fillForm();                       // الفورم في الصفحة بيتملى في نفس اللحظة
    if (S.ord.name && S.ord.phone && S.ord.address) { S.step = "confirm"; return renderConfirm("بياناتك جاهزة من رسالتك."); }
    if (S.ord.name && S.ord.phone) { S.step = "address"; return bot("ناقص العنوان أو المحافظة بس."); }
    if (S.ord.name) { S.step = "phone"; return bot("تمام يا " + S.ord.name.split(" ")[0] + ". رقم الموبايل بتاعك؟"); }
    S.step = "name";
    bot("محتاج منك الاسم بس، وأنا كمّل معاك.");
  }

  function takeName(text) {
    if (applyContact(text)) return advanceAfterContact();
    var n = String(text || "").replace(/\s+/g, " ").trim();
    if (window.RKOrder && window.RKOrder.isCourtesy && window.RKOrder.isCourtesy(n)) {
      bot("العفو 🙏 لما تحب نكمّل الطلب، اكتبلي اسمك الأول.");
      return;
    }
    if (window.RKOrder && window.RKOrder.isPlausibleName && !window.RKOrder.isPlausibleName(n)) {
      bot("محتاج الاسم بس (حروف، من غير أرقام). اكتب الاسم الأول والأخير.");
      return;
    }
    if (looksLikeSentence(n)) {
      S.resumePrompt = true;
      S.msgs.push({ role: "user", content: n });
      return ask(n);
    }
    if (n.length < 3) { bot("اكتب اسمك من فضلك (٣ حروف على الأقل)."); return; }
    if (/[0-9٠-٩]{5,}/.test(n)) { bot("محتاج الاسم بس من غير رقم أو عنوان. اكتب الاسم لوحده."); return; }
    if (n.length > 60) { bot("الاسم طويل أوي. اكتب الاسم الأول والأخير بس."); return; }
    S.ord.name = n; S.step = "phone";
    bot("تمام يا " + n.split(" ")[0] + ". رقم الموبايل بتاعك؟");
  }
  function takePhone(text) {
    if (applyContact(text)) return advanceAfterContact();
    var p = normPhone(text);
    if (!okPhone(p)) { bot("محتاج رقم موبايل صحيح: 01xxxxxxxxx أو +9665xxxxxxxx (٧ لـ ١٥ رقم). جرّب تاني."); return; }
    S.ord.phone = p; S.step = "address";
    bot("آخر حاجة: العنوان أو المحافظة؟");
  }
  function takeAddress(text) {
    if (applyContact(text)) return advanceAfterContact();
    var a = String(text || "").replace(/\s+/g, " ").trim().slice(0, 200);
    if (a.length < 4) { bot("اكتب العنوان أو المحافظة بسطر أوضح."); return; }
    S.ord.address = a; S.step = "confirm";
    renderConfirm();
  }

  /* نص جاهز لواتساب: الطلب كامل ببياناته، عشان الزائر يبعته بدوسة */
  function waOrderText(payload, o) {
    var lines = ["طلب من رحيق الدار:"];
    (payload.lines || []).forEach(function (l) {
      lines.push("- " + l.name + (l.size ? " — " + l.size : "") + " × " + l.qty + (l.unit != null ? " = " + money(l.line) : " (السعر عند الطلب)"));
    });
    if (payload.total) lines.push("الإجمالي: " + money(payload.total) + (payload.needsPricing ? " + منتجات سعرها عند الطلب" : ""));
    lines.push("الاسم: " + (o.name || ""));
    lines.push("الموبايل: " + (o.phone || ""));
    if (o.address) lines.push("العنوان: " + o.address);
    return lines.join("\n");
  }

  function renderConfirm(extraNote) {
    var o = S.ord;
    fillForm();                        // الفورم الأول: بيظبّط شكل رقم الموبايل (دولة + كود)
    var payload = cartPayload();      // الحقيقة دلوقتي، وهي نفسها اللي هتتبعت
    o.confirmed = payload;            // اللي الزائر شايفه دلوقتي
    var card = summaryCard("راجع طلبك قبل التأكيد", payload);
    var meta = el("div", "rk-card__meta");
    meta.appendChild(el("div", null, "الاسم: " + o.name));
    meta.appendChild(el("div", null, "الموبايل: " + o.phone));
    meta.appendChild(el("div", null, "العنوان: " + o.address));
    card.appendChild(meta);
    var acts = el("div", "rk-card__acts");
    var go = el("button", "rk-btn rk-btn--go", "أكّد الطلب"); go.type = "button"; go.id = "rkGo";
    var edit = el("button", "rk-btn rk-btn--line", "أعدّل في الفورم"); edit.type = "button";
    var cancel = el("button", "rk-btn rk-btn--line", "إلغاء"); cancel.type = "button";
    var waBtn = el("a", "rk-btn rk-btn--line", "ابعتها على واتساب");
    waBtn.href = wa(waOrderText(payload, o));
    waBtn.target = "_blank"; waBtn.rel = "noopener";
    acts.appendChild(go); acts.appendChild(edit); acts.appendChild(cancel); acts.appendChild(waBtn);
    card.appendChild(acts);
    S.confirmCard = card;
    push(card, "bot");
    if (extraNote) bot(extraNote);
    bot("مفيش حاجة بتتبعت قبل ما تدوس «أكّد الطلب»، واللي هيتبعت هو اللي فوق بالظبط.");
    go.addEventListener("click", function () { go.disabled = true; confirmOrder(); });
    edit.addEventListener("click", function () { fillForm(); bot("فتحتلك الفورم تحت وملّيته ببياناتك — عدّل اللي تحبه ودوس «تأكيد الطلب» في الفورم."); closePanel(); var f = $("orderForm"); if (f) f.scrollIntoView({ behavior: "smooth", block: "center" }); });
    cancel.addEventListener("click", function () {
      card.classList.add("is-cancelled");
      Array.prototype.forEach.call(card.querySelectorAll("button"), function (b) { b.disabled = true; });
      S.cancelLock = Date.now();
      resetOrder();
      bot("تمام، لغيت الطلب. لو حبيت نبدأ من جديد قولي.");
      setChips(["الأسعار", "عايز أطلب"]);
    });
  }

  function fillForm() {
    var o = S.ord; if (!o) return false;
    var n = $("fName"), p = $("fPhone"), a = $("fAddress");
    if (!n || !p || !a) return false;
    n.value = o.name; p.value = o.phone; a.value = o.address;
    // الخانة عندها دولة وكود: بنخلي الشات يخزّن نفس الشكل اللي الفورم هيبعته بالظبط
    if (window.RKSetPhone) {
      try {
        var canon = window.RKSetPhone(o.phone);
        if (canon) o.phone = canon;
      } catch (e) { }
    }
    ["input", "change"].forEach(function (ev) { [n, p, a].forEach(function (f) { try { f.dispatchEvent(new Event(ev, { bubbles: true })); } catch (e) { } }); });
    return true;
  }

  /* حارس أخير: لو البودي الخارجي اختلف عن اللي الزائر أكده، الطلب ما بيتبعتش */
  function installGuard(expected) {
    var orig = window.fetch, blocked = false;
    window.fetch = function (url, opts) {
      try {
        if (String(url).indexOf("/api/order") >= 0 && opts && typeof opts.body === "string" && window.RKOrder) {
          var body = JSON.parse(opts.body);
          if (!window.RKOrder.samePayload(expected, body)) {
            blocked = true;
            return Promise.resolve(new Response(JSON.stringify({ ok: false, error: "mismatch", message: "السلة اتغيرت قبل الإرسال فمبعتش الطلب. راجعه تاني." }), { status: 400, headers: { "Content-Type": "application/json" } }));
          }
        }
      } catch (e) { }
      return orig.apply(this, arguments);
    };
    return { restore: function () { window.fetch = orig; }, blocked: function () { return blocked; } };
  }

  function confirmOrder() {
    var o = S.ord;
    if (!o || !o.confirmed) { bot("لسه مفيش حاجة متأكدة. قولي عايز تطلب إيه."); return; }
    var now = cartPayload();
    // السلة اتغيرت بعد المراجعة: مفيش إرسال ومفيش قفل — بنعرض الإجمالي الجديد ونطلب تأكيد واحد
    if (!window.RKOrder || !window.RKOrder.samePayload(o.confirmed, now)) {
      renderConfirm("السلة اتغيرت بعد المراجعة — الإجمالي بقى " + money(now.total) + "، أأكد؟");
      return;
    }
    if (!fillForm()) { bot("مش لاقي فورم الطلب في الصفحة. حدّث الصفحة وجرّب تاني."); return; }
    var form = $("orderForm"), btn = $("sendBtn"), done = $("afterSend"), err = $("sendError");
    if (!form || !btn) { bot("مش لاقي زر التأكيد في الصفحة. حدّث الصفحة وجرّب تاني."); return; }
    if (err) { err.hidden = true; err.textContent = ""; }
    if (done) done.hidden = true;
    bot("بنسجّل طلبك دلوقتي…");
    var guard = installGuard(o.confirmed);
    var start = Date.now();
    var timer = setInterval(function () {
      var okNow = done && !done.hidden && ($("doneMsg") || {}).textContent;
      var failed = err && !err.hidden && err.textContent;
      if (okNow || failed || Date.now() - start > 25000) {
        clearInterval(timer); guard.restore();
        var cardNow = S.confirmCard;
        var go = (cardNow && !cardNow.classList.contains("is-cancelled")) ? cardNow.querySelector("#rkGo") : null;
        if (go) go.disabled = false;
        if (okNow) {
          var msg = ($("doneMsg").textContent || "").trim();
          var sum = ($("doneSummary").textContent || "").trim();
          bot(msg + (sum ? "\n" + sum : "") + "\nالطلب اتسجل فعلًا. التوصيل وطريقة الدفع بيتأكدوا معاك على واتساب.");
          setChips(["تمام، شكرًا", "الأسعار"]);
          resetOrder();
          return;
        }
        if (failed) { bot("الطلب ما اتسجلش: " + failed); setChips(["جرّب تاني", "كلّمنا على واتساب"]); return; }
        bot("التأكيد خد وقت أطول من المتوقع. جرّب تدوس «تأكيد الطلب» في الفورم تحت.");
      }
    }, 220);
    try { btn.click(); } catch (e) { clearInterval(timer); guard.restore(); bot("مش قادر أدوس على زر التأكيد. جرّب من الفورم تحت."); }
  }

  function cancelFlow() {
    S.cancelLock = Date.now();
    var hadOrder = !!(S.ord || S.step !== "idle");
    if (S.confirmCard) {
      var btns = S.confirmCard.querySelectorAll("button");
      for (var i = 0; i < btns.length; i++) btns[i].disabled = true;
      var tag = el("p", "rk-card__note", "(المراجعة دي اتلغت)");
      S.confirmCard.appendChild(tag);
    }
    if (S.confirmCard) { S.confirmCard.classList.add("is-cancelled"); }
    S.confirmCard = null;
    resetOrder();
    if (!hadOrder) { bot("تمام، مفيش أي حاجة متسجلة عندي. لو حبيت تطلب أو تسأل عن الأسعار، أنا هنا."); setChips(["الأسعار", "عايز أطلب"]); return; }
    bot("تمام، لغيت الطلب. مفيش أي حاجة اتسجلت ومفيش حاجة محتاجة تأكيد. المراجعة اللي فوق بقت ملغية، ومفيش زرار تأكيد شغّال فيها. لو حبيت تطلب من جديد، قولّي وأنا أبدأ معاك من الأول.");
    setChips(["الأسعار", "عايز أطلب"]);
  }

  function resetOrder() { S.ord = null; S.step = "idle"; S.confirmCard = null; }

  /* ---------- رد محلي بسيط لو الموديل مش متاح (بيانات الموقع بس) ---------- */
  function noteOnce() {
    if (S.noted) return; S.noted = true;
    try { console.info("[rk-chat] offline matcher (no LLM key on this build)"); } catch (e) { }
  }
  function priceListCard() {
    var card = el("div", "rk-card");
    card.appendChild(el("b", null, "أسعارنا الحالية"));
    var ul = el("ul");
    // القايمة بتتبني من الكتالوج نفسه (٨ منتجات) وكل سطر بوحدته
    var rows = allProducts().map(function (p) {
      var pr = priceOf(p);
      return { id: p.id, name: p.name, sizes: [{ label: (p.sizes && p.sizes[0] ? p.sizes[0].label : ""), price: pr }] };
    });
    var lines = (window.RKOrder && window.RKOrder.priceLines) ? window.RKOrder.priceLines(rows) : [];
    // لو الأسعار ناقصة جزئيًا، دي مشكلة تحميل مش «السعر عند الطلب» — بنقولها مرة واحدة بوضوح
    var noPrice = lines.filter(function (l) { return l.price == null; }).length;
    var partial = noPrice > 0 && noPrice < lines.length;
    lines.forEach(function (l) {
      var text = l.text;
      if (partial && l.price == null) text = l.name + " — السعر مش ظاهر دلوقتي" + (l.unit ? " / " + l.unit : "");
      ul.appendChild(el("li", null, text));
    });
    card.appendChild(ul);
    if (partial) {
      card.appendChild(el("p", "rk-card__note", "في سعر مش ظاهر دلوقتي. حدّث الصفحة، ولو فضل ناقص كلّمنا على واتساب قبل ما تطلب."));
    }
    card.appendChild(el("p", "rk-card__note", "الأسعار من غير التوصيل. مصاريف التوصيل وطريقة الدفع بيتأكدوا معاك على واتساب."));
    push(card, "bot");
    setChips(["عايز أطلب", "التوصيل"]);
  }

  function namedProducts(text) {
    if (window.RKOrder && window.RKOrder.matchProducts) return window.RKOrder.matchProducts(allProducts(), text);
    var q = String(text || "");
    return allProducts().filter(function (p) {
      var short = p.name.replace("عسل ", "");
      return q.indexOf(short) >= 0 || q.indexOf(p.name) >= 0;
    });
  }

  function ownText(text, p) {
    if (!text) return "";
    var others = allProducts().filter(function (x) { return x.id !== p.id; })
      .map(function (x) { return x.name.replace("عسل ", ""); });
    return String(text).split(/[.،]/).filter(function (s) {
      return !others.some(function (o) { return o && s.indexOf(o) >= 0; });
    }).map(function (s) { return s.replace(/[\s،,]+$/g, "").trim(); }).filter(function (s) { return s && !isHedge(s); })
      .join("، ").replace(/\s{2,}/g, " ").trim();
  }

  function bestAnswer() {
    var card = el("div", "rk-card");
    card.appendChild(el("b", null, "مفيش نوع واحد أحسن لكل الناس"));
    var ul = el("ul");
    allProducts().forEach(function (p) {
      var kb = (S.kb || []).filter(function (x) { return x.id === p.id; })[0] || {};
      var price = priceOf(p);
      var unitB = (window.RKOrder && window.RKOrder.unitOf && p.sizes[0]) ? window.RKOrder.unitOf(p.sizes[0].label) : "";
      var line = p.name + " — " + (price != null ? price + " ج.م" + (unitB ? " / " + unitB : "") : "السعر عند الطلب");
      var use = ownText(kb.use, p);
      if (use) line += " — " + use;
      ul.appendChild(el("li", null, line));
    });
    card.appendChild(ul);
    card.appendChild(el("p", "rk-card__note", "الاختيار بيعتمد على ذوقك واستخدامك. تحب العسل لمشروب، للفطار، هدية، ولا حاجة تانية؟"));
    push(card, "bot");
    setChips(["الأكثر مبيعًا", "الأسعار", "عايز أطلب"]);
  }

  function catalogueRows() {
    return allProducts().map(function (p) {
      var pr = priceOf(p);
      return { id: p.id, name: p.name, sizes: [{ label: (p.sizes && p.sizes[0] ? p.sizes[0].label : ""), price: pr }] };
    });
  }

  function cheapestCard() {
    var ranked = (window.RKOrder && window.RKOrder.rankByPrice) ? window.RKOrder.rankByPrice(catalogueRows()) : catalogueRows();
    var card = el("div", "rk-card");
    card.appendChild(el("b", null, "الترتيب من الأرخص للأغلى"));
    var ul = el("ul");
    (window.RKOrder && window.RKOrder.priceLines ? window.RKOrder.priceLines(ranked) : []).forEach(function (l) {
      ul.appendChild(el("li", null, l.text));
    });
    card.appendChild(ul);
    card.appendChild(el("p", "rk-card__note", "الترتيب بسعر الكيلو/العبوة المعروضة، من غير التوصيل. الأرخص مش دايمًا الأنسب — لو عايز حاجة معينة قوللي."));
    push(card, "bot");
    setChips(["عايز أطلب", "الأسعار", "الفرق بين الأنواع"]);
  }

  function typesCard() {
    var card = el("div", "rk-card");
    card.appendChild(el("b", null, "أنواع العسل والمنتجات عندنا"));
    var ul = el("ul");
    (window.RKOrder && window.RKOrder.priceLines ? window.RKOrder.priceLines(catalogueRows()) : []).forEach(function (l) {
      ul.appendChild(el("li", null, l.text));
    });
    card.appendChild(ul);
    card.appendChild(el("p", "rk-card__note", "كل الأنواع المتاحة دلوقتي على الموقع. الأسعار من غير التوصيل."));
    push(card, "bot");
    setChips(["الأكثر مبيعًا", "عايز أطلب", "التوصيل"]);
  }

  function benefitCard(p) {
    S.lastProductId = p.id;
    var kb = (S.kb || []).filter(function (x) { return x.id === p.id; })[0] || {};
    var lines = (window.RKOrder && window.RKOrder.benefitLines) ? window.RKOrder.benefitLines(kb) : [];
    var hasDetail = !!(kb.what || kb.taste || kb.use || kb.limits);
    var card = el("div", "rk-card");
    var pr = priceOf(p);
    var unit = (window.RKOrder && window.RKOrder.unitOf && p.sizes[0]) ? window.RKOrder.unitOf(p.sizes[0].label) : "";
    card.appendChild(el("b", null, p.name + " — " + (pr != null ? pr + " ج.م" + (unit ? " / " + unit : "") : "السعر عند الطلب")));
    var ul = el("ul");
    if (hasDetail) lines.forEach(function (t) { var clean = stripInternal(t); if (clean) ul.appendChild(el("li", null, clean)); });
    else {
      ul.appendChild(el("li", null, "معنديش تفاصيل موثقة عن المنتج ده غير اسمه وسعره."));
    }
    card.appendChild(ul);
    card.appendChild(el("p", "rk-card__note", "التفاصيل من معلومات رحيق المعتمدة، وأي حاجة زيادة بنأكدها معاك على واتساب."));
    push(card, "bot");
    setChips(["الأسعار", "عايز أطلب", "الفرق بين الأنواع"]);
  }

  /* «غالي ليه؟»: السعر + وصف المنتج + إن فرق السعر مش دليل فايدة صحية، وأرخص بديل من الكتالوج */
  function worthCard(p) {
    S.lastProductId = p.id;
    var kb = (S.kb || []).filter(function (x) { return x.id === p.id; })[0] || {};
    var pr = priceOf(p);
    var unit = (window.RKOrder && window.RKOrder.unitOf && p.sizes && p.sizes[0]) ? window.RKOrder.unitOf(p.sizes[0].label) : "";
    var card = el("div", "rk-card");
    card.appendChild(el("b", null, p.name + " — " + (pr != null ? pr + " ج.م" + (unit ? " / " + unit : "") : "السعر عند الطلب")));
    var ul = el("ul");
    var what = ownText(kb.what, p);
    if (what) ul.appendChild(el("li", null, what));
    if (kb.limits) ul.appendChild(el("li", null, "المميزات: " + stripInternal(kb.limits)));
    // بنقارن بنفس الوحدة بس (كيلو مع كيلو)، عشان مانقارنش ٥ جرام بكيلو
    var myUnit = (window.RKOrder && window.RKOrder.unitOf && p.sizes && p.sizes[0]) ? window.RKOrder.unitOf(p.sizes[0].label) : "";
    var rows = catalogueRows().filter(function (r) {
      if (r.id === p.id || r.sizes[0].price == null) return false;
      var u = (window.RKOrder && window.RKOrder.unitOf) ? window.RKOrder.unitOf(r.sizes[0].label) : "";
      return u === myUnit;
    });
    var cheaper = (window.RKOrder && window.RKOrder.rankByPrice) ? window.RKOrder.rankByPrice(rows)[0] : null;
    if (cheaper && pr != null && cheaper.sizes[0].price < pr) {
      ul.appendChild(el("li", null, "ولو عايز حاجة اقتصادية للاستخدام اليومي: " + cheaper.name + " — " + cheaper.sizes[0].price + " ج.م / " + ((window.RKOrder && window.RKOrder.unitOf) ? window.RKOrder.unitOf(cheaper.sizes[0].label) : "كيلو") + "."));
    }
    if (kb.safety) ul.appendChild(el("li", null, stripInternal(kb.safety)));
    card.appendChild(ul);
    card.appendChild(el("p", "rk-card__note", "السعر من غير التوصيل. الاختيار بيرجع لذوقك وميزانيتك."));
    push(card, "bot");
    setChips(["إيه فايدة " + p.name + "؟", "عايز أطلب", "الأسعار"]);
  }

  /* منتج بالاسم + سؤال سعر/مكونات: بنجاوب عن المنتج ده بس، مش قايمة الثمانية */
  function productCard(p) {
    S.lastProductId = p.id;
    var kb = (S.kb || []).filter(function (x) { return x.id === p.id; })[0] || {};
    var pr = priceOf(p);
    var unit = (window.RKOrder && window.RKOrder.unitOf && p.sizes && p.sizes[0]) ? window.RKOrder.unitOf(p.sizes[0].label) : "";
    var card = el("div", "rk-card");
    card.appendChild(el("b", null, p.name + " — " + (pr != null ? pr + " ج.م" + (unit ? " / " + unit : "") : "السعر عند الطلب، وهنأكده معاك على واتساب")));
    var ul = el("ul");
    [ownText(kb.what, p), ownText(kb.taste, p), ownText(kb.use, p)].filter(Boolean).slice(0, 3).forEach(function (t) {
      ul.appendChild(el("li", null, t));
    });
    if (ul.children.length) card.appendChild(ul);
    card.appendChild(el("p", "rk-card__note", "السعر من غير التوصيل. تحب تعرف فايدته، ولا نجهّزلك طلب؟"));
    push(card, "bot");
    setChips(["إيه فايدة " + p.name + "؟", "عايز أطلب", "الأسعار"]);
  }

  function giftCard() {
    var rows = catalogueRows();
    var card = el("div", "rk-card");
    card.appendChild(el("b", null, "اختيارات هدية من الكتالوج"));
    var ul = el("ul");
    (window.RKOrder && window.RKOrder.priceLines ? window.RKOrder.priceLines(rows) : []).forEach(function (l) {
      var kb = (S.kb || []).filter(function (x) { return x.id === l.id; })[0] || {};
      var use = ownText(kb.use, byId(l.id) || {});
      ul.appendChild(el("li", null, l.text + (use ? " — " + use : "")));
    });
    card.appendChild(ul);
    card.appendChild(el("p", "rk-card__note", "الاختيار بيعتمد على ذوق اللي هتاهديه وميزانيتك. تحب هدية في حدود سعر معين؟"));
    push(card, "bot");
    setChips(["الأكثر مبيعًا", "الأسعار", "عايز أطلب"]);
  }

  function compareCard(list) {
    if (list && list[0]) S.lastProductId = list[0].id;
    var card = el("div", "rk-card");
    card.appendChild(el("b", null, "الفرق بين " + list.map(function (p) { return p.name; }).join(" و")));
    var ul = el("ul");
    list.forEach(function (p) {
      var kb = (S.kb || []).filter(function (x) { return x.id === p.id; })[0] || {};
      var price = priceOf(p);
      var unitC = (window.RKOrder && window.RKOrder.unitOf && p.sizes[0]) ? window.RKOrder.unitOf(p.sizes[0].label) : "";
      var line = p.name + ": " + (price != null ? price + " ج.م" + (unitC ? " / " + unitC : "") : "السعر عند الطلب");
      var taste = ownText(kb.taste, p);
      if (taste) line += " — " + taste;
      ul.appendChild(el("li", null, line));
    });
    card.appendChild(ul);
    card.appendChild(el("p", "rk-card__note", "الأسعار من غير التوصيل، والتوصيل وطريقة الدفع بيتأكدوا معاك على واتساب."));
    push(card, "bot");
    setChips(["عايز أطلب", "الأسعار"]);
  }

  function localAnswer(text) {
    var q = String(text || "");
    // «معايا كذا جنيه»: نجاوب من الكتالوج قبل أي رد جاهز
    var budget = (window.RKOrder && window.RKOrder.budgetAnswer) ? window.RKOrder.budgetAnswer(q, allProducts()) : null;
    if (budget) { bot(budget); setChips(["عايز أطلب", "الأسعار", "التوصيل"]); return true; }
    // سؤال سعر بالاسم: بنجاوب من الكتالوج فورًا، مش نستنى الموديل
    if (/(بكام|سعر|أسعار|اسعار|كام)/.test(q) && !/(توصيل|شحن|مصاريف|رسوم)/.test(q)) {
      var named0 = namedProducts(q);
      if (named0.length === 1) { productCard(named0[0]); return true; }
      if (named0.length >= 2) { compareCard(named0.slice(0, 4)); return true; }
    }
    var quick = null;
    if (window.RKOrder) {
      quick = (window.RKOrder.deliveryTimingAnswer && window.RKOrder.deliveryTimingAnswer(q))
        || (window.RKOrder.giftAnswer && window.RKOrder.giftAnswer(q, allProducts()))
        || (window.RKOrder.bestTypeAnswer && window.RKOrder.bestTypeAnswer(q, allProducts()))
        || (window.RKOrder.qtyAnswer && window.RKOrder.qtyAnswer(q, allProducts()));
    }
    if (quick) { bot(quick); setChips(["عايز أطلب", "الأسعار", "التوصيل"]); return true; }
    // رسالة طويلة أو فيها أكتر من سؤال: بنسيبها للموديل عشان يجاوب أكتر من حاجة، مش سؤال واحد
    var qMarks = (q.match(/[؟?]/g) || []).length;
    if (q.length > 140 || (qMarks >= 2 && q.length > 50)) return false;
    var named = namedProducts(q);
    // طلب مساعدة عام أو رسالة مبهمة: بنسمّي المنتج اللي في السياق أو نعرض اللي نقدر نساعد فيه
    if (window.RKOrder && window.RKOrder.fallbackReply) {
      var vague = q.trim().split(/\s+/).length <= 4 && /(ساعدني|مساعدة|مساعده|مش فاهم|مش فاهمه|help|محتاج مساعدة|عايز مساعدة|عاوز مساعدة)/.test(q);
      if (vague) { bot(window.RKOrder.fallbackReply({ lastProductId: S.lastProductId }, allProducts())); setChips(S.lastProductId ? ["فوايده ايه؟", "بكام؟", "عايز أطلب"] : ["الأسعار", "الفرق بين الأنواع", "عايز أطلب"]); return true; }
    }
    // سؤال معتمد في البنك (حمل، سكر، تخزين، توصيل…): إجابته أولى من «آخر منتج اتكلمنا عنه»
    var faqEarly = (!named.length && q.trim().split(/\s+/).length <= 8) ? matchQA(q) : null;
    if (faqEarly && faqEarly.mode !== "verbatim" && /(ينفع|هل|ازاي|إزاي|أحفظ|احفظ|بيقبل|بتقبل|الدفع|التوصيل|أرجع|ارجع|مكسور|حامل|سكر|بيبي|طفل|كحة|برد|جرح)/.test(q)) {
      answerFromBank(faqEarly); setChips(["عايز أطلب", "الأسعار"]); return true;
    }
    // متابعة قصيرة («فوايده ايه؟»، «بكام؟»، «عايز منه»): بترجع لآخر منتج اتكلمنا عنه
    var fu = (window.RKOrder && window.RKOrder.followUpTarget) ? window.RKOrder.followUpTarget(q, allProducts(), { lastProductId: S.lastProductId }) : null;
    if (fu && !fu.explicit && fu.products.length) {
      if (fu.compare && fu.products.length >= 2) { compareCard(fu.products.slice(0, 4)); return true; }
      if (fu.products.length === 1) {
        var fp = fu.products[0];
        if (/(عايز منه|عاوز منه|هات منه|هاخد منه|اطلب|أطلب|اضف|ضيف)/.test(q)) { startOrder([{ id: fp.id, qty: 1 }]); return true; }
        if (/(فايدة|فوايد|فوائد|فائدته|فايدته|مميزات|استخدام|بيتستخدم)/.test(q)) { benefitCard(fp); return true; }
        productCard(fp); return true;
      }
    }
    var asksBenefit = /(فايدة|فايده|فائدته|فايدته|فوائد|فوائده|بيفيد|بتفيد|مميزات)/.test(q);
    // سؤال دفع أو ميعاد توصيل: نجاوب على اللي اتسأل بالظبط
    var payA = (window.RKOrder && window.RKOrder.paymentAnswer) ? window.RKOrder.paymentAnswer(q) : null;
    if (payA) { bot(payA); setChips(["عايز أطلب", "الأسعار", "التوصيل"]); return true; }
    var timeA = (window.RKOrder && window.RKOrder.deliveryTimeAnswer) ? window.RKOrder.deliveryTimeAnswer(q) : null;
    if (timeA) { bot(timeA); setChips(["الأسعار", "عايز أطلب"]); return true; }
    // «ليه غالي؟» / «يستاهل سعره؟» على منتج بالاسم: نجيب سعره ونسيب القرار للعميل
    if (named.length === 1 && /(غالي|غاليه|غالية|يستاهل|تستاهل|يستحق|ليه سعره|سعره ليه|ليه بكده|ليه بالسعر)/.test(q)) { worthCard(named[0]); return true; }
    // سؤال سعر على منتج بالاسم: الإجابة عنه هو بس، قبل أي مطابقة عامة
    var scopeEarly = (window.RKOrder && window.RKOrder.priceScope) ? window.RKOrder.priceScope(allProducts(), q) : null;
    if (scopeEarly && !asksBenefit) {
      if (scopeEarly.length === 1) { productCard(scopeEarly[0]); return true; }
      if (scopeEarly.length >= 2) { compareCard(scopeEarly.slice(0, 4)); return true; }
      priceListCard(); return true;
    }
    // الأسئلة اللي البنك بيقول عليها «بالنص» بتتقال بالنص قبل أي مسار تاني
    var vq = (window.RKOrder && window.RKOrder.bestFaq) ? window.RKOrder.bestFaq(S.qa || [], q, allProducts()) : null;
    if (vq && vq.mode === "verbatim") { answerFromBank(vq); setChips(["عايز أطلب", "الأسعار", "الفرق بين الأنواع"]); return true; }
    var asksCompare = /(فرق|الفرق|مقارن|مقارنة|احسن|أحسن|افضل|أفضل|ولا)/.test(q);
    // مسارات مبنية على الكتالوج كله، مش على قايمة ثابتة
    if (!named.length && /(ارخص|أرخص|رخيص|اقل سعر|أقل سعر|ارخص حاجة)/.test(q)) { cheapestCard(); return true; }
    if (!named.length && /(هدية|هديه|هدايا|اجيب ايه هدية)/.test(q)) { giftCard(); return true; }
    if (!named.length && /(انواع|أنواع|ايه عندكم|إيه عندكم|عندكم ايه|عندكم إيه|المنتجات)/.test(q)) { typesCard(); return true; }
    // «إيه فايدة/فوائد/استخدام منتج» → من بنك المعرفة، من غير أي ادعاء طبي
    if (named.length === 1 && /(فايدة|فايده|فائدته|فايدته|فوائد|فوائده|بيفيد|بتفيد|استخدام|استعمال|مميزات|بيتستخدم)/.test(q)) { benefitCard(named[0]); return true; }
    if (!named.length && /(احسن|أحسن|افضل|أفضل|تنصح|ترشح|ارشح|أرشح|انهي|أنهي|اي نوع|إيه نوع|اختار|أختار)/.test(q)) { bestAnswer(); return true; }
    if (named.length >= 2) { compareCard(named.slice(0, 4)); return true; }
    if (named.length === 1 && asksCompare) { bot("بين " + named[0].name + " وإيه بالظبط؟ اكتبلي النوع التاني وأنا أقارنهملك."); return true; }
    // سؤال سعر اتأخر (زي «فايدة وسعر»): نجاوب برضه عن المنتج، مش قايمة
    if (scopeEarly) {
      if (scopeEarly.length === 1) { productCard(scopeEarly[0]); return true; }
      if (scopeEarly.length >= 2) { compareCard(scopeEarly.slice(0, 4)); return true; }
      priceListCard(); return true;
    }
    // منتج واحد + سؤال عن مكوناته/فيه إيه
    if (named.length === 1 && /(مكونات|مكون|فيه ايه|فيه إيه|فيه ايه|فيه ايه|بيتكون من|جوّه|جواه)/.test(q)) { productCard(named[0]); return true; }
    var hit = matchQA(q);
    if (hit) { answerFromBank(hit); setChips(["عايز أطلب", "الأسعار"]); return true; }
    return false;
  }

  function localFallback(text) {
    var q = String(text || "");
    var shopF = (window.RKOrder && window.RKOrder.shopAnswer) ? window.RKOrder.shopAnswer(q, allProducts()) : null;
    if (shopF) return bot(shopF.text);
    var healthF = (window.RKOrder && window.RKOrder.healthAnswer) ? window.RKOrder.healthAnswer(q) : null;
    if (healthF) return bot(healthF.text);
    var ps = allProducts();
    var named = namedProducts(q);
    noteOnce();
    // ١) طلب صريح بس هو اللي يلمس السلة، والكميات تتقرأ من الكلام
    if (isOrderRequest(q)) {
      if (!named.length) return askWhichProducts();
      var pz = parsedItems(q);
      if (pz.unclear) return bot("عايز أتأكد من الكمية الأول: كام كيلو من كل نوع؟ اكتبلي الرقم وأنا أضيفه.");
      return startOrder(pz.items.length ? pz.items : named.map(function (p) { return { id: p.id, qty: 1 }; }));
    }
    // ٢) سؤال سعر: منتج بالاسم → إجابة عنه هو بس (مش رسوم التوصيل)
    var scope2 = (window.RKOrder && window.RKOrder.priceScope) ? window.RKOrder.priceScope(ps, q) : null;
    if (scope2) {
      if (scope2.length === 1) return productCard(scope2[0]);
      if (scope2.length >= 2) return compareCard(scope2.slice(0, 4));
      return priceListCard();
    }
    // رسالة طويلة/متعددة الأسئلة: منجاوبش بسؤال واحد منها
    if (q.length > 140 || (q.match(/[؟?]/g) || []).length >= 2) {
      bot("أقدر أساعدك في الأسعار، أنواع العسل، فوايد أي نوع، التوصيل، وإني أجهّزلك طلب. تحب نبدأ بأنهي واحدة؟");
      setChips(["الأسعار", "الفرق بين الأنواع", "عايز أطلب"]);
      return;
    }
    // ٣) أي سؤال: من بنك الأسئلة المعتمد بمصادره
    var hit = matchQA(q);
    if (hit) { answerFromBank(hit); setChips(["عايز أطلب", "الأسعار"]); return; }
    // ٣) أسعار
    if (/سعر|بكام|أسعار|اسعار|كام/.test(q)) return priceListCard();
    resumeStep();
    if (named.length === 1) {
      var p = named[0];
      var unit1 = (window.RKOrder && window.RKOrder.unitOf && p.sizes[0]) ? window.RKOrder.unitOf(p.sizes[0].label) : "";
      return bot(p.name + ": " + (priceOf(p) != null ? priceOf(p) + " ج.م" + (unit1 ? " / " + unit1 : "") : "السعر عند الطلب، وهنأكده معاك على واتساب") + ".");
    }
    var fb = (window.RKOrder && window.RKOrder.fallbackReply) ? window.RKOrder.fallbackReply({ lastProductId: S.lastProductId }, allProducts()) : "أقدر أساعدك في أسعار العسل وأنواعه، فوايد أي نوع، والتوصيل، وإني أجهّزلك طلب. تحب تبدأ بإيه؟";
    bot(fb);
    setChips(S.lastProductId ? ["فوايده ايه؟", "بكام؟", "عايز أطلب"] : ["الأسعار", "الفرق بين الأنواع", "عايز أطلب"]);
  }

  /* ---------- تشغيل ---------- */
  function ready() {
    var tries = 0;
    (function wait() {
      if (typeof window.addToCart === "function" && document.getElementById("productGrid") && document.getElementById("productGrid").children.length) {
        build(); loadBank();
        S.tipsOff = prefGet(TIPS_KEY) === "1";
        if (!S.tipsOff) setTimeout(function () { dropTip(); startTips(); }, 20000);
        return;
      }
      if (++tries > 100) return build();
      setTimeout(wait, 200);
    })();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready);
  else ready();

  // للاختبار من الكونسول وللـ QA
  window.RAHEEQ_ASSISTANT = { open: openPanel, close: closePanel, ask: function (t) { onUser(t); }, tip: function () { dropTip(); }, state: S, cancel: function () { if (S.ord || S.step !== "idle" || S.confirmCard) { cancelFlow(); return true; } return false; } };
})();
