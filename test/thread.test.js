"use strict";
// محادثة زائر كاملة (نفس اللي اتجربت على الموقع) — أي سلوك من الستة دول لو رجع، الاختبار بيفشل.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const R = require("../public/assistant-order.js");
const { PRODUCTS } = require("../lib/knowledge");

const ps = PRODUCTS.map(c => ({ id: c.id, name: c.name, sizes: [{ label: c.pack, price: c.snapshotPrice }] }));
const client = fs.readFileSync(path.join(__dirname, "../public/assistant.js"), "utf8");

test("١) «مساء الخير» بتترد عليها محليًا وفورًا، من غير موديل", () => {
  const reply = R.greetingReply("مساء الخير");
  assert.ok(reply && reply.length > 10, "لازم رد تحية جاهز");
  assert.match(reply, /رحيق/);
  assert.strictEqual(R.isOrderRequest("مساء الخير"), false);
  // الرد المحلي بيحصل قبل أي نداء للموديل، والفشل بيرجع للرد المحلي مش رسالة عطل
  const onUser = client.slice(client.indexOf("function onUser("), client.indexOf("function ask("));
  assert.ok(onUser.indexOf("greetingReply") < onUser.indexOf("ask(text)"), "التحية لازم تترد قبل ask");
  assert.strictEqual(/مش قادر أوصل للمساعد دلوقتي/.test(client), false, "مفيش رسالة عطل للزائر");
  assert.match(client, /return localFallback\(text\);\s*\n\s*\}\)/);
});

