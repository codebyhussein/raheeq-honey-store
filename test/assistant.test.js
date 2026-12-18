"use strict";
// الاختبار المطلوب: اللي الزائر شافه وأكده = بالظبط اللي بيتبعت، بنود وكميات وإجمالي.
const test = require("node:test");
const assert = require("node:assert");
const { buildPayload, samePayload, normItems } = require("../public/assistant-order.js");

const PRODUCTS = [
  { id: "mawalih", name: "عسل موالح", sizes: [{ label: "1 كيلو", price: 200 }] },
  { id: "bersim", name: "عسل برسيم", sizes: [{ label: "1 كيلو", price: 150 }] },
  { id: "nuts", name: "عسل بالمكسرات", sizes: [{ label: "1 كيلو", price: null }] },
];

test("طلبية منتجين بكميتين: الملخص المعروض = البودي المتبعت", () => {
  const cart = [
    { id: "mawalih", size: "1 كيلو", qty: 2 },
    { id: "bersim", size: "1 كيلو", qty: 2 },
  ];
  const confirmed = buildPayload(PRODUCTS, cart, { name: "محمد سيد", phone: "01012345678", address: "مدينة نصر، القاهرة" });
  // السطور المعروضة
  assert.deepStrictEqual(confirmed.lines.map(l => [l.id, l.size, l.qty, l.unit, l.line]), [
    ["mawalih", "1 كيلو", 2, 200, 400],
    ["bersim", "1 كيلو", 2, 150, 300],
  ]);
  assert.strictEqual(confirmed.total, 700);
  // نفس البودي اللي بيتبعت للسيرفر
  const outgoing = { name: "محمد سيد", phone: "01012345678", address: "مدينة نصر، القاهرة", items: confirmed.items };
  assert.ok(samePayload(confirmed, outgoing));
  assert.deepStrictEqual(confirmed.items, [
    { id: "mawalih", size: "1 كيلو", qty: 2 },
    { id: "bersim", size: "1 كيلو", qty: 2 },
  ]);
});

test("أي فرق في الكمية أو الصنف بين المعروض والمتبعت بيترفض", () => {
  const cart = [{ id: "mawalih", size: "1 كيلو", qty: 1 }, { id: "bersim", size: "1 كيلو", qty: 1 }];
  const confirmed = buildPayload(PRODUCTS, cart, { name: "أ", phone: "01012345678", address: "ب" });
  const bigger = { name: "أ", phone: "01012345678", address: "ب", items: [{ id: "mawalih", size: "1 كيلو", qty: 2 }, { id: "bersim", size: "1 كيلو", qty: 2 }] };
  assert.strictEqual(samePayload(confirmed, bigger), false);
  const renamed = { name: "أ", phone: "01012345678", address: "ب", items: [{ id: "mawalih", size: "1 كيلو", qty: 1 }] };
  assert.strictEqual(samePayload(confirmed, renamed), false);
  const same = { name: "أ", phone: "01012345678", address: "ب", items: [{ id: "bersim", size: "1 كيلو", qty: 1 }, { id: "mawalih", size: "1 كيلو", qty: 1 }] };
  assert.strictEqual(samePayload(confirmed, same), true); // الترتيب مش مهم
});

test("منتج سعره عند الطلب بيتحوّل لاستفسار من غير سعر", () => {
  const p = buildPayload(PRODUCTS, [{ id: "nuts", size: "1 كيلو", qty: 1 }, { id: "mawalih", size: "1 كيلو", qty: 1 }], {});
  assert.strictEqual(p.needsPricing, true);
  assert.strictEqual(p.total, 200);
  assert.deepStrictEqual(p.items, [{ id: "nuts", qty: 1, inquiry: true }, { id: "mawalih", size: "1 كيلو", qty: 1 }]);
});

test("سلة فاضية = مفيش بودي", () => {
  const p = buildPayload(PRODUCTS, [], { name: "أ", phone: "01012345678", address: "ب" });
  assert.strictEqual(p.items.length, 0);
  assert.strictEqual(p.total, 0);
  assert.deepStrictEqual(normItems(p.items), []);
});

