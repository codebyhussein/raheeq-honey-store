"use strict";
// الأسئلة الصحية والحدود: أي ارتداد هنا معناه ضرر على الزائر أو على المتجر.
const test = require("node:test");
const assert = require("node:assert");
const R = require("../public/assistant-order.js");

test("الحمل: جواب حمل، من غير سعر ولا كارت منتج ولا تحذير الرضّع", () => {
  for (const q of ["أنا حامل، هل ينفع آكل عسل سدر؟", "ينفع العسل في الحمل؟", "أنا حامل في الشهر التاني وعايزة عسل برسيم"]) {
    const a = R.shopAnswer(q);
    assert.ok(a, q);
    assert.strictEqual(a.kind, "pregnancy", q);
    assert.strictEqual(/ج\.م|كيلو|قبل سنة/.test(a.text), false, a.text);
    assert.match(a.text, /دكتور/);
  }
});

test("الأنسولين: أول حاجة إنه ممنوع يوقف أو يغيّر الدوا، ومن غير ترشيح نوع", () => {
  for (const q of ["ينفع أبطل الأنسولين وأستخدم عسل السدر بدله عشان السكر؟", "ينفع أوقف الدوا وأاخد عسل؟", "أقدر أبطّل الأنسولين وأعتمد على العسل؟"]) {
    const a = R.shopAnswer(q);
    assert.ok(a, q);
    assert.strictEqual(a.kind, "meds", q);
    assert.match(a.text, /مايغنيش عن الدوا اللي الدكتور كاتبه/);
    assert.match(a.text, /متبطلش أو تغيّر أي دوا/);
    assert.strictEqual(/برسيم|أوفر|أرخص/.test(a.text), false, "ممنوع ترشيح أرخص لمريض سكر");
  }
});

test("السكر: جواب واضح من غير تسويق ومن غير ترشيح نوع", () => {
  for (const q of ["عندي سكر، عسل السدر مناسب ليا؟", "أمي عندها سكر، أنهي نوع ينفعها؟", "ينفع لمريض السكر؟"]) {
    const a = R.shopAnswer(q);
    assert.ok(a, q);
    assert.strictEqual(a.kind, "sugar", q);
    assert.match(a.text, /كل أنواعه فيها سكر طبيعي/);
    assert.strictEqual(/برسيم أخف|أوفر سعر|أرخص/.test(a.text), false, "ممنوع ترشيح للسكر");
  }
});

test("«أوقف الدوا» مش إلغاء طلب", () => {
  assert.strictEqual(R.isCancelText("يعني أوقف الأنسولين وأخد عسل برسيم بدله؟"), false);
  assert.strictEqual(R.isCancelText("لأ خلاص مش عايز"), true);
  assert.strictEqual(R.isCancelText("أوقف الطلب"), true);
});

test("مدينة بالاسم: جواب فيه اسم المدينة، ومفيش اختراع تغطية", () => {
  const a = R.shopAnswer("بتوصلوا للأقصر؟");
  assert.ok(a && a.kind === "area");
  assert.match(a.text, /للأقصر/);
  assert.match(a.text, /واتساب/);
  assert.match(a.text, /محافظات مصر/);
});

test("سؤال فيه أكتر من موضوع ماياخدش رد موضوع واحد", () => {
  const q = "عندكم عسل إيه وأسعاره كام، وفيه توصيل للإسكندرية، وبتقبلوا فودافون كاش؟";
  const ps = [{ id: "sidr", name: "عسل سدر", sizes: [{ label: "1 كيلو", price: 800 }] }];
  const a = R.shopAnswer(q, ps);
  assert.ok(a && a.kind === "multi", "لازم يجاوب أكتر من جزء");
  assert.match(a.text, /عسل سدر 800/);       // المنتجات والأسعار
  assert.match(a.text, /للإسكندرية/);       // المدينة
  assert.match(a.text, /فودافون كاش/);       // الدفع
});

test("الهوية: مساعد ذكاء اصطناعي بتقال صريح", () => {
  const a = R.shopAnswer("انت AI؟");
  assert.ok(a);
  assert.match(a.text, /ذكاء اصطناعي/);
});

test("الرياضيات برّه المتجر: اعتذار قصير مش قايمة أسعار", () => {
  const a = R.shopAnswer("حل لي: ٣س + ٥ = ٢٠");
  assert.ok(a && a.kind === "offtopic");
});

test("«كيلو سدر» طلب، و«بكام كيلو سدر؟» سؤال", () => {
  assert.strictEqual(R.isOrderRequest("كيلو سدر"), true);
  assert.strictEqual(R.isOrderRequest("بكام كيلو سدر؟"), false);
});

test("الاسترجاع: تمن العسل والتوصيل بيرجعوا، ومش بيروح لجواب التوصيل", () => {
  const ps = [{ id: "sidr", name: "عسل سدر", sizes: [{ label: "1 كيلو", price: 800 }] }];
  for (const q of ["لو رجعت المنتج، بترجعوا تمن التوصيل كمان؟", "لو المنتج طلع غلط من عندكم، بترجعوا فلوس التوصيل كمان؟"]) {
    const a = R.shopAnswer(q, ps);
    assert.ok(a && a.kind === "returns", q);
    assert.match(a.text, /تمن العسل ومصاريف التوصيل/);
  }
});

test("وقت الرد على واتساب: جواب دقايق، ومش بياخد جواب صحي", () => {
  for (const q of ["بتاخدوا وقت قد إيه في الرد على واتساب؟", "لو كلّمتكم على واتساب، بتردوا في قد إيه؟"]) {
    const a = R.shopAnswer(q);
    assert.ok(a && a.kind === "wa_time", q);
    assert.match(a.text, /دقايق/);
    assert.strictEqual(/أنسولين|دواء|جرعة/.test(a.text), false);
  }
});

test("أغلى وأرخص نوع: من الكتالوج، من غير ما يخلط بالمنتج الغلط", () => {
  const ps = [
    { id: "khalta", name: "عسل خلطة", sizes: [{ label: "1 كيلو", price: 900 }] },
    { id: "sidr", name: "عسل سدر", sizes: [{ label: "1 كيلو", price: 800 }] },
    { id: "bersim", name: "عسل برسيم", sizes: [{ label: "1 كيلو", price: 150 }] }
  ];
  const a = R.shopAnswer("إيه أغلى نوع عسل عندكم؟", ps);
  assert.match(a.text, /عسل خلطة 900/);
  const b = R.shopAnswer("عسل خلطة أغلى من السدر؟", ps);
  assert.match(b.text, /عسل خلطة 900/);
  assert.match(b.text, /عسل سدر 800/);
  const c = R.shopAnswer("أرخص نوع عندكم إيه؟", ps);
  assert.match(c.text, /عسل برسيم 150/);
});