test("٢) نية الطلب بتوصل لمسار الطلب: أصناف بكميات، وبيانات من نفس الجملة", () => {
  const q1 = "عايز كيلو سدر وكيلو مكسرات";
  assert.strictEqual(R.isOrderRequest(q1), true, "«عايز كيلو …» = طلب");
  assert.deepStrictEqual(R.parseItems(q1, ps).items.map(i => [i.id, i.qty]), [["sidr", 1], ["nuts", 1]]);

  const q2 = "خلاص اطلب، اسمي محمد، 01000000000، ٥ شارع النيل المعادي";
  assert.strictEqual(R.isOrderRequest(q2), true);
  const c = R.parseContact(q2);
  assert.deepStrictEqual([c.name, c.phone, c.address], ["محمد", "01000000000", "5 شارع النيل المعادي"]);
  assert.strictEqual(c.any, true);
  // الواجهة بتسجّل البيانات قبل ما تطلب الأصناف، وبتكمّل من غير ما تسأل تاني
  assert.match(client, /parseContact\(text\)/);
  assert.match(client, /S\.pending = Object\.assign/);
  assert.match(client, /if \(S\.ord\.name && S\.ord\.phone && S\.ord\.address\) \{ S\.step = "confirm";/);
});

test("٣) الإلغاء = حالة واحدة: مفيش ملخص ولا سؤال اسم بعده", () => {
  assert.strictEqual(R.isOrderRequest("شكراً"), false);
  assert.match(client, /S\.cancelLock = Date\.now\(\)/);
  // مفيش طلب جديد من رد الموديل بعد الإلغاء ولا لو الرسالة مش طلب
  assert.match(client, /var locked = S\.cancelLock && \(Date\.now\(\) - S\.cancelLock < 15000\)/);
  assert.match(client, /if \(!orderOk \|\| locked\) \{ setChips/);
  // رسالة الإلغاء نفسها بتقول إن مفيش حاجة اتسجلت ومش بتطلب اسم
  const cf = client.slice(client.indexOf("function cancelFlow("), client.indexOf("function resetOrder("));
  assert.match(cf, /مفيش أي حاجة اتسجلت/);
  assert.strictEqual(/الاسم|اسمك|رقم الموبايل/.test(cf), false, "الإلغاء مش بيسأل عن بيانات");
  assert.strictEqual(/renderSummary|summaryCard/.test(cf), false, "الإلغاء مش بيعرض ملخص");
});

test("٤) «شكراً» مش اسم: المجاملة ما بتتملاش كخانة", () => {
  for (const c of ["شكراً", "شكرا", "تمام", "ماشي", "أوك", "تسلم", "باي", "مساء الخير", "السلام عليكم"]) {
    assert.strictEqual(R.isPlausibleName(c), false, "اتقبلت كاسم: " + c);
  }
  for (const n of ["محمد", "محمد سيد", "أحمد علي حسن"]) assert.strictEqual(R.isPlausibleName(n), true, n);
  assert.match(client, /isCourtesy && window\.RKOrder\.isCourtesy/);
  assert.match(client, /isPlausibleName && !window\.RKOrder\.isPlausibleName/);
});

test("٥) سؤال الدفع بياخد جواب مباشر الأول، وبعدين التحذير", () => {
  const a = R.paymentAnswer("ينفع أدفع كاش عند الاستلام؟");
  assert.ok(a, "لازم جواب");
  assert.ok(a.indexOf("كاش عند الاستلام") > 0, a);
  assert.ok(a.indexOf("فودافون كاش") > 0, a);
  assert.ok(a.indexOf("إنستاباي") > 0, a);
  assert.ok(a.indexOf("واتساب") > 0, "لازم يذكر تأكيد الطريقة على واتساب");
  assert.strictEqual(R.paymentAnswer("إيه أنواع العسل؟"), null);
});

test("٦) «بتوصلوا امتى؟» بتاخد جواب الميعاد مش سعر التوصيل", () => {
  const a = R.deliveryTimeAnswer("بتوصلوا امتى؟");
  assert.ok(a && /ميعاد التوصيل/.test(a), a);
  assert.ok(/محافظات مصر/.test(a), a);
  assert.ok(/واتساب/.test(a));
  // سؤال سعر التوصيل مش بياخد جواب الميعاد
  assert.strictEqual(R.deliveryTimeAnswer("التوصيل بكام؟"), null);
  // والجواب مش بيبدأ بسعر
  assert.strictEqual(/ج\.م|جنيه/.test(a), false);
});

test("المحادثة كلها: ولا رسالة بترجع قايمة أسعار كاملة لمنتج بالاسم", () => {
  const q = "العسل بالمكسرات بكام؟ وأنواع المكسرات إيه؟";
  const scope = R.priceScope(ps, q);
  assert.deepStrictEqual(scope.map(p => p.id), ["nuts"]);
  assert.deepStrictEqual(R.priceScope(ps, "بكام الأسعار؟"), []);
});

test("حارس الشك مش بيقطع كلام العميل: رسالة الإلغاء ورسالة «مش فاهم» بتفضل كاملة", () => {
  const { stripInternal } = require("../lib/knowledge");
  const cancel = "تمام، لغيت الطلب. مفيش أي حاجة اتسجلت ومفيش حاجة محتاجة تأكيد. السلة زي ما هي — تقدر تعدّلها أو تمسحها من قسم الطلب في الصفحة.";
  assert.strictEqual(stripInternal(cancel), cancel);
  const fallback = "مش متأكد إني فهمت قصدك. تقدر تسألني عن الأنواع والأسعار والتوصيل.";
  assert.strictEqual(stripInternal(fallback), fallback);
  // وبرضه بيشيل الشك الحقيقي عن بياناتنا
  assert.strictEqual(stripInternal("باقي الأنواع والنسب مش مؤكدة."), "");
  assert.strictEqual(stripInternal("مدة الحفظ محتاجة تأكيد."), "");
});

test("٧) جملة طلب وهو فاتح مراجعة: بتتقرا وتكمّل، مش بتترفض", () => {
  assert.strictEqual(R.isOrderRequest("خلاص اطلب، اسمي محمد، 01000000000، ٥ شارع النيل المعادي"), true);
  const c = R.parseContact("خلاص اطلب، اسمي محمد، 01000000000، ٥ شارع النيل المعادي");
  assert.deepStrictEqual([c.name, c.phone, c.address], ["محمد", "01000000000", "5 شارع النيل المعادي"]);
  assert.match(client, /if \(S\.ord && S\.step !== "idle" && window\.RKOrder && window\.RKOrder\.isOrderRequest\(text\)\) return mergeIntoOrder\(text\);/);
  assert.strictEqual(/عندك طلب مفتوح فوق\. كمّله الأول/.test(client), false, "مفيش رفض للمراجعة المفتوحة");
  assert.match(client, /function mergeIntoOrder\(text\)/);
  assert.match(client, /if \(c\.name && !S\.ord\.name\) S\.ord\.name = c\.name;/);
});

test("٨) الإلغاء بالكلام العادي بيقفل المراجعة", () => {
  for (const t of ["متأكد؟ لأ خلاص مش عايز", "لأ خلاص", "بلاش", "سيبك", "مش دلوقتي", "مش عايز أكمل"]) {
    assert.strictEqual(R.isCancelText(t), true, t);
  }
  // ورسالة طويلة سؤالية مش إلغاء
  assert.strictEqual(R.isCancelText("إيه الفرق بين السدر والبرسيم وهل البرسيم أحسن للفطار كل يوم ولا لأ"), false);
  assert.match(client, /window\.RKOrder\.isCancelText && window\.RKOrder\.isCancelText\(text\)\) return cancelFlow\(\)/);
});

test("٩) بعد الإلغاء مفيش إشارة لزرار تأكيد ميت", () => {
  const cf = client.slice(client.indexOf("function cancelFlow("), client.indexOf("function resetOrder("));
  assert.strictEqual(/تأكيد الطلب/.test(cf), false, "ممنوع نحيله لزرار التأكيد بعد الإلغاء");
  assert.match(cf, /المراجعة اللي فوق بقت ملغية/);
  assert.match(cf, /لو حبيت تطلب من جديد/);
});

test("١٠) السلة القديمة بتتقال قبل الإجمالي، مش بتتخبى", () => {
  assert.match(client, /var before = liveCart\(\)\.map/);
  assert.match(client, /if \(before\.length\) priorCartNote\(before, added\);/);
  assert.match(client, /كان في سلتك قبل كده/);
  assert.match(client, /مش طلبك الجديد لوحده/);
});

test("١١) «والسدر غالي ليه؟» بيرجع جواب، مش «مش متأكد إني فهمت»", () => {
  assert.strictEqual(R.matchProducts(ps, "والسدر غالي ليه؟").map(p => p.id)[0], "sidr");
  assert.match(client, /يستاهل\|تستاهل\|يستحق/);
  assert.match(client, /function worthCard\(p\)/);
  assert.strictEqual(/فرق السعر مش دليل على فايدة صحية أكبر/.test(client), false);
  assert.match(client, /kb\.limits\) ul\.appendChild/);
  assert.match(client, /if \(named\.length === 1 && \/\(غالي/);
});

test("١٢) جملة فيها الاسم والموبايل والعنوان في خطوة الاسم: بتتملى كلها وتروح للمراجعة", () => {
  const c = R.parseContact("اسمي محمد، 0501234567، ٥ شارع النيل المعادي");
  assert.deepStrictEqual([c.name, c.phone, c.address], ["محمد", "0501234567", "5 شارع النيل المعادي"]);
  // خطوة الاسم بتقرا الجملة قبل ما تبعتها للموديل
  const onUser = client.slice(client.indexOf("function onUser("), client.indexOf("function ask("));
  const stepBlock = onUser.slice(onUser.indexOf('S.step === "name" || S.step === "phone"'));
  assert.ok(stepBlock.indexOf("parseContact(text)") >= 0, "لازم قراءة البيانات قبل أي مسار تاني");
  assert.ok(stepBlock.indexOf("parseContact(text)") < stepBlock.indexOf("msgLike"), "وقبل ما تتبعت للموديل");
  assert.match(client, /function advanceAfterContact\(\)/);
  assert.ok(client.indexOf("fillForm();                        // الفورم الأول") >= 0, "الفورم بيتملى قبل بناء المراجعة");
  // وزر واتساب على المراجعة بنص الطلب
  assert.match(client, /function waOrderText\(payload, o\)/);
  assert.match(client, /waBtn\.href = wa\(waOrderText\(payload, o\)\)/);
});

test("١٣) فقاعة الترحيب بتفضل تظهر، والدايرة بتفضل في مكانها فوق الشريط", () => {
  assert.match(client, /function greetWanted\(\) \{ return !!greet && !greetDone\(\) && !S\.open; \}/);
  assert.ok(client.indexOf('$("cartBar")') >= 0, "شريط الطلب لازم يكون في الحساب");
  assert.match(client, /شريط الطلب نفسه محمي/);
  assert.ok(client.indexOf("fabWrap.style.bottom = Math.round(window.innerHeight - br.top + 12)") >= 0, "الدايرة فوق الشريط");
  const bar = client.slice(client.indexOf("if (barUp) {"), client.indexOf("if (barUp) {") + 900);
  assert.strictEqual(/classList\.add\("is-docked"\)/.test(bar), false, "الشريط مش بيزح الدايرة جواه");
  assert.match(bar, /fabWrap\.classList\.remove\("is-docked"\)/);
  assert.strictEqual(/greet\.classList\.remove\("is-on"\); greet\.setAttribute/.test(bar), false, "ممنوع تخبئة الفقاعة");
});

test("١٤) لو السلة اتغيرت بعد المراجعة: إعادة تأكيد بإجمالي جديد، مش قفل ومش إرسال صامت", () => {
  assert.match(client, /السلة اتغيرت بعد المراجعة — الإجمالي بقى " \+ money\(now\.total\) \+ "، أأكد؟/);
  assert.strictEqual(/فوقفت/.test(client), false, "ممنوع قفل الطلب بسبب تغيير السلة");
  // والمقارنة بتحصل على السلة الحقيقية وقت التأكيد
  const confirm = client.slice(client.indexOf("function confirmOrder()"), client.indexOf("function cancelFlow("));
  assert.match(confirm, /var now = cartPayload\(\);/);
  assert.match(confirm, /samePayload\(o\.confirmed, now\)/);
  // والإرسال بعد كده بيستخدم نفس اللي اتأكد
  assert.match(confirm, /installGuard\(o\.confirmed\)/);
});


test("١٥) حذف الطلب من الشريط: زر جنب «كمّل الطلب»، تأكيد مرة واحدة، وبعدها كل حاجة متسقة", () => {
  const fs = require("fs");
  const path = require("path");
  const html = fs.readFileSync(path.join(__dirname, "../public/index.html"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "../public/app.js"), "utf8");
  // الزر في الشريط، جنب «كمّل الطلب»
  assert.ok(html.indexOf('id="cartBarClear"') > 0, "لازم زر حذف في الشريط");
  assert.ok(html.indexOf('id="cartBarClear"') < html.indexOf("كمّل الطلب"), "الترتيب: حذف بعدين كمّل");
  // تأكيد قبل الحذف
  assert.match(html, /متأكد إنك عايز تحذف الطلب؟/);
  assert.match(html, /id="clearYes">نعم، احذف الطلب/);
  assert.match(html, /id="clearNo">لأ، رجوع/);
  assert.match(app, /barClear\.addEventListener\("click", askClear\)/);
  // الحذف بيفضّي السلة ويلغي مراجعة الشات، والفورم ما بيلمسوش
  const clear = app.slice(app.indexOf("function clearOrder()"), app.indexOf("function clearOrder()") + 400);
  assert.match(clear, /cart = \[\]; saveCart\(\).*renderCart\(\)/s);
  assert.match(clear, /RAHEEQ_ASSISTANT\.cancel/);
  assert.strictEqual(/#fName|#fPhone|#fAddress/.test(clear), false, "الفورم ما يتلمسش");
  // الدايرة بتفضل في مكانها فوق الشريط، مش جواه
  assert.match(client, /fabWrap\.classList\.remove\("is-docked"\);/);
  assert.match(client, /fabWrap\.style\.bottom = Math\.round\(window\.innerHeight - br\.top \+ 12\)/);
});

test("١٦) عدّاد الشريط مقروء على 390 و360، ومراجعة ملغية أزرارها تفضل متعطّلة", () => {
  const fs = require("fs");
  const path = require("path");
  const app = fs.readFileSync(path.join(__dirname, "../public/app.js"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "../public/styles.css"), "utf8");
  const acss = fs.readFileSync(path.join(__dirname, "../public/assistant.css"), "utf8");
  // النص قصير وبيسيب مساحة، ومفيش قص بالنقاط
  assert.match(app, /barText\.textContent = count === 1 \? "طلبك: 1" : `طلبك: \$\{count\}`/);
  assert.match(app, /barText\.setAttribute\("aria-label", `طلبك: \$\{count\} منتج`\)/);
  assert.match(css, /\.cartbar span\{flex:0 0 auto; overflow:visible; text-overflow:clip/);
  // المراجعة الملغية: كلاس + أزرار متعطّلة، ومفيش إعادة تفعيل
  assert.match(client, /S\.confirmCard\.classList\.add\("is-cancelled"\)/);
  assert.ok(acss.indexOf('.rk-card.is-cancelled .rk-btn{opacity:.5; pointer-events:none') >= 0, 'أزرار المراجعة الملغية متعطّلة');
  assert.match(client, /cardNow && !cardNow\.classList\.contains\("is-cancelled"\)/);
});

test("١٧) المتابعة بتحافظ على الموضوع: سعر → «فوايده» → «الفرق بينه وبين البرسيم»", () => {
  const { PRODUCTS } = require("../lib/knowledge");
  const ps = PRODUCTS.map(c => ({ id: c.id, name: c.name, sizes: [{ label: c.pack, price: c.snapshotPrice }] }));
  // بعد سؤال عن السدر
  let ctx = { lastProductId: "sidr" };
  let t = R.followUpTarget("فوايده ايه؟", ps, ctx);
  assert.deepStrictEqual(t.products.map(p => p.id), ["sidr"]);
  t = R.followUpTarget("بكام؟", ps, ctx);
  assert.deepStrictEqual(t.products.map(p => p.id), ["sidr"]);
  t = R.followUpTarget("عايز منه", ps, ctx);
  assert.deepStrictEqual(t.products.map(p => p.id), ["sidr"]);
  t = R.followUpTarget("واي الفرق بينه وبين عسل البرسيم", ps, ctx);
  assert.deepStrictEqual(t.products.map(p => p.id), ["sidr", "bersim"]);
  assert.strictEqual(t.compare, true);
  // بعد ما نغيّر المنتج للمكسرات
  ctx = { lastProductId: "nuts" };
  t = R.followUpTarget("فوايده ايه؟", ps, ctx);
  assert.deepStrictEqual(t.products.map(p => p.id), ["nuts"]);
  // ومنتج بالاسم بيتقدّم على الضمير
  t = R.followUpTarget("إيه فايدة حبوب اللقاح؟", ps, ctx);
  assert.deepStrictEqual(t.products.map(p => p.id), ["pollen"]);
  assert.strictEqual(t.explicit, true);
  // ومفيش منتج في السياق: مفيش تخمين
  t = R.followUpTarget("فوايده ايه؟", ps, {});
  assert.deepStrictEqual(t.products, []);
});

test("١٨) الرد البديل مفيد ومفيهوش «مش متأكد» ولا تحويل لواتساب", () => {
  const { PRODUCTS } = require("../lib/knowledge");
  const ps = PRODUCTS.map(c => ({ id: c.id, name: c.name, sizes: [{ label: c.pack, price: c.snapshotPrice }] }));
  const withProduct = R.fallbackReply({ lastProductId: "sidr" }, ps);
  assert.match(withProduct, /عسل سدر/);
  assert.match(withProduct, /تقصد/);
  const noProduct = R.fallbackReply({}, ps);
  assert.match(noProduct, /أسعار العسل/);
  assert.match(noProduct, /التوصيل/);
  for (const t of [withProduct, noProduct]) {
    assert.strictEqual(/مش متأكد|معرفش|واتساب/.test(t), false, t);
  }
  // الواجهة: النص القديم موجود بس ككشف لرد الموديل القديم، مش كرد بيظهر
  assert.strictEqual(/bot\(["']مش متأكد/.test(client), false, "مفيش رد ظاهر بالنص القديم");
  assert.match(client, /window\.RKOrder\.fallbackReply/);
  const api = fs.readFileSync(path.join(__dirname, "../api/assistant.js"), "utf8");
  assert.strictEqual(/مش متأكد إني فهمت/.test(api), false);
});