// كل أسئلة بنك المعرفة: ولا واحدة منها تلمس السلة، حتى لو الموديل قال intent=order
test("كل أسئلة البنك ما بتغيّرش السلة أبدًا", () => {
  const bank = require("../data/knowledge-bank.json");
  const { mayTouchCart } = require("../public/assistant-order.js");
  assert.ok(bank.faqs.length >= 30);
  const offenders = bank.faqs.filter(f => mayTouchCart("order", f.question)).map(f => f.id);
  assert.deepStrictEqual(offenders, []);
  // سؤال مقارنة صريح فيه أسماء منتجات: برضه ممنوع
  assert.strictEqual(mayTouchCart("order", "إيه الفرق ما بين الموالح والبرسيم؟"), false);
  assert.strictEqual(mayTouchCart("order", "عندكم سدر؟"), false);
  assert.strictEqual(mayTouchCart("order", "بكام الموالح"), false);
  // والطلب الصريح مسموح
  assert.strictEqual(mayTouchCart("order", "عايز موالح وبرسيم"), true);
  assert.strictEqual(mayTouchCart("order", "ضيف ٢ كيلو موالح"), true);
});

test("قراءة الكميات من الكلام (أرقام وحروف والكيلو=1)", () => {
  const { parseItems } = require("../public/assistant-order.js");
  const P = [{ id: "mawalih", name: "عسل موالح" }, { id: "bersim", name: "عسل برسيم" }, { id: "sidr", name: "عسل سدر" }];
  assert.deepStrictEqual(parseItems("ضيف ٢ كيلو موالح وكيلو برسيم", P), { items: [{ id: "mawalih", qty: 2 }, { id: "bersim", qty: 1 }], unclear: false });
  assert.deepStrictEqual(parseItems("عايز 3 موالح واتنين برسيم", P).items, [{ id: "mawalih", qty: 3 }, { id: "bersim", qty: 2 }]);
  assert.strictEqual(parseItems("هات نص كيلو سدر", P).unclear, true); // كمية مش واضحة = نسأل الأول
});

test("رسائل هل تعلم: التشغيل والإيقاف من الكلام العادي", () => {
  const { tipsIntent } = require("../public/assistant-order.js");
  // طلب الإرجاع بعد الإيقاف
  assert.strictEqual(tipsIntent("رجّع رسائل هل تعلم"), "on");
  assert.strictEqual(tipsIntent("شغل رسائل هل تعلم تاني"), "on");
  assert.strictEqual(tipsIntent("عايز رسائل هل تعلم تاني"), "on");
  assert.strictEqual(tipsIntent("فعّل النصائح"), "on");
  // الإيقاف
  assert.strictEqual(tipsIntent("وقف رسائل هل تعلم"), "off");
  assert.strictEqual(tipsIntent("بلاش نصائح"), "off");
  assert.strictEqual(tipsIntent("مش عايز رسائل هل تعلم"), "off");
  // مش رسائل هل تعلم: مايتلخبطش مع طلب أو سؤال عادي
  assert.strictEqual(tipsIntent("عايز أطلب كيلو موالح"), null);
  assert.strictEqual(tipsIntent("بكام عسل السدر؟"), null);
  assert.strictEqual(tipsIntent("هل تعلمون بتبعتوا القاهرة؟"), null);
});

test("قايمة الأسعار: كل منتج في الكتالوج، وكل سطر بوحدته", () => {
  const { priceLines } = require("../public/assistant-order.js");
  const { PRODUCTS } = require("../lib/knowledge");
  const products = PRODUCTS.map(c => ({
    id: c.id, name: c.name,
    sizes: [{ label: c.pack, price: c.snapshotPrice }],
  }));
  const lines = priceLines(products);
  // نفس عدد منتجات الكتالوج بالظبط
  assert.strictEqual(lines.length, products.length);
  assert.strictEqual(lines.length, 8);
  // كل اسم في الكتالوج موجود
  products.forEach(c => {
    assert.ok(lines.some(l => l.name === c.name), "ناقص: " + c.name);
  });
  // كل سطر فيه وحدة، ومفيش رقم عريان
  lines.forEach(l => {
    assert.ok(l.unit && l.unit.length > 0, "من غير وحدة: " + l.name);
    assert.match(l.text, /ج\.م \/ /);
  });
  // الشكل المطلوب بالظبط
  const byName = Object.fromEntries(lines.map(l => [l.name, l.text]));
  assert.strictEqual(byName["عسل موالح"], "عسل موالح — 200 ج.م / كيلو");
  assert.strictEqual(byName["غذاء ملكات"], "غذاء ملكات — 70 ج.م / 5 جرام");
  assert.strictEqual(byName["حبوب لقاح فرط"], "حبوب لقاح فرط — 200 ج.م / ربع كيلو");
  assert.strictEqual(byName["عسل بالمكسرات"], "عسل بالمكسرات — 280 ج.م / كيلو");
});

