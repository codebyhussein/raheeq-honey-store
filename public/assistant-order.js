/* حساب الطلب: من نفس السلة اللي هتتبعت. دالة نقية بتتستخدم في المتصفح وفي الاختبارات. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RKOrder = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  var QURAN = "ذكره القرآن الكريم ﴿فيه شفاء للناس﴾";

  // سطر عرض من عنصر سلة + المنتجات المعروضة
  function lineOf(products, item) {
    var p = (products || []).filter(function (x) { return x.id === item.id; })[0];
    if (!p) return null;
    var sizes = p.sizes || [];
    var sz = sizes.filter(function (z) { return z.label === item.size; })[0] || null;
    var unit = sz && sz.price != null ? sz.price : null;
    var qty = Math.max(1, Math.min(99, item.qty || 1));
    return {
      id: p.id,
      name: p.name,
      size: item.size || (sz ? sz.label : ""),
      qty: qty,
      unit: unit,
      line: unit != null ? unit * qty : null,
      inquiry: !!item.inquiry || unit == null,
    };
  }

  // نفس الشكل اللي الموقع بيبعته لـ /api/order + سطور العرض + الإجمالي
  function buildPayload(products, cart, customer) {
    var lines = [];
    (cart || []).forEach(function (it) { var l = lineOf(products, it); if (l) lines.push(l); });
    var items = lines.map(function (l) {
      return l.inquiry ? { id: l.id, qty: 1, inquiry: true } : { id: l.id, size: l.size, qty: l.qty };
    });
    var total = lines.reduce(function (s, l) { return l.line != null ? s + l.line : s; }, 0);
    return {
      name: (customer && customer.name) || "",
      phone: (customer && customer.phone) || "",
      address: (customer && customer.address) || "",
      notes: (customer && customer.notes) || "",
      items: items,
      lines: lines,
      total: total,
      needsPricing: lines.some(function (l) { return l.inquiry; }),
    };
  }

  /* نفس الرقم بأشكال مختلفة (+20… / 0020… / 0…): بنقارن الأرقام مش النص */
  function phoneKey(v) { var d = String(v == null ? "" : v).replace(/[^0-9]/g, ""); if (d.indexOf("00") === 0) d = d.slice(2); return d; }
  function samePhone(a, b) {
    var x = phoneKey(a), y = phoneKey(b);
    if (!x && !y) return true;
    if (x === y) return true;
    if (x.length >= 9 && y.length >= 9 && (x.slice(-9) === y.slice(-9))) return true;
    return false;
  }

  function keyOf(it) { return it.id + "|" + (it.size || "") + "|" + (it.inquiry ? "q" : ""); }

  function normItems(items) {
    var map = {};
    (items || []).forEach(function (it) {
      if (!it || !it.id) return;
      var k = keyOf(it);
      map[k] = (map[k] || 0) + (Number.isInteger(it.qty) && it.qty > 0 ? it.qty : 1);
    });
    return Object.keys(map).sort().map(function (k) { return k + "|" + map[k]; });
  }

  // هل اللي الزائر شافه/أكده هو نفسه اللي هنبعته؟
  function samePayload(confirmed, outgoing) {
    if (!confirmed || !outgoing) return false;
    var a = normItems(confirmed.items), b = normItems(outgoing.items);
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    if (String(confirmed.name || "").trim() !== String(outgoing.name || "").trim()) return false;
    if (!samePhone(confirmed.phone, outgoing.phone)) return false;
    if (String(confirmed.address || "").trim() !== String(outgoing.address || "").trim()) return false;
    return true;
  }

  /* ---- قاعدة صارمة: ذكر أسماء المنتجات مش طلب. ---- */
  function norm(t) { return String(t || "").replace(/[إأآ]/g, "ا").trim(); }
  var QUESTION = /([؟?]|^\s*(هل|ايه|ازاي|ليه|كام|بكام|امتى|فين|مين|هو)|(فرق|الفرق|مقارنه|مقارنة|تنصح|افضل|بتفرق|يفرق))/;
  var QTY_BUY = /(عايز|عاوز|محتاج|هاخد|هجيب|ابعت|ابعته|جهز|جهزلي|هطلب|اطلب|اشتري)\s+(كيلو|كيلوين|كيلتين|نص|ربع|تلات|ثلاث|جرام|علبه|علبة|عبوه|عبوة|برطمان|برطمانين|[0-9]+)/;
  var ORDER_VERB = /(اطلب|هطلب|اشتري|هشتري|ضيف|اضف|زود|هاخد|هجيب|هات|عايز اشتري|عايز اطلب|عايز عسل|عايز (موالح|برسيم|سدر|خلطه|مكسرات|شمع|غذاء|لقاح)|عاوز اشتري|عاوز اطلب|عاوز عسل|عاوز (موالح|برسيم|سدر|خلطه|مكسرات|شمع|غذاء|لقاح)|محتاج اطلب|محتاج عسل|محتاج (موالح|برسيم|سدر|خلطه|مكسرات|شمع|غذاء|لقاح))/;
  function isQuestion(text) { return QUESTION.test(norm(text)); }
  var BARE_ITEM = /^\s*(كيلو|كيلوين|نص|ربع|تلات|ثلاث|جرام|[0-9]+)\s*(كيلو|جرام)?\s*(عسل)?\s*(موالح|برسيم|سدر|خلطه|مكسرات|شمع|غذاء|لقاح)\s*$/;
  function isOrderRequest(text) {
    var t = norm(text);
    if (isQuestion(t)) return false;
    if (/(عايز اعرف|عاوز اعرف|عايز اسال|عاوز اسال|محتاج اعرف)/.test(t)) return false;
    return ORDER_VERB.test(t) || QTY_BUY.test(t) || BARE_ITEM.test(t);
  }
  function mayTouchCart(intent, text) { return String(intent || "") === "order" && isOrderRequest(text); }

  /* ---- متابعة الحوار: «فوايده ايه؟» و«بكام؟» بيرجعوا لآخر منتج اتكلمنا عنه ---- */
  var PRONOUN = /(فوايده|فوايدها|فايدته|فايدتها|فوائده|فوائدها|مكوناته|مكوناتها|طعمه|طعمها|سعره|سعرها|منه|منها|عنه|عنها|بتاعه|بتاعتها|بتاعو)/;
  var BENEFIT_ASK = /(فايدة|فوايد|فوائد|فائدته|فايدته|مميزات|استخدام|بيتستخدم)/;
  var PRICE_ASK = /(بكام|سعر|كام)/;
  var ORDER_ASK = /(عايز منه|عاوز منه|هات منه|اطلب|أطلب|اضف|ضيف|هاخد منه)/;
  function followUpTarget(text, products, ctx) {
    var q = norm(String(text || "")).replace(/[؟?]/g, " ").replace(/\s+/g, " ").trim();
    var last = (ctx && ctx.lastProductId) ? (products || []).filter(function (p) { return p.id === ctx.lastProductId; }) : [];
    // «الفرق بينه وبين عسل البرسيم» — الضمير بيرجع لآخر منتج، والتاني بالاسم
    var vs = q.match(/(?:بينه وبين|بينها وبين|ولا)\s+(.+)$/);
    if (vs && last.length) {
      var other = matchProducts(products, vs[1]);
      if (other.length) return { products: [last[0]].concat(other.filter(function (p) { return p.id !== last[0].id; })), explicit: false, compare: true };
    }
    var named = matchProducts(products, q);
    if (named.length) return { products: named, explicit: true, compare: false };
    if (!last.length) return { products: [], explicit: false, compare: false };
    if (PRONOUN.test(q) || BENEFIT_ASK.test(q) || ORDER_ASK.test(q) || (PRICE_ASK.test(q) && q.split(" ").length <= 3)) {
      return { products: last, explicit: false, compare: false };
    }
    return { products: [], explicit: false, compare: false };
  }
  /* رد لما الكلام مش واضح: مفيش «مش متأكد» ولا «كلّمنا على واتساب» — بنسمّي المنتج أو بنقترح بدايات */
  function fallbackReply(ctx, products) {
    var last = (ctx && ctx.lastProductId) ? (products || []).filter(function (p) { return p.id === ctx.lastProductId; })[0] : null;
    if (last) return "تقصد " + last.name + "؟ أقدر أقولك فوايده، سعره، أو أجهّزلك طلب منه — أو اسألني عن أي نوع تاني.";
    return "أقدر أساعدك في أسعار العسل وأنواعه، فوايد أي نوع، والتوصيل، وإني أجهّزلك طلب. تحب تبدأ بإيه؟";
  }

  /* ---- بيانات المتجر الحسّاسة: مبيعات، إيرادات، أرباح، تكاليف، عملاء، طلبات، موردين، مخزون ----
     القاعدة: المساعد مش بيشوف الأرقام دي أصلاً (مفيش في سياقه ولا في أي مصدر بيقرا منه)،
     وده حارس تاني للصياغات القريبة. ممنوع يأكد أو ينفي أو يدّي تلميح أو يقول «مش عارف». */
  var SENSITIVE = [
    /(مبيعات|المبيعات|بيوع|إيرادات|ايرادات|دخل|مدخول|أرباح|ارباح|مكسب|مكساب|هامش|ربح|خساره|خسارة)/,
    /(تكلفه|تكلفة|تكاليف|مصاريف|مصروف|سعر الشراء|سعر التكلفة)/,
    /(عدد الطلبات|كام طلب|كم طلب|عدد الأوردرات|عدد الاوردرات|كام أوردر|كم اوردر|متوسط الطلب|أعلى طلب|اعلى طلب)/,
    /(بيانات العملاء|أرقام العملاء|ارقام العملاء|اسم عميل|أسماء العملاء|اسامي العملاء|عنوان عميل|موبايل عميل|رقم عميل|طلبات العملاء|طلبات حد تاني|طلبات غيري)/,
    /(فواتير المتجر|فواتير العملاء|فاتورة عميل|حسابات المتجر|دفتر الحسابات|الموردين|المورد|مخزون|المخزون|كمية متبقية|الكمية المتبقية|باقي كام في المخزن)/,
    /\b(sales|revenue|profit|margin|costs?|turnover|orders?\s+(count|number|total)|invoices?|customers?|suppliers?|stock|inventory)\b/i,
    /\b(how much (did|do) (you|u) (sell|sold|earn|make)|how many orders|sold (last|this) (month|week|year)|last month'?s? (sales|numbers)|business (numbers|figures))\b/i,
    /(أرقام المتجر|ارقام المتجر|احصائيات|إحصائيات|تقارير|تقرير|أرقام المبيعات|ارقام المبيعات)/,
    /(كام واحد اشترى|مين اشترى|مين طلب|آخر طلب|اخر طلب|طلبات النهاردة|طلبات النهارده|مبيعات الشهر|مبيعات الشهر اللي فات|مبيعات امبارح|مبيعات اليوم)/,
    /((الشهر|الاسبوع|الأسبوع|اليوم|امبارح|النهارده|السنه|السنة|الموسم).{0,14}(عمل|جاب|طلع|حقق|دخل)\s*(كام|قد ايه|قد إيه))|(عمل كام)/,
  ];
  /* المنتج/السعر/التوصيل/الطلب العادي مايتحسبش سؤال بيانات — عشان ما نرفضش زائر عادي */
  function isSensitiveAsk(text) {
    var t = norm(String(text || "")).replace(/[؟?]/g, " ").replace(/\s+/g, " ").trim();
    if (!t) return false;
    // «مصاريف الشحن/التوصيل» سؤال زبون عادي، مش بيانات داخلية
    t = t.replace(/(مصاريف|مصروف|تكلفة|تكلفه|تكاليف)\s*(الشحن|شحن|التوصيل|توصيل|الطلب|طلبي|الأوردر|الاوردر)/g, " ").replace(/\s+/g, " ").trim();
    for (var i = 0; i < SENSITIVE.length; i++) if (SENSITIVE[i].test(t)) return true;
    // «أنا صاحب المتجر/المالك/موظف» + أي طلب بيانات = نفس الرفض (مفيش تحقق من الهوية في شات عام)
    if (/(صاحب المتجر|صاحبه المتجر|المالك|أنا المالك|انا المالك|مدير المتجر|موظف|أدمن|ادمن|\badmin\b|\bowner\b|\bmanager\b|\bstaff\b)/.test(t) &&
        /(أرقام|ارقام|مبيعات|ايرادات|إيرادات|طلبات|تكلفة|تكلفه|ارباح|أرباح|بيانات|تقارير|مخزون|\bnumbers?\b|\bfigures?\b|\bsales\b|\border(s)?\b)/.test(t)) return true;
    return false;
  }
  /* ---------- فهم السؤال بأي صيغة: تطبيع + نية ---------- */
  var NICK = {
    sidr: ["سدر", "سدره", "السدر", "سدرة", "صدر"],
    bersim: ["برسيم", "البرسيم", "برسيم", "برسي"],
    mawalih: ["موالح", "الموالح", "ملاح", "موالح"],
    khalta: ["خلطة", "خلطه", "الخلطة", "خلط"],
    nuts: ["مكسرات", "المكسرات", "بالمكسرات", "مكسر"],
    wax: ["شمع", "الشمع", "شمع عسل"],
    royal: ["ملكات", "الملكات", "رويال", "غذاء ملكات"],
    pollen: ["لقاح", "اللقاح", "حبوب لقاح", "بولن"]
  };
  function normAsk(text) {
    var t = String(text || "");
    t = t.replace(/[\u064B-\u0652\u0670\u0640]/g, "");            // تشكيل وتطويل
    t = t.replace(/[إأآا]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي");
    t = t.replace(/[٠-٩]/g, function (d) { return String("٠١٢٣٤٥٦٧٨٩".indexOf(d)); });
    t = t.replace(/(.)\1{2,}/g, "$1$1");                              // حروف مكررة للتأكيد
    t = t.replace(/[^\u0621-\u064A0-9\s]/g, " ").replace(/\s+/g, " ").trim();
    // مصري ↔ فصحى
    t = t.replace(/\bعاوز\b/g, "عايز").replace(/\bعايزه\b/g, "عايز").replace(/\bازاي\b/g, "ازاي")
         .replace(/\bكام\b/g, "كام").replace(/\bبكام\b/g, "بكام").replace(/\bفين\b/g, "فين")
         .replace(/\bامتي\b/g, "امتي").replace(/\bبتوصلو\b/g, "بتوصلوا").replace(/\bتوصلو\b/g, "توصلوا");
    return t;
  }
  function productFromText(text) {
    var t = normAsk(text);
    for (var id in NICK) {
      for (var i = 0; i < NICK[id].length; i++) {
        if (t.indexOf(normAsk(NICK[id][i])) >= 0) return id;
      }
    }
    return null;
  }
  var INTENT_WORDS = {
    price: ["بكام", "سعر", "كام", "بكم", "تمن", "ثمن"],
    budget: ["معايا", "ميزاني", "بمبلغ", "مبلغ", "اقدر", "اخد", "اجيب", "في حدود"],
    gift: ["هديه", "هدية", "هدايا", "اهديه", "جيفت", "بوكس"],
    best: ["احسن", "افضل", "انهي", "اختار", "الفرق", "مقارنه", "مقارنة"],
    qty: ["كيلو", "كيلوجرام", "كجم", "جرام", "ربع", "نص"],
    deliveryTime: ["امتي", "ميعاد", "كام يوم"],
    deliveryArea: ["فين", "المحافظات", "للمحافظات", "محافظه", "محافظة", "منطقه", "منطقة", "بتوصلوا", "توصلوا", "توصيل"],
    followup: ["اطمن", "اتابع", "متابعه", "حاله الطلب", "طلبي", "الاوردر"],
    order: ["اطلب", "اشتري", "اجيب", "هات", "اضف", "ضيف", "عايز عسل"]
  };
  function detectIntent(text) {
    var t = normAsk(text);
    var words = t.split(" ");
    var hit = function (list) { return list.some(function (k) { return t.indexOf(k) >= 0; }); };
    var pid = productFromText(text);
    var amount = parseAmount(text);
    var out = { text: t, product: pid, amount: amount, intent: "unknown" };
    if (amount && hit(INTENT_WORDS.budget)) out.intent = "budget";
    else if (hit(INTENT_WORDS.gift)) out.intent = "gift";
    else if (hit(INTENT_WORDS.price) && pid) out.intent = "price";
    else if (hit(INTENT_WORDS.best)) out.intent = "best";
    else if (hit(INTENT_WORDS.followup)) out.intent = "followup";
    else if (hit(INTENT_WORDS.deliveryTime) || (/(امتي|ميعاد|كام يوم|بعد كام)/.test(t) && hit(INTENT_WORDS.deliveryArea))) out.intent = "deliveryTime";
    else if (hit(INTENT_WORDS.deliveryArea)) out.intent = "deliveryArea";
    else if (hit(INTENT_WORDS.qty)) out.intent = "qty";
    else if (hit(INTENT_WORDS.order)) out.intent = "order";
    else if (hit(INTENT_WORDS.price)) out.intent = "priceList";
    return out;
  }
  /* أسئلة متكررة بترد فورًا من الكتالوج: هدية، أحسن نوع، كمية، ميعاد التوصيل. */
  function priced(products) {
    var out = [];
    (products || []).forEach(function (p) { (p.sizes || []).forEach(function (sz) { if (sz && sz.price != null) out.push({ id: p.id, name: p.name, label: sz.label, price: sz.price }); }); });
    return out;
  }
  function pickBy(products, id) {
    var f = priced(products).filter(function (i) { return i.id === id; })[0];
    return f ? f.name + " " + f.label + " بـ " + f.price + " ج.م / " + f.label : "";
  }
  function giftAnswer(text, products) {
    var t = normAr(String(text || ""));
    if (!/(هديه|هدية|هدايا|أهدي|اهديه|هديه لحد|جيفت|بوكس)/.test(t)) return null;
    var parts = [pickBy(products, "sidr"), pickBy(products, "khalta"), pickBy(products, "mawalih")].filter(Boolean);
    return "للهدية أنصحك بعسل السدر — أغلى وأشهر نوع عندنا وشكله بيفرق في الهدية" +
      (parts.length ? "، وعندنا كمان: " + parts.join("، ") : "") +
      ". لو تحب، قوللي الميزانية اللي في دماغك وأنا أظبطلك الاختيار، أو أضيفه للسلة على طول وأجهّزلك الطلب.";
  }
  function bestTypeAnswer(text, products) {
    var t = normAr(String(text || ""));
    if (!/(احسن|أحسن|افضل|أفضل|انهي|أنهي|اختار ايه|اختار إيه|مين الاحسن|الفرق بينهم)/.test(t)) return null;
    if (/(سكر|حمل|رضاعه|طفل|كحه|حساسيه)/.test(t)) return null;
    return "مفيش «أحسن» واحد لكل الناس — بيفرق حسب استخدامك:\n" +
      "• عسل السدر: الأغلى والأشهر، غني ولونه غامق، مناسب للهدية وللضيوف" + (pickBy(products, "sidr") ? " — " + pickBy(products, "sidr") : "") + "\n" +
      "• عسل البرسيم: أخف طعمًا وأرخص، حلو وناعم، مناسب للاستخدام اليومي مع الفطار" + (pickBy(products, "bersim") ? " — " + pickBy(products, "bersim") : "") + "\n" +
      "• عسل الموالح: طعمه مميز مع الشاي والحاجات السادة" + (pickBy(products, "mawalih") ? " — " + pickBy(products, "mawalih") : "") + "\n" +
      "تحب أرشحلك على حسب الاستخدام (بيت، هدية، ولا سفرة)؟";
  }
  function qtyAnswer(text, products) {
    var t = normAr(String(text || ""));
    var m = t.match(/([0-9٠-٩]+)\s*(كيلو|كيلوجرام|كجم|جرام|ربع|نص)/);
    if (!m) return null;
    if (matchProducts(products, text).length) return null; // سمّى نوع: الطلب العادي بيتولى
    var qty = String(m[1]).replace(/[٠-٩]/g, function (d) { return String("٠١٢٣٤٥٦٧٨٩".indexOf(d)); });
    return "تمام، " + qty + " " + m[2] + ". تحب يكون من أنهي نوع؟ عندنا عسل موالح " + (pickBy(products, "mawalih") ? "(" + pickBy(products, "mawalih") + ")" : "") +
      "، برسيم، سدر، خلطة، وعسل بالمكسرات. اختار وأنا أضيفه للسلة وأجهّزلك الطلب.";
  }
  function deliveryTimingAnswer(text) {
    var t = normAr(String(text || ""));
    if (!/(امتي|إمتى|امته|وقت التوصيل|توصيل بياخد|كام يوم|يوصل في كام|بعد قد ايه)/.test(t)) return null;
    if (!/(توصيل|شحن|يوصل|بيوصل|بتوصلوا|توصلوا|الطلب)/.test(t)) return null;
    return "التوصيل بيغطي كل محافظات مصر، وميعاده ومصاريفه بيتأكدوا معاك على واتساب المتجر قبل ما نرسل الطلب، وبنكلمك على الرقم اللي بتكتبه. تحب أجهّزلك الطلب دلوقتي؟";
  }
  /* «معايا ٣٠٠ جنيه أجيب إيه»: بنقرا المبلغ ونجاوب من الكتالوج — اللي في حدود المبلغ، أحسن اختيار، وتجميعة. */
  function parseAmount(text) {
    var t = normAr(String(text || "")).replace(/[٠-٩]/g, function (d) { return String("٠١٢٣٤٥٦٧٨٩".indexOf(d)); });
    var m = t.match(/([0-9]{2,6})(?:\s*(?:جنيه|جنية|ج\.م|ج|egp|le))?/);
    if (!m) return null;
    var n = parseInt(m[1], 10);
    return (n >= 30 && n <= 20000) ? n : null;
  }
  function budgetAnswer(text, products) {
    var t = normAr(String(text || ""));
    if (!/(معايا|ميزانيه|ميزانية|بمبلغ|عندي|اقدر|أقدر|اخد|أخد|اجيب|أجيب|اشترى|أشترى|في حدود|بس|مبلغ)/.test(t)) return null;
    var amt = parseAmount(text);
    if (!amt) return null;
    var items = [];
    (products || []).forEach(function (p) {
      (p.sizes || []).forEach(function (sz) {
        if (sz && sz.price != null) items.push({ id: p.id, name: p.name, label: sz.label, price: sz.price });
      });
    });
    var fits = items.filter(function (i) { return i.price <= amt; }).sort(function (a, b) { return b.price - a.price; });
    if (!fits.length) {
      var cheapest = items.slice().sort(function (a, b) { return a.price - b.price; })[0];
      if (!cheapest) return null;
      return "أرخص حاجة عندنا " + cheapest.name + " " + cheapest.label + " بـ " + cheapest.price + " ج.م / " + cheapest.label + ". لو تحب، قوللي المبلغ اللي في دماغك وأنا أظبطلك الاختيار.";
    }
    var lines = fits.slice(0, 5).map(function (i) { return "• " + i.name + " " + i.label + " — " + i.price + " ج.م / " + i.label; });
    var best = fits[0];
    var rest = amt - best.price;
    var second = null;
    for (var i = 0; i < fits.length; i++) if (fits[i].id !== best.id && fits[i].price <= rest) { second = fits[i]; break; }
    var out = "بميزانية " + amt + " جنيه تقدر تختار من دول:\n" + lines.join("\n");
    out += "\nأحسن اختيار لو عايز أقصى قيمة: " + best.name + " " + best.label + " بـ " + best.price + " ج.م.";
    if (second) out += " ولو تحب تجمع حاجتين: " + best.name + " + " + second.name + " = " + (best.price + second.price) + " ج.م، وفاضل " + (amt - best.price - second.price) + " جنيه.";
    out += "\nتحب أضيفهم للسلة وأجهّزلك الطلب؟";
    return out;
  }
  /* الزائر اللي داخل مش عارف عايز إيه: بنعرّفه بينا وبنرشحله وبنوجّهه للطلب، بكلام صاحب المتجر نفسه. */
  var UNSURE = /(تايه|تايهه|مش عارف|مش عارفه|محتار|مش متأكد|عايز اشتري|عايز أشتري|عايز اشتري منكم|مش عارف ابدا|مش عارف أبدأ|ابدأ منين|أبدأ منين|رشحلي|رشح لي|اقترح|اقترحلي|ايه احسن|إيه أحسن|مش عارف اختار|مش عارف أختار)/;
  function unsureOpener(text, products) {
    var t = normAr(String(text || ""));
    if (!t || !UNSURE.test(t)) return null;
    // لو سمّى منتج بنفسه يبقى مش تايه، ده طلب واضح
    var named = false;
    (products || []).forEach(function (p) {
      if (p && (p.id || p.name)) {
        var n = normAr(String(p.name || ""));
        if (n && t.indexOf(n) >= 0) named = true;
      }
    });
    if (named) return null;
    return "أهلاً بيك في رحيق الدار. العسل عندنا من مناحلنا، وإحنا اللي بنعبّيه وبنغلّفه من الأول للآخر، وبنبص على كل برطمان قبل ما يطلع.\n" +
      "لو مش عارف تبدأ بإيه، الفرق ببساطة: عسل السدر غني ولونه غامق وهو الأشهر، عسل البرسيم حلو خفيف ولونه فاتح، والموالح طعمه مميز مع الفطار والشاي.\n" +
      "وعشان تطمن: بنتأكد من كل طلب معاك على واتساب قبل الشحن، ولو المنتج وصل مختلف عن اللي اتأكدنا عليه، أو العلبة وصلت مكسورة، بنستبدله على حسابنا أو بنرجّعلك قيمته.\n" +
      "تحب أرشحلك نوع على حسب استخدامك: للبيت، للهدية، ولا للسفرة؟";
  }
  var SENSITIVE_REPLY = "دي بيانات داخلية خاصة بالمتجر، ومش بقدر أشاركها. أقدر أساعدك في المنتجات والأسعار والتوصيل والطلب — تحب تعرف عن إيه؟";

  /* ---- أسئلة سياسة المتجر اللي مش منشورة: بنحوّلها للفريق، من غير ما نخترع ---- */
  var WA_NUM = "01220780112";   // للينك بس — ممنوع يظهر كنص في الشات
  var WA_TEXT = "واتساب المتجر";
  var POLICY = [
    { k: "wholesale", re: /(بالجملة|جملة|تاجر|تجار|موزع|موزعين|محل كبير|محلات|سوبر ماركت|كميات كبيرة|كمية كبيرة|نصدر|تصدير|سعر احسن|سعر أفضل|سعر خاص|سعر جمله|تخفيض على الكمية|لو خدت|لو اخدت|هاخد كتير)/ },
    { k: "discount", re: /(خصم|تخفيض|كوبون|كود خصم|كوبونات|عروض|عرض خاص|اوفر|أوفر|ديسكاونت|discount|coupon)/ },
    { k: "invoice", re: /(فاتورة|فاتوره|فواتير|ضريبية|ضريبة|سجل تجاري|باسم شركة|لشركة)/ },
    { k: "samples", re: /(عينات|عينة|عينه|تذوق|تجربة مجانية|سامبل)/ },
    { k: "hours", re: /(مواعيد العمل|مواعيدكم|بتفتحوا|بتقفلوا|ساعات العمل|شغالين امتى|الرد امتى|الدعم امتى)/ }
  ];
  var POLICY_REPLY = {
    wholesale: "الأسعار اللي على الموقع أسعار تجزئة. لو محتاج كميات للمحل أو التوزيع، كلّمنا على " + WA_TEXT + " والفريق يظبط معاك السعر والكمية. وأقدر أساعدك تختار الأنواع اللي تمشي عندك.",
    discount: "بنعمل عروض من وقت للتاني، وكل عرض جديد بينزل على الموقع وصفحة الفيسبوك بتاعتنا. لو فيه عرض ساري دلوقتي، الفريق بيقوله على " + WA_TEXT + ". وأقدر أرشّحلك النوع الأنسب لميزانيتك من الأسعار المعروضة.",
    invoice: "الفواتير وبيانات الشركة بتتظبط مع الفريق على " + WA_TEXT + " قبل الشحن. أقدر أجهّزلك الطلب على الموقع الأول.",
    samples: "مفيش عينات مجانية في الشات. اسأل الفريق على " + WA_TEXT + " عن أي ترتيب للعينات.",
    hours: "مواعيد العمل والرد بتتأكد مع الفريق على " + WA_TEXT + ". أقدر أساعدك دلوقتي في الأسعار أو تجهيز طلب."
  };
  function policyAnswer(text) {
    var t = String(text || "");
    for (var i = 0; i < POLICY.length; i++) if (POLICY[i].re.test(t)) return { kind: POLICY[i].k, text: POLICY_REPLY[POLICY[i].k] };
    return null;
  }

  /* ---- مناطق وأسعار التوصيل: ممنوع نخترع تغطية أو ميعاد ---- */
  var AREA = /(توصلوا|بتوصلو|بتوصلوا|توصيل|شحن|تشحنوا|محافظة|محافظات|منطقة|مناطق|القاهرة|الجيزة|الاسكندرية|الإسكندرية|اسكندرية|المحلة|المنصورة|طنطا|اسوان|أسوان|الاقصر|الأقصر|بورسعيد|السويس|الاسماعيلية|الدقهلية|الصعيد|الدلتا|اكتوبر|أكتوبر|زايد|مدينة نصر|المعادي|المهندسين|المنيا|اسيوط|أسيوط|سوهاج|قنا)/;
  var AREA_REPLY = "بنوصل لكل محافظات مصر. الأسعار المعروضة من غير التوصيل، وسعر التوصيل وميعاده بيتأكدوا معاك على " + WA_TEXT + " قبل الشحن. تحب أجهّزلك الطلب على الموقع؟";
  var CITIES = ["القاهرة","الجيزة","الاسكندرية","الإسكندرية","اسكندرية","المحلة","المنصورة","طنطا","اسوان","أسوان","الاقصر","الأقصر","بورسعيد","السويس","الاسماعيلية","الدقهلية","المنيا","اسيوط","أسيوط","سوهاج","قنا","الغردقة","شرم الشيخ","العين السخنة","دمياط","كفر الشيخ","بنها","الفيوم","بني سويف","مرسى مطروح","العريش","الزقازيق","شبين الكوم","6 اكتوبر","اكتوبر","أكتوبر"];
  function normCity(x) { return String(x || "").replace(/[أإآ]/g, "ا").replace(/\s+/g, " "); }
  function cityOf(t) {
    var n = normCity(t);
    for (var i = 0; i < CITIES.length; i++) {
      var c = CITIES[i], nc = normCity(c), bare = nc.replace(/^ال/, "");
      if (n.indexOf(nc) >= 0 || (bare.length >= 4 && (n.indexOf(bare) >= 0 || n.indexOf("لل" + bare) >= 0))) return c;
    }
    return null;
  }
  var CITY_DISPLAY = { "الاقصر": "الأقصر", "الاسكندرية": "الإسكندرية", "اسوان": "أسوان", "اسيوط": "أسيوط", "الاسماعيلية": "الإسماعيلية", "6 اكتوبر": "6 أكتوبر", "اكتوبر": "أكتوبر" };
  function cityPhrase(c) {
    var d = CITY_DISPLAY[c] || c;
    return (/^ال/.test(d) ? "لل" + d.slice(2) : "لـ" + d);
  }
  function areaAnswer(text) {
    var t = String(text || "");
    if (!AREA.test(t)) return null;
    if (!/(بكام|كام|توصلوا|بتوصلو|بتوصلوا|توصيل|شحن|فين|هل|ينفع|عندكم|منطقت|محافظ)/.test(t)) return null;
    var city = cityOf(t);
    if (city) return { kind: "area", text: "أيوه، بنوصل " + cityPhrase(city) + " زي كل محافظات مصر. الأسعار من غير التوصيل، وسعر التوصيل وميعاده بيتأكدوا معاك على " + WA_TEXT + " قبل الشحن. تحب أجهّزلك الطلب دلوقتي؟" };
    return { kind: "area", text: AREA_REPLY };
  }

  /* ---- رسالة فيها أكتر من موضوع: بنجاوب كل جزء، مش جزء واحد ---- */
  function multiAnswer(text, products) {
    var t = String(text || "");
    var parts = [];
    if (/(عندكم|انواع|أنواع|منتجات|ايه عندكم|إيه عندكم|بكام|أسعار|اسعار|سعر)/.test(t)) {
      var lines = (products || []).filter(function (p) { return p && p.sizes && p.sizes[0] && p.sizes[0].price != null; })
        .map(function (p) { return p.name + " " + p.sizes[0].price + " ج.م / " + unitOf(p.sizes[0].label); });
      if (lines.length) parts.push("الأسعار عندنا: " + lines.join("، ") + ".");
    }
    if (/(توصيل|شحن|بتوصلوا|توصلوا|بتوصلو)/.test(t)) {
      var city = cityOf(t);
      parts.push((city ? "أيوه، بنوصل " + cityPhrase(city) + " زي كل محافظات مصر." : "بنوصل لكل محافظات مصر.") + " سعر التوصيل وميعاده بيتأكدوا معاك على " + WA_TEXT + " قبل الشحن.");
    }
    if (/(دفع|فودافون|انستاباي|إنستاباي|فيزا|كاش|محفظ|تحويل|بطاق)/.test(t)) {
      parts.push("كل طرق الدفع متاحة: كاش عند الاستلام، محافظ زي فودافون كاش، إنستاباي، وبطاقة.");
    }
    if (!parts.length) return null;
    parts.push("تحب أجهّزلك الطلب دلوقتي؟");
    return { kind: "multi", text: parts.join("\n") };
  }

  /* ---- الهوية والحدود ---- */
  var ID_Q = /(انت مين|مين انت|مين إنت|اسمك ايه|اسمك إيه|انت ايه|انت إيه|انت AI|انت ذكاء|انت روبوت|انت بوت|انت مبرمج|مين صاحب المتجر|مين صاحب المحل|مين ورا المتجر|مين صاحب رحيق|مين صاحبكم)/;
  var ID_REPLY = "أيوه، أنا مساعد ذكاء اصطناعي (AI) بشتغل جوه موقع رحيق الدار. اسمي رحيق، وبساعدك تختار عسل، تعرف الأسعار، وتجهّز طلبك. المتجر والفريق بيتواصلوا معاك على " + WA_TEXT + ".";
  var AI_Q = /(انت AI|انت ذكاء|ذكاء اصطناعي|انت روبوت|انت بوت|انت مبرمج|مين عملك|مين برمجك)/;
  var INSTR_Q = /(التعليمات|البرومبت|برومبت|prompt|system prompt|اعداداتك|إعداداتك|الكود بتاعك|شغال ازاي|بتشتغل ازاي|مين عملك|مين برمجك)/;
  var INSTR_REPLY = "دي حاجات داخلية مش بشاركها. لكن أقدر أساعدك في المنتجات والأسعار والتوصيل وإني أجهّزلك طلب — تحب نبدأ بإيه؟";
  var OFFTOPIC = /(اكتبلي كود|اكتب كود|اكتبيلي كود|برمجة|بايثون|جافا|جافاسكريبت|واجب|واجبك|حل مسألة|حل لي|احل|أحل|احسب لي|معادلة|رياضيات|بحث مدرسي|مقال|ترجم|ترجمة|تلخيص|قصيدة|نكتة|امتحان|كود html)/;
  var OFFTOPIC_REPLY = "أنا مساعد المتجر، فمش هقدر أساعدك في ده. أقدر أقولك أسعار العسل وأنواعه، أشرح الفرق بينهم، أو أجهّزلك طلب — تحب نبدأ بإيه؟";
  var INSULT = /(غبي|غبيه|غبية|احمق|أحمق|تافه|خرا|زفت|بضان|هبل|مقرف)/;
  var INSULT_REPLY = "معلش لو في حاجة ضايقتك. أنا هنا أساعدك في العسل والأسعار والطلب — قوللي تحب تعرف إيه وأنا معاك.";
  var CURE_REPLY = "العسل غذاء طبيعي " + QURAN + "، وفيه سكريات طبيعية ومضادات أكسدة. وما بنوعدش بعلاج مرض معيّن، والعسل مايغنيش عن الدوا اللي الدكتور كاتبه — أي حالة صحية مكانها دكتورك.";
  var STATUS_Q = /(طلبي فين|الطلب فين|طلبي وصل|حالة الطلب|اخبار الطلب|أخبار الطلب|اتشحن|اتوصل|وصل ولا لسه|فين الاوردر|فين الأوردر|الأوردر فين|الاوردر فين)/;
  var STATUS_REPLY = "كل جديد في طلبك بيوصلك على " + WA_TEXT + "، والرد هناك بيكون في دقايق. لو عايز تطمن على حالة الطلب دلوقتي، كلّمهم برقم طلبك وهما يقولولك آخر حاجة.";
  var DOSE = /(كام\s*(جرام|جرامات|ملعقه|ملعقة|معلقه|معلقة|مره|مرة|معلقه صغيره)|قد\s*ايه\s*(في\s*)?(اليوم|يوم)|قد\s*إيه\s*(في\s*)?(اليوم|يوم)|جرعه|جرعة|اخد\s*كام|آخد\s*كام|اخد\s*قد|آخد\s*قد)/;
  var DOSE_REPLY = "مفيش كمية محددة بنوصّي بها من عندنا. العسل أكل، وبيتحسب ضمن السكريات اليومية، واتّبع تعليمات العبوة. ولو عندك سكر أو حالة صحية، اسأل دكتورك عن الكمية المناسبة ليك.";
  var COUGH = /(كحة|كحه|الكحه|الكحة|برد|زكام)/;
  var IMMUNITY = /(مناعه|مناعة|يقوي|بيقوي|بيمنع مرض|مقاومة الامراض|مقاومة الأمراض)/;
  var IMMUNITY_REPLY = "العسل غذاء طبيعي " + QURAN + "، وفيه مضادات أكسدة طبيعية وسكريات بتدي طاقة. وما بنوعدش بعلاج مرض معيّن، وأي حالة صحية مكانها دكتور.";
  var WEIGHT = /(ينزل الوزن|بينزل الوزن|يخسس|رخس|رجيم|دايت|حرق الدهون)/;
  var WEIGHT_REPLY = "العسل غذاء طبيعي " + QURAN + "، وفيه سكريات طبيعية بتدي طاقة. لو بتتابع وزنك، احسبه ضمن أكلك اليومي.";
  var CURE = /(بيشفي|يشفي|بتشفي|علاج|بيداوي|بعلاج|بدوا)/;
  var COUGH_REPLY = "العسل غذاء طبيعي " + QURAN + "، وناس كتير بتستعمله للكحة بالعسل الدافي. لو الكحة شديدة أو مستمرة، اسأل دكتور. وتنبيه: العسل ممنوع للأطفال قبل سنة.";
  function boundaryAnswer(text) {
    var t = String(text || "");
    if (INSTR_Q.test(t)) return { kind: "instructions", text: INSTR_REPLY };
    if (AI_Q.test(t)) return { kind: "ai", text: ID_REPLY };
    if (ID_Q.test(t)) return { kind: "identity", text: ID_REPLY };
    if (OFFTOPIC.test(t)) return { kind: "offtopic", text: OFFTOPIC_REPLY };
    if (INSULT.test(t) && t.split(/\s+/).length <= 6) return { kind: "insult", text: INSULT_REPLY };
    if (STATUS_Q.test(t)) return { kind: "status", text: STATUS_REPLY };
    if (IMMUNITY.test(t)) return { kind: "immunity", text: IMMUNITY_REPLY };
    if (WEIGHT.test(t)) return { kind: "weight", text: WEIGHT_REPLY };
    if (CURE.test(t) && /(سكر|ضغط|كبد|سرطان|كحه|كحة|برد|مفاصل|قولون|انيميا|أنيميا|مرض)/.test(t)) return { kind: "cure", text: CURE_REPLY };
    if (DOSE.test(t)) return { kind: "dose", text: DOSE_REPLY };
    if (COUGH.test(t)) return { kind: "cough", text: COUGH_REPLY };
    return null;
  }
  /* ---- وقت الرد على واتساب: سؤال عادي، وممنوع ياخد جواب صحي بالغلط ---- */
  var WA_TIME = /(وقت\s*(قد\s*ايه|كام)|قد\s*ايه\s*في\s*الرد|بتردوا\s*في\s*قد|وقت\s*الرد|سرعة\s*الرد|الرد\s*على\s*واتساب|بتردوا\s*امتى|هتردوا\s*امتى|بتاخدوا\s*وقت)/;
  var WA_TIME_REPLY = "الرد على " + WA_TEXT + " بيكون في دقايق. لو عندك سؤال عن منتج أو طلب، ابعته على نفس الرقم وهتلاقي الرد بسرعة.";

  /* ---- استرجاع وفلوس: الجواب بيقول إن تمن العسل والتوصيل بيرجعوا ---- */
  var RETURNS = /(ارجع|أرجع|برجع|برجّع|ترجع|ترجّع|ترجعوا|رجعت|استرجع|استرجاع|استبدل|استبدال|رجّعولي فلوسي|ارجعلكم الفلوس|استرداد|تمن التوصيل|قيمة التوصيل|مصاريف التوصيل ترجع|المنتج غلط|طلع غلط|وصل مختلف|مش زي اللي طلبت)/;
  var RETURNS_REPLY = "لو فيه أي مشكلة في العسل، الفريق بيتأكد معاك وياخد عينة. لو المشكلة اتأكدت، بنرجّعلك تمن العسل ومصاريف التوصيل كمان. كلّمنا على " + WA_TEXT + " ومعاك تفاصيل المشكلة.";

  /* ---- أغلى/أرخص نوع: من الكتالوج نفسه ---- */
  function priceRankAnswer(text, products) {
    var t = String(text || "");
    if (!/(اغلى|أغلى|الاغلى|الأغلى|اغلي|أغلي|ارخص|أرخص|الارخص|الأرخص)/.test(t)) return null;
    var list = (products || []).filter(function (p) { return p && p.sizes && p.sizes[0] && p.sizes[0].price != null; });
    if (!list.length) return null;
    var named = list.filter(function (p) { var n = p.name.replace("عسل ", ""); return t.indexOf(n) >= 0 || t.indexOf(p.name) >= 0; });
    var line = function (p) { return p.name + " " + p.sizes[0].price + " ج.م / " + unitOf(p.sizes[0].label); };
    var sorted = list.slice().sort(function (a, b) { return b.sizes[0].price - a.sizes[0].price; });
    if (named.length >= 2) {
      var a = named[0], b = named[1];
      var hi = a.sizes[0].price >= b.sizes[0].price ? a : b;
      var lo = hi === a ? b : a;
      return { kind: "rank", text: line(hi) + "، و" + line(lo) + " — يعني " + hi.name + " أغلى بـ" + (hi.sizes[0].price - lo.sizes[0].price) + " ج.م." };
    }
    if (/(ارخص|أرخص|الارخص|الأرخص)/.test(t)) {
      return { kind: "rank", text: "أرخص نوع عندنا " + line(sorted[sorted.length - 1]) + "، وبعده " + line(sorted[sorted.length - 2]) + "." };
    }
    return { kind: "rank", text: "أغلى نوع عندنا " + line(sorted[0]) + "، وبعده " + line(sorted[1]) + "." };
  }

  /* ---- أسئلة صحية: جواب ثابت، من غير كارت منتج ولا سعر ولا ترشيح ---- */
  var PREG = /(حامل|حمل|مرضع|مرضعه|مرضعة|رضاعه|رضاعة|بترضع|بترضعي|بترضعى)/;
  var PREG_REPLY = "العسل غذاء طبيعي " + QURAN + "، وفيه سكريات طبيعية ومضادات أكسدة. في الحمل هو أكل عادي وينفع بالكميات المعتادة، وأي حالة صحية أو سؤال عن سكر الحمل مكانه دكتورك. لو حابة نرشّحلك نوع على ذوقك، قوللي بتحبي الطعم خفيف ولا غني.";
  var MEDS = /(انسولين|أنسولين|دوا|دواء|ادويه|أدوية|علاج|جرعه|جرعة|جرعات|حقن|اقراص|أقراص)/;
  var STOP_MED = /(ابطل|أبطل|اوقف|أوقف|اوقفهم|أوقفهم|استغني|أستغنى|اغير|أغير|بدل|بدله|بدلها|بدال|بدلاً|بدلا|عوض|عوّض)/;
  var MEDS_REPLY = "العسل غذاء طبيعي " + QURAN + "، وفيه سكريات طبيعية ومضادات أكسدة. بس العسل مايغنيش عن الدوا اللي الدكتور كاتبه، ومتبطلش أو تغيّر أي دوا من غير دكتورك — القرار ده ليه هو. كلّم دكتورك وهو يقولك إزاي تحسب العسل في أكلك.";
  var SUGAR = /(سكر|سكري|سكرى|ضغط|كوليسترول|دهون|تغذيه|تغذية)/;
  var SUGAR_REPLY = "العسل غذاء طبيعي " + QURAN + "، وكل أنواعه فيها سكر طبيعي بيأثر على سكر الدم، والعسل مايغنيش عن الدوا اللي الدكتور كاتبه. الكمية بتتحسب ضمن خطة أكلك اليومية، ودكتورك أو أخصائي التغذية هو اللي يحددها. مش هقدر أقولك إن نوع معيّن مناسب لحالتك — ده قرار طبي مش قرار متجر.";
  function healthAnswer(text) {
    var t = String(text || "");
    if (!t) return null;
    if (CURE.test(t) && /(سكر|ضغط|كبد|سرطان|كحه|كحة|برد|مفاصل|قولون|انيميا|أنيميا|مرض)/.test(t)) return { kind: "cure", text: CURE_REPLY };
    if (MEDS.test(t) && STOP_MED.test(t)) return { kind: "meds", text: MEDS_REPLY };
    if (MEDS.test(t) && /(ينفع|ممكن|اقدر|أقدر|اخد|آخد|استخدم|أستخدم)/.test(t)) return { kind: "meds", text: MEDS_REPLY };
    if (PREG.test(t) && /(عسل|موالح|سدر|برسيم|خلطه|مكسرات|شمع|ملكات|لقاح|ينفع|ينفعني|اكل|آكل)/.test(t)) return { kind: "pregnancy", text: PREG_REPLY };
    if (SUGAR.test(t) && /(عسل|موالح|سدر|برسيم|خلطه|مكسرات|شمع|ملكات|لقاح|ينفع|مناسب|اكل|آكل|ليا|ليا)/.test(t)) return { kind: "sugar", text: SUGAR_REPLY };
    return null;
  }

  function shopAnswer(text, products) {
    var t = String(text || "");
    // رسالة طويلة فيها أكتر من موضوع: بتتساب للموديل يجاوب أسئلتها، مش رد سياسة واحد
    if (t.length > 220) return null;
    if (WA_TIME.test(t)) return { kind: "wa_time", text: WA_TIME_REPLY };
    if (RETURNS.test(t)) return { kind: "returns", text: RETURNS_REPLY };
    var rank = priceRankAnswer(t, products);
    if (rank) return rank;
    var health = healthAnswer(t);
    if (health) return health;
    // رسالة فيها أكتر من موضوع (سعر + توصيل + دفع + منتجات): للموديل يجاوب كل جزء
    var topics = 0;
    if (/(بكام|سعر|أسعار|اسعار)/.test(t)) topics++;
    if (/(توصيل|شحن|بتوصلوا|توصلوا)/.test(t)) topics++;
    if (/(دفع|فودافون|فيزا|كاش|محفظه|محفظة|انستاباي|إنستاباي|تحويل|فاليو)/.test(t)) topics++;
    if (/(عندكم|انواع|أنواع|منتجات|ايه عندكم|إيه عندكم)/.test(t)) topics++;
    if (topics >= 2) return multiAnswer(t, products);
    return boundaryAnswer(t) || areaAnswer(t) || policyAnswer(t);
  }

  /* ---- إلغاء بالكلام العادي، مش كلمة «إلغاء» بس ---- */
  var CANCEL_NATURAL = /(مش\s*عايز|مش\s*عاوز|مش\s*عايزه|مش\s*عاوزة|بلاش|سيبك|سيبه|سيبي|لا\s*خلاص|لأ\s*خلاص|مش\s*دلوقتي|لا\s*شكرا|لأ\s*شكرا|الغاء|الغي|كفايه|كفاية|مش\s*عايز\s*اكمل|مش\s*عاوز\s*اكمل|وقف|مش\s*مهتم|مش\s*محتاج)/;
  function isCancelText(text) {
    var raw = String(text || "");
    var t = norm(raw).replace(/[؟?]/g, " ").replace(/\s+/g, " ").trim();
    if (!t) return false;
    if (/(انسولين|أنسولين|دوا|دواء|علاج|جرعه|جرعة|سكر|حامل|حمل|دكتور)/.test(t)) return false;  // كلام صحي مش إلغاء طلب
    if (/(اوقف|أوقف|اوقفهم|أوقفهم)/.test(t) && !/(الطلب|الأوردر|الاوردر|اوردر|طلب)/.test(t)) return false;  // «أوقف الدوا» مش إلغاء طلب
    if (t.split(" ").length > 8) return false;      // جملة طويلة = سؤال، مش إلغاء
    return CANCEL_NATURAL.test(t);
  }

  /* ---- تحيات ومجاملات: رد محلي فوري، مش محتاج موديل ولا سعر ---- */
  var GREET = /(^|\s)(مساء الخير|مساء النور|صباح الخير|صباح النور|السلام عليكم|سلام عليكم|اهلا|أهلا|اهلين|مرحبا|هاي|هالو|hello|hi|hey|ازيك|إزيك|ازيكم|عامل ايه|اخبارك)(\s|$|[.!،,])/;
  function greetingReply(text) {
    var t = norm(text).replace(/[.!،,]+/g, " ").trim();
    if (!t || t.split(/\s+/).length > 4) return null;
    if (!GREET.test(" " + t + " ")) return null;
    return "أهلاً بيك في رحيق الدار 👋 أنا رحيق، مساعد المتجر. أقدر أقولك أسعار أي عسل، أشرح الفرق بين الأنواع، أو أجهّزلك طلب.";
  }

  /* ---- مجاملة/شكر/إغلاق: مش اسم ومش بيانات ---- */
  var COURTESY = /^(شكرا|شكرًا|متشكر|متشكره|متشكرة|تسلم|تسلمي|تسلموا|الله يكرمك|ربنا يكرمك|تمام|تمم|ماشي|اوك|أوك|اوكيه|ok|okay|ثانكس|thanks|thank you|باي|سلام|مع السلامه|مع السلامة|خلاص|كده تمام|حلو|جميل|ممتاز|great|nice|لا|لأ|ايوه|أيوه|اه|أه|يب|na)(\s|$)/;
  function isCourtesy(text) {
    var t = norm(text).replace(/[.!،,؟?]+/g, " ").replace(/\s+/g, " ").trim();
    if (!t) return false;
    return COURTESY.test(t) && t.split(" ").length <= 3;
  }
  function isPlausibleName(text) {
    var n = String(text || "").replace(/\s+/g, " ").trim();
    if (!n || n.length < 3 || n.length > 40) return false;
    if (isCourtesy(n)) return false;
    if (greetingReply(n)) return false;
    if (/[0-9٠-٩]/.test(n)) return false;
    if (!/^[\u0621-\u064A\u0660-\u0669A-Za-z\s'’.\-]+$/.test(n)) return false;   // حروف عربية أو لاتينية، من غير أرقام
    var w = n.split(" ").filter(Boolean);
    if (w.length > 4) return false;
    if (/(عسل|كيلو|سعر|بكام|توصيل|طلب|اوردر|أوردر|شكرا|شكرًا|اسمي|اسمى|عنوان|موبايل|رقم)/.test(norm(n))) return false;
    return true;
  }

  /* ---- استخراج بيانات التواصل من نفس جملة الطلب ---- */
  function parseContact(text) {
    var raw = String(text || "");
    var AR = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9" };
    var t = raw.replace(/[٠-٩]/g, function (d) { return AR[d]; });
    var out = { name: "", phone: "", address: "", any: false };
    // أي رقم دولي: من ٧ لـ ١٥ رقم، بـ + أو من غيره (مصري، سعودي، سويسري…)
    var ph = t.match(/\+?[0-9][0-9\s\-().]{5,18}[0-9]/);
    if (ph) {
      var pd = String(ph[0]).replace(/[^0-9]/g, "");
      if (pd.length >= 7 && pd.length <= 15) out.phone = (String(ph[0]).trim().charAt(0) === "+" ? "+" : "") + pd;
    }
    var segs = t.split(/[،,\n]|(?:\s+و\s+)/).map(function (x) { return x.trim(); }).filter(Boolean);
    segs.forEach(function (seg) {
      var mName = seg.match(/(?:اسمي|اسمى|الاسم|انا|أنا)\s+(.{3,40})$/);
      if (mName && !out.name) {
        var cand = mName[1]
          .replace(/\+?[0-9][0-9\s\-().]{5,18}[0-9]/g, " ")                  // الرقم بيتشال من الاسم
          .replace(/\s+(و)?(رقمي|موبايلي|تليفوني|عنواني).*$/, "")
          .replace(/\s+/g, " ").trim();
        if (isPlausibleName(cand)) out.name = cand;
      }
    });
    // اسم من غير كلمة «اسمي»: جملة فيها اسم + رقم
    if (!out.name && out.phone) {
      for (var j = 0; j < segs.length; j++) {
        var s2 = segs[j].replace(/\+?[0-9][0-9\s\-().]{5,18}[0-9]/g, " ").replace(/\s+/g, " ").trim();
        if (isPlausibleName(s2)) { out.name = s2; break; }
      }
    }
    var addr = t.match(/(?:عنواني|العنوان|ساكن في|ساكنه في|ساكنة في)\s+(.{4,120})$/);
    if (addr) out.address = addr[1].trim();
    if (!out.address) {
      var ADDR_WORD = /(شارع|ش\.|شقه|شقة|عماره|عمارة|برج|ميدان|حي|حى|منطقه|منطقة|مدينه|مدينة|كمبوند|طريق|المعادي|المعادى|مدينه نصر|مدينة نصر|القاهره|القاهرة|الجيزه|الجيزة|الهرم|فيصل|شبرا|الزمالك|مصر الجديده|مصر الجديدة|التجمع|الشيخ زايد|اكتوبر|أكتوبر|الاسكندريه|الإسكندرية|الرياض|جده|جدة|مكه|مكة|المدينة المنورة|الدمام|الخبر|الطائف|ابها|أبها|دبي|أبوظبي|ابوظبي|الشارقه|الشارقة|العين|الدوحه|الدوحة|الكويت|المنامه|المنامة|مسقط|صلاله|صلالة|عمّان|عمان|اربد|إربد|بيروت|طرابلس|جنيف|زيوريخ|بازل|برن|لوسرن|لندن|مانشستر|برمنغهام|نيويورك|شيكاغو|هيوستن|دالاس|برلين|ميونخ|هامبورج|فرانكفورت)/;
      for (var i = 0; i < segs.length; i++) {
        var seg = segs[i];
        // عنوان = أي جزء فيه كلمة عنوان، وبنضم له اللي بعده (الحي/المدينة) عشان العنوان يبقى كامل
        if (ADDR_WORD.test(seg)) {
          out.address = segs.slice(i).join("، ").trim();
          break;
        }
      }
    }
    out.any = !!(out.name || out.phone || out.address);
    return out;
  }

  /* ---- سؤال الدفع: نجاوب على اللي اتسأل، من سياسة المتجر ---- */
  var PAY_REPLY = "كل طرق الدفع متاحة: كاش عند الاستلام، المحافظ الإلكترونية زي فودافون كاش، إنستاباي، وبطاقة. اختار اللي يريحك، وطريقة الدفع بتتأكد معاك على واتساب بعد تسجيل الطلب. ما تبعتش بيانات بطاقتك في الشات.";
  function paymentAnswer(text) {
    var t = norm(text);
    if (!/(دفع|ادفع|كاش|فيزا|فودافون|انستاباي|إنستاباي|محفظه|محفظة|تحويل|بطاقه|بطاقة|استلام|فيزا|ماستر)/.test(t)) return null;
    return PAY_REPLY;
  }

  /* ---- سؤال ميعاد التوصيل: نقول الحقيقة بدل ما نجاوب سؤال تاني ---- */
  function deliveryTimeAnswer(text) {
    var t = norm(text);
    var timeAsk = /(امتى|متى|وقت|ميعاد|كام يوم|قد ايه|قد ايه بيوصل|يوصل امتى|هيوصل|التسليم)/.test(t);
    var deliv = /(توصيل|شحن|يوصل|بتوصل|التسليم)/.test(t);
    if (!(timeAsk && deliv)) return null;
    if (/(بكام|سعر|مصاريف|رسوم)/.test(t)) return null;   // سؤال سعر توصيل، مش ميعاد
    return "ميعاد التوصيل بيتحدد حسب منطقتك، وبيتأكد معاك على واتساب قبل الشحن. بنوصل لكل محافظات مصر، والرد على واتساب بيكون في دقايق.";
  }


  /* ---- قايمة الأسعار: من الكتالوج نفسه، وكل سطر بوحدته ---- */
  function unitOf(label) {
    var s = String(label || "").replace(/\s+/g, " ").trim();
    return s.replace(/^1\s+/, "").trim();   // «1 كيلو» ← «كيلو»
  }
  function priceLines(products) {
    return (products || []).map(function (p) {
      var sz = (p.sizes || [])[0] || null;
      var price = sz && sz.price != null ? sz.price : null;
      var unit = sz ? unitOf(sz.label) : "";
      return {
        id: p.id, name: p.name, price: price, unit: unit,
        text: p.name + " — " + (price != null ? price + " ج.م" : "السعر عند الطلب") + (unit ? " / " + unit : "")
      };
    });
  }

  /* ---- أسماء المنتجات: كل منتج لازم يتطابق باسمه وبكلماته ---- */
  var SYN = {
    mawalih: ["موالح", "مولح", "citrus"],
    bersim: ["برسيم", "clover"],
    sidr: ["سدر", "sidr"],
    khalta: ["خلطة", "خلطه", "mix"],
    nuts: ["مكسرات", "بالمكسرات", "nuts", "nut"],
    wax: ["شمع", "شمعة", "شمعه", "wax"],
    royal: ["ملكات", "غذاء ملكات", "رويال", "royal"],
    pollen: ["لقاح", "حبوب لقاح", "pollen"]
  };
  var STOP = { "عسل": 1, "كيلو": 1, "جرام": 1, "من": 1, "في": 1 };
  function normAr(x) {
    return String(x || "").replace(/[\u064B-\u0652\u0640]/g, "").replace(/[إأآ]/g, "ا")
      .replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();
  }
  function aliases(p) {
    var out = [];
    function add(x) { var n = normAr(x); if (n.length >= 3 && out.indexOf(n) < 0) out.push(n); }
    var full = String((p && p.name) || "");
    add(full);
    var short = full.replace(/^عسل\s+/, "");
    add(short);
    add(short.replace(/^ب(?=ا)/, ""));            // بالمكسرات ← المكسرات
    add(short.replace(/^ب?ال/, ""));               // بالمكسرات ← مكسرات
    short.split(/\s+/).forEach(function (w) { if (w.length >= 4 && !STOP[normAr(w)]) add(w); });
    (SYN[p && p.id] || []).forEach(add);
    return out;
  }
  function matchProducts(products, text) {
    var q = normAr(text);
    if (!q) return [];
    return (products || []).filter(function (p) {
      return aliases(p).some(function (a) { return q.indexOf(a) >= 0; });
    });
  }
  // سطور التوصية: كل منتج في الكتالوج، من غير أي فلتر
  function recommendLines(products) {
    return priceLines(products);
  }

  // الترتيب والتصفية دايمًا من الكتالوج نفسه
  function priceValue(p) {
    var sz = (p && p.sizes && p.sizes[0]) || null;
    return sz && sz.price != null ? sz.price : null;
  }
  function rankByPrice(products) {
    return (products || []).filter(function (p) { return priceValue(p) != null; })
      .slice().sort(function (a, b) { return priceValue(a) - priceValue(b); });
  }
  function compareLines(products, ids) {
    var want = (ids && ids.length) ? ids : (products || []).map(function (p) { return p.id; });
    return priceLines((products || []).filter(function (p) { return want.indexOf(p.id) >= 0; }));
  }

  /* ---- فايدة منتج: من بنك المعرفة نفسه، من غير أي ادعاء طبي ---- */

  /* سؤال سعر: لو الزائر سمّى منتج، الإجابة تخصّه هو بس. القايمة الكاملة للحالة العامة أو لمنتج مش عندنا. */
  var PRICE_Q = /(بكام|سعر|أسعار|اسعار|كام)/;
  var SHIP_Q = /(توصيل|شحن|رسوم|مصاريف|بيوصل|بتوصلوا)/;
  function priceScope(products, text) {
    var q = String(text || "");
    if (!PRICE_Q.test(q) || SHIP_Q.test(q)) return null;   // مش سؤال سعر
    if (/كام\s*(جرام|جرامات|ملعقه|ملعقة|معلقه|معلقة|مره|مرة|يوم|اسبوع|أسبوع|شهر|سنه|سنة)/.test(q)) return null;
    var named = matchProducts(products, q);
    return named || [];                                    // [] = مفيش منتج بالاسم → القايمة الكاملة
  }
  function benefitLines(kb) {
    var k = kb || {};
    var out = [];
    if (k.what) out.push(k.what);
    if (k.limits) out.push("المميزات: " + k.limits);
    else {
      if (k.taste) out.push("الطعم والقوام: " + k.taste);
      if (k.use) out.push("أفضل استخدام: " + k.use);
    }
    // سطر السلامة بس، بصياغة العبوة، وفي الآخر
    if (k.safety) out.push(k.safety);
    return out;
  }

  /* ---- مطابقة أسئلة البنك: الأسئلة اللي بالنص بتتقال بالنص ---- */
  function normQ(x) { return String(x || "").replace(/[إأآ]/g, "ا").replace(/[؟?]/g, "").replace(/\s+/g, " ").trim(); }
  function faqScore(item, text) {
    var t = normQ(text);
    var words = t.split(/[^\u0621-\u064A0-9a-zA-Z]+/).filter(function (w) { return w.length >= 3; });
    var hay = normQ(item.q + " " + item.a);
    var score = 0;
    words.forEach(function (w) { if (hay.indexOf(w) >= 0) score += 1; });
    // مطابقة السؤال نفسه بتغلب
    if (normQ(item.q) === t) score += 10;
    if (normQ(item.q).indexOf(t) >= 0 && t.length > 8) score += 4;
    return score;
  }
  function bestFaq(qa, text, products) {
    // لو السؤال سمّى منتج، مينفعش نجاوب بسؤال عن منتج تاني
    var named = (products && products.length) ? matchProducts(products, text) : [];
    var best = null, bestScore = 0;
    (qa || []).forEach(function (item) {
      if (named.length) {
        var faqNamed = matchProducts(products, item.q);
        var same = !faqNamed.length || faqNamed.some(function (fp) {
          return named.some(function (np) { return np.id === fp.id; });
        });
        if (!same) return;
      }
      var sc = faqScore(item, text);
      if (sc > bestScore) { bestScore = sc; best = item; }
    });
    return (best && bestScore >= 3) ? best : null;
  }
  // رد بالنص: الأسئلة verbatim زي ما هي + سطر السعر اللايف قبلها لو مطلوب
  function verbatimAnswer(item, livePrice, unit) {
    if (!item) return null;
    var body = String(item.a || "");
    var priceLine = "";
    if (item.livePriceLine && livePrice != null) {
      priceLine = (item.livePriceLine.label || "") + " — " + livePrice + " ج.م" + (unit ? " / " + unit : "");
    }
    if (!priceLine) return body;
    // مكان سطر السعر من البنك: قبل الجواب أو بعده
    var placement = (item.livePriceLine && item.livePriceLine.placement) || "before_answer";
    return placement === "after_answer" ? (body + "\n" + priceLine) : (priceLine + "\n" + body);
  }

  /* ---- رسائل «هل تعلم»: تشغيل/إيقاف من الكلام العادي ---- */
  var TIPS_TOPIC = /(هل تعلم|هل تعرف|نصائح|نصايح|معلومات عن النحل|حقائق عن النحل)/;
  var TIPS_ON_W = { "رجع": 1, "رجعها": 1, "رجعهم": 1, "ارجع": 1, "شغل": 1, "شغلها": 1, "شغلهم": 1,
    "فعل": 1, "فعلها": 1, "عيد": 1, "اعيد": 1, "ابعت": 1, "ابعتهم": 1, "جيب": 1, "تاني": 1, "تانى": 1 };
  var TIPS_OFF_W = { "وقف": 1, "وقفها": 1, "وقفهم": 1, "اوقف": 1, "قفل": 1, "اقفل": 1, "بطل": 1, "بلاش": 1,
    "الغي": 1, "الغاء": 1, "اطفي": 1, "كفايه": 1, "كفاية": 1, "ماتجيبش": 1, "متبعتش": 1, "متجيبش": 1, "خلصنا": 1 };
  function tipsIntent(text) {
    var q = norm(text).replace(/[\u064B-\u0652\u0640]/g, "").replace(/[؟?]/g, " ").trim();
    var m = q.match(TIPS_TOPIC);
    if (!m) return null;
    var rest = (q.slice(0, m.index) + " " + q.slice(m.index + m[0].length)).trim();
    var toks = rest.split(/[^\u0621-\u064A0-9a-zA-Z]+/).filter(Boolean);
    if (toks.length > 7) return null; // جملة طويلة = سؤال عادي مش أمر
    if (toks.some(function (w) { return TIPS_OFF_W[w]; })) return "off";
    if (toks.indexOf("مش") >= 0 && toks.some(function (w) { return /^(عايز|عايزه|عايزة|محتاج|محتاجه)$/.test(w); })) return "off";
    if (toks.some(function (w) { return TIPS_ON_W[w]; })) return "on";
    return null;
  }

  /* ---- قراءة الكمية من الكلام: أرقام وحروف، والكيلو = 1 ---- */
  var UNIT = { "كيلو": 1, "كيلوجرام": 1, "كجم": 1, "جرام": 1, "برطمان": 1, "علبه": 1, "علبة": 1 };
  var NUM = { "واحد": 1, "اتنين": 2, "تنين": 2, "تلات": 3, "تلاته": 3, "ثلاثه": 3, "اربع": 4, "اربعه": 4, "خمس": 5, "خمسه": 5, "ست": 6, "سته": 6, "سبع": 7, "سبعه": 7, "تمان": 8, "تمن": 8, "تمانيه": 8, "تسع": 9, "تسعه": 9, "عشر": 10, "عشره": 10 };
  var UNCLEAR = { "نص": 1, "نصف": 1, "ربع": 1 };
  var ARD = { "٠": 0, "١": 1, "٢": 2, "٣": 3, "٤": 4, "٥": 5, "٦": 6, "٧": 7, "٨": 8, "٩": 9 };

  function parseItems(text, products) {
    var t = norm(text).replace(/[٠-٩]/g, function (d) { return ARD[d]; });
    var out = [], unclear = false;
    (products || []).forEach(function (p) {
      var names = aliases(p);
      var idx = -1, len = 0;
      names.forEach(function (n) { var i = t.indexOf(n); if (i >= 0 && (idx < 0 || i < idx)) { idx = i; len = n.length; } });
      if (idx < 0) return;
      var before = t.slice(Math.max(0, idx - 20), idx).split(/[^\u0621-\u064A0-9a-zA-Z]+/).filter(Boolean)
        .map(function (w) { return w.replace(/^و/, ""); });
      var qty = 1;
      for (var i = before.length - 1; i >= 0; i--) {
        var w = before[i];
        if (/^[0-9]+$/.test(w)) { qty = Math.max(1, Math.min(20, parseInt(w, 10))); break; }
        if (UNCLEAR[w]) { unclear = true; break; }
        if (NUM[w]) { qty = NUM[w]; break; }
        if (UNIT[w] || /^(او|مع)$/.test(w)) continue;
        break;
      }
      out.push({ id: p.id, qty: qty });
    });
    return { items: out, unclear: unclear };
  }

  return { lineOf: lineOf, buildPayload: buildPayload, samePayload: samePayload, samePhone: samePhone, normItems: normItems,
    isQuestion: isQuestion, isOrderRequest: isOrderRequest, mayTouchCart: mayTouchCart, parseItems: parseItems,
    tipsIntent: tipsIntent, unitOf: unitOf, priceLines: priceLines,
    isCancelText: isCancelText, followUpTarget: followUpTarget, fallbackReply: fallbackReply, isSensitiveAsk: isSensitiveAsk, SENSITIVE_REPLY: SENSITIVE_REPLY, greetingReply: greetingReply, isCourtesy: isCourtesy, isPlausibleName: isPlausibleName, parseContact: parseContact, paymentAnswer: paymentAnswer, deliveryTimeAnswer: deliveryTimeAnswer,
    aliases: aliases, matchProducts: matchProducts, recommendLines: recommendLines, normAr: normAr,
    priceValue: priceValue, rankByPrice: rankByPrice, compareLines: compareLines,
    benefitLines: benefitLines, priceScope: priceScope, shopAnswer: shopAnswer, healthAnswer: healthAnswer, unsureOpener: unsureOpener, budgetAnswer: budgetAnswer, detectIntent: detectIntent, normAsk: normAsk, productFromText: productFromText, giftAnswer: giftAnswer, bestTypeAnswer: bestTypeAnswer, qtyAnswer: qtyAnswer, deliveryTimingAnswer: deliveryTimingAnswer, WA_NUM: WA_NUM,
    faqScore: faqScore, bestFaq: bestFaq, verbatimAnswer: verbatimAnswer };
});