test("كل منتج في الكتالوج بيوصله المساعد: بالاسم وبكلماته", () => {
  const { matchProducts, aliases, priceLines, recommendLines } = require("../public/assistant-order.js");
  const { PRODUCTS } = require("../lib/knowledge");
  const products = PRODUCTS.map(c => ({
    id: c.id, name: c.name,
    sizes: [{ label: c.pack, price: c.snapshotPrice }],
  }));
  // كل منتج: اسمه الكامل، والاسم من غير «عسل»، وكل كلمة من كلماته بتوصله
  for (const p of products) {
    assert.ok(aliases(p).length > 0, "من غير أسماء: " + p.name);
    for (const a of aliases(p)) {
      const hit = matchProducts(products, a).map(x => x.id);
      assert.ok(hit.includes(p.id), "الكلمة «" + a + "» مش بتوصل لـ " + p.name);
    }
  }
  // الصيغ اللي الزوار بيكتبوها فعلاً
  const cases = {
    "مكسرات": "nuts", "بكام المكسرات": "nuts", "عايز عسل بالمكسرات": "nuts",
    "عسل موالح": "mawalih", "برسيم": "bersim", "سدر": "sidr", "خلطة": "khalta",
    "شمعة عسل": "wax", "شمع": "wax", "غذاء ملكات": "royal", "حبوب لقاح": "pollen",
  };
  for (const [q, id] of Object.entries(cases)) {
    assert.ok(matchProducts(products, q).map(x => x.id).includes(id), "«" + q + "» مش بتوصل لـ " + id);
  }
  // كل المسارات اللي بتعرض قايمة كاملة: الكتالوج كله موجود
  for (const lines of [priceLines(products), recommendLines(products)]) {
    assert.strictEqual(lines.length, products.length);
    for (const p of products) assert.ok(lines.some(l => l.id === p.id), "ناقص: " + p.name);
  }
});

test("مفيش منتج مستبعد بالكود في واجهة المساعد", () => {
  const fs = require("fs");
  const src = fs.readFileSync(__dirname + "/../public/assistant.js", "utf8");
  // ممنوع أي استبعاد مكتوب بالمعرّف أو أي قص للقايمة
  assert.ok(!/id\s*!==\s*"/.test(src), "فيه استبعاد منتج بالمعرّف في assistant.js");
  assert.ok(!/\.slice\(0,\s*8\)/.test(src), "فيه قص للكتالوج في assistant.js");
});

test("الترتيب والمقارنة من الكتالوج: كل منتج، وترتيب صح", () => {
  const { rankByPrice, compareLines } = require("../public/assistant-order.js");
  const { PRODUCTS } = require("../lib/knowledge");
  const products = PRODUCTS.map(c => ({ id: c.id, name: c.name, sizes: [{ label: c.pack, price: c.snapshotPrice }] }));

  // «إيه أرخص عسل؟» لازم يشمل كل المنتجات، مرتبة تصاعديًا
  const ranked = rankByPrice(products);
  assert.strictEqual(ranked.length, products.length, "الترتيب ناقص منتجات");
  const prices = ranked.map(p => p.sizes[0].price);
  for (let i = 1; i < prices.length; i++) assert.ok(prices[i] >= prices[i - 1], "الترتيب مش تصاعدي");
  const idx = id => ranked.findIndex(p => p.id === id);
  assert.ok(idx("wax") < idx("sidr"), "شمع 200 لازم يسبق سدر 800");
  assert.ok(idx("nuts") < idx("sidr"), "مكسرات 280 لازم يسبق سدر 800");
  assert.ok(idx("bersim") === 1 || idx("royal") === 0, "الأرخص لازم يكون أول واحد");

  // «قارن بين الموالح والمكسرات»: الطرفين بالظبط، مفيش زيادة ولا نقصان
  const cmp = compareLines(products, ["mawalih", "nuts"]);
  assert.strictEqual(cmp.length, 2);
  assert.deepStrictEqual(cmp.map(l => l.id).sort(), ["mawalih", "nuts"]);
  // ومن غير أسماء: الكتالوج كله
  assert.strictEqual(compareLines(products).length, products.length);
});

test("فوايد المنتجات: بالنص من بنك المعرفة، وكل الثمانية", () => {
  const { bestFaq, verbatimAnswer } = require("../public/assistant-order.js");
  const { QA } = require("../lib/knowledge");
  const verb = QA.filter(q => q.mode === "verbatim");
  assert.strictEqual(verb.length, 8, "لازم فايدة بالنص لكل منتج");
  for (const item of verb) {
    const hit = bestFaq(QA, item.q);
    assert.ok(hit, "مفيش مطابقة للسؤال: " + item.q);
    assert.strictEqual(hit.id, item.id, "«" + item.q + "» راح لـ " + hit.id);
    assert.strictEqual(verbatimAnswer(hit, null), item.a, "النص اتغيّر: " + item.id);
  }
  // سطر السعر اللايف بيتحط في المكان اللي البنك بيحدده (المكسرات: بعد الجواب)
  const nut = QA.find(q => q.id === "Q38");
  assert.strictEqual(nut.livePriceLine.placement, "after_answer");
  const out = verbatimAnswer(nut, 280, "كيلو");
  assert.ok(out.startsWith(nut.a), out.slice(0, 60));
  assert.ok(out.endsWith("عسل بالمكسرات — 280 ج.م / كيلو"), out.slice(-60));
  // ومفيش أرقام أسعار قديمة جوه نص الفايدة
  verb.forEach(q => {
    assert.ok(!/ج\.م/.test(q.a), "نص فيه سعر جوّه: " + q.id);
  });
});

test("سطر المصدر مش بيوصل للعميل: أي مصدر أو «نسخة المعاينة» بيتشال من الرد", () => {
  const { stripInternal, QA } = require("../lib/knowledge");
  const leaked = "المصدر: رحيق الدار: الكتالوج في نسخة المعاينة، رحيق الدار: الكتالوج المباشر المتجر";
  assert.strictEqual(stripInternal(leaked), "");
  assert.strictEqual(stripInternal("دي حبيبات لقاح.\n" + leaked), "دي حبيبات لقاح.");
  assert.strictEqual(stripInternal("دي حبيبات لقاح.\nالمصدر: FAO"), "دي حبيبات لقاح.");
  // التنضيف ما بيضيفش حاجة، وبيشيل أي جملة فيها شك داخلي
  for (const q of QA) {
    const out = stripInternal(q.a);
    assert.ok(out.length <= q.a.length, q.id);
    assert.ok(!/مش مؤكد|غير مؤكد|مش منشور|مش معروف|مش موضح|مش مذكور|مش موصوف|محتاج تأكيد/.test(out), "شك داخلي في " + q.id);
  }
});

test("الرد للعميل بيتنضّف من المصادر في السيرفر وفي الواجهة", () => {
  const fs = require("fs");
  const api = fs.readFileSync(require("path").join(__dirname, "../api/assistant.js"), "utf8");
  const client = fs.readFileSync(require("path").join(__dirname, "../public/assistant.js"), "utf8");
  // السيرفر: الرد بيعدّي على scrubReply اللي بينضّف المصادر
  assert.match(api, /reply = scrubReply\(reply, cat\)/);
  assert.match(api, /function scrubReply[\s\S]{0,200}stripInternal/);
  // الواجهة: مفيش أي سطر «المصدر:» ولا صندوق مصادر بيتبني
  assert.strictEqual(/["']المصدر: /.test(client), false);
  assert.strictEqual(/el\("div", "rk-src"\)|el\("a", "rk-src"/.test(client), false);
  assert.match(client, /function bot\(text\) \{\s*\n\s*var w = push\(noStoreNumber\(stripInternal/);
  // ومفيش رقم للمتجر بيتعرض في الشات من أي مصدر
  assert.match(client, /function noStoreNumber/);
  assert.strictEqual(/bot\(j\.reply, j\.sources\)/.test(client), false);
});

test("سؤال سعر على منتج بالاسم: الإجابة تخصّه هو، والقايمة الكاملة للحالة العامة بس", () => {
  const { priceScope } = require("../public/assistant-order.js");
  const { PRODUCTS } = require("../lib/knowledge");
  const ps = PRODUCTS.map(c => ({ id: c.id, name: c.name, sizes: [{ label: c.pack, price: c.snapshotPrice }] }));
  const one = q => (priceScope(ps, q) || []).map(p => p.id);
  // منتج بالاسم = منتج واحد بس
  assert.deepStrictEqual(one("العسل بالمكسرات بكام؟ وأنواع المكسرات إيه؟"), ["nuts"]);
  assert.deepStrictEqual(one("إيه العسل اللي فيه مكسرات وسعره كام؟"), ["nuts"]);
  assert.deepStrictEqual(one("بكام عسل السدر؟"), ["sidr"]);
  assert.deepStrictEqual(one("عسل المكسرات بكام"), ["nuts"]);
  // سؤال عام = القايمة الكاملة
  assert.deepStrictEqual(one("بكام الأسعار؟"), []);
  assert.deepStrictEqual(one("الأسعار كام"), []);
  // منتج مش عندنا = القايمة الكاملة، مش اختراع
  assert.deepStrictEqual(one("بكام عسل الليمون؟"), []);
  // مش سؤال سعر أصلاً = null (يسيب المسار التاني يشتغل)
  assert.strictEqual(priceScope(ps, "إيه الأنواع؟"), null);
  assert.strictEqual(priceScope(ps, "بكام التوصيل؟"), null);
});

test("مطابقة الأسئلة بتحترم اسم المنتج: سؤال عن المكسرات ما يتردّش عليه بجواب الموالح", () => {
  const { bestFaq } = require("../public/assistant-order.js");
  const { QA, PRODUCTS } = require("../lib/knowledge");
  const ps = PRODUCTS.map(c => ({ id: c.id, name: c.name, sizes: [{ label: c.pack, price: c.snapshotPrice }] }));
  const hit = bestFaq(QA, "إيه العسل اللي فيه مكسرات وسعره كام؟", ps);
  assert.notStrictEqual(hit && hit.id, "Q05");
  assert.strictEqual(bestFaq(QA, "إيه فايدة عسل المكسرات؟", ps).id, "Q38");
  assert.strictEqual(bestFaq(QA, "إيه فوائد عسل الموالح؟", ps).id, "Q05");
  assert.strictEqual(bestFaq(QA, "إيه فايدة حبوب اللقاح؟", ps).id, "Q41");
  // سؤال عام من غير منتج بالاسم لسه بيطابق
  assert.ok(bestFaq(QA, "إيه فايدة العسل؟", ps));
});

test("الشك الداخلي (نقص بياناتنا) ممنوع يظهر للعميل", () => {
  const { stripInternal, QA } = require("../lib/knowledge");
  const gap = "باقي الأنواع والنسب ومعلومات التلامس مع مسببات الحساسية مش مؤكدة.";
  assert.strictEqual(stripInternal(gap), "");
  assert.strictEqual(
    stripInternal("عسل بمكسرات مشكلة، زي الكاجو واللوز والبندق. " + gap),
    "عسل بمكسرات مشكلة، زي الكاجو واللوز والبندق."
  );
  for (const bad of [
    "أنواع المكسرات مش منشورة.",
    "التحليل الغذائي مش معروف.",
    "مدة الحفظ محتاجة تأكيد.",
    "ده غير مؤكد.",
    "السعر مش موضح.",
    "بلد المنشأ مش مذكورة على الكارت.",
  ]) assert.strictEqual(stripInternal(bad), "", bad);
  // والكلام الحقيقي ما بيتأثرش
  const ok = "ده منتج غذائي، ومش بديل عن أي علاج أو استشارة طبية.";
  assert.strictEqual(stripInternal(ok), ok);
});

test("seller_gaps بينا بس: مش بتوصل للعميل ولا للموديل", () => {
  const fs = require("fs");
  const bank = require("../data/knowledge-bank.json");
  const { PRODUCTS } = require("../lib/knowledge");
  // كل منتج عنده فجوات في البنك، ومفيش ولا واحدة منها داخلة نص بيظهر للعميل
  const shown = PRODUCTS.map(p => [p.what, p.taste, p.use, p.limits].filter(Boolean).join(" ")).join(" ");
  for (const c of bank.catalogue) {
    for (const gap of (c.seller_gaps || [])) {
      assert.ok(shown.indexOf(gap) < 0, "فجوة ظاهرة للعميل: " + gap);
    }
  }
  // مسار الـ API اللي بياخده المتصفح مفيهوش فجوات
  const api = fs.readFileSync(require("path").join(__dirname, "../api/assistant.js"), "utf8");
  assert.strictEqual(/sellerGaps|seller_gaps/.test(api), false);
  // ومسار الموديل بياخد أسعار الكتالوج بس
  const prompt = api.slice(api.indexOf("function systemPrompt"), api.indexOf("function parseJson") > 0 ? api.indexOf("function parseJson") : api.length);
  assert.strictEqual(/sellerGaps|seller_gaps/.test(prompt), false);
});

test("المُجمِّع بيمشي على قايمة الحقول المسموح بها من البنك: مفيش فجوات ولا مراجعات داخليّة", () => {
  const bank = require("../data/knowledge-bank.json");
  const { PRODUCTS, QA, PROMPT_BANK, RULES } = require("../lib/knowledge");
  const allow = bank.review_notes.runtime_visibility_allowlist;
  assert.ok(allow && allow.products.length, "البنك لازم يحدد القايمة");
  // المنتجات: مفاتيح التطبيق بس، ومفيش sellerGaps
  const allowedKeys = ["id", "bankId", "name", "pack", "snapshotPrice", "what", "taste", "use", "limits", "audience", "storage"];
  for (const p of PRODUCTS) {
    for (const k of Object.keys(p)) assert.ok(allowedKeys.indexOf(k) >= 0, "حقل مش مسموح: " + k);
    assert.strictEqual("sellerGaps" in p, false);
  }
  // الأسئلة: q و a بس + حقول تشغيل
  for (const q of QA) for (const k of Object.keys(q)) assert.ok(["id", "q", "a", "mode", "priceBinding", "livePriceLine"].indexOf(k) >= 0, k);
  // البرومبت اللي بيروح للموديل مفيهوش فجوات ولا ملاحظات مراجعة
  const prompt = JSON.stringify(PROMPT_BANK);
  assert.strictEqual(/seller_gaps|sellerGaps/.test(prompt), false);
  assert.strictEqual(/runtime_visibility_allowlist|not_for_customer_display/.test(prompt), false);
  // ملاحظات المراجعة مش في القواعد اللي بتتبعت
  assert.strictEqual("reviewNotes" in RULES, false);
  // الخانات الفاضية بتتخطّى (null) مش بتوصل كنص فاضي
  for (const p of PRODUCTS) {
    assert.ok(p.name, p.id);
    for (const k of ["what", "taste", "use", "limits", "storage", "audience"]) {
      assert.notStrictEqual(p[k], "", p.id + "." + k);
    }
  }
});

test("مسح كامل: ولا منتج ولا سؤال فيه جملة شك داخلي بعد التنضيف", () => {
  const { stripInternal, PRODUCTS, QA } = require("../lib/knowledge");
  const HEDGE = /(مش مؤكد|غير مؤكد|مش منشور|مش معروف|مش موضح|مش مذكور|مش موصوف|محتاج تأكيد|مش متأكد|ما نقدرش نوصف|مش عندنا بيانات)/;
  const texts = [];
  for (const p of PRODUCTS) {
    texts.push(p.what, p.taste, p.use, p.limits, p.storage);
    if (p.audience) for (const k of Object.keys(p.audience)) texts.push(p.audience[k]);
  }
  for (const q of QA) texts.push(q.a);
  for (const t of texts.filter(Boolean)) {
    const out = stripInternal(t);
    assert.strictEqual(HEDGE.test(out), false, "شك داخلي ظاهر: " + t.slice(0, 80));
  }
});
