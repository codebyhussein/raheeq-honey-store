"use strict";
// رقم المتجر ممنوع يظهر في الشات بأي صيغة، وبره الشات بيفضل زي ما هو.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const assistant = require("../api/assistant.js");

const NUM_RE = /0122\s*[-]?\s*078\s*[-]?\s*0112|٠١٢٢٠٧٨٠١١٢|201220780112/;

function call(body, replyText) {
  let seenSys = "";
  const llm = (sys) => { seenSys = sys; return JSON.stringify({ intent: "other", products: [], qty: {}, reply: replyText, sources: [] }); };
  const out = { statusCode: 200, headers: {}, body: null };
  const res = { setHeader(k, v) { out.headers[k] = v; }, status(c) { out.statusCode = c; return res; }, json(o) { out.body = o; return res; } };
  return assistant({ method: "POST", headers: { "x-real-ip": "1.2.3.4" }, body: JSON.stringify(body) }, res, { env: { ASSISTANT_API_KEY: "x" }, llm, store: null })
    .then(() => ({ out, sys: seenSys }));
}

const ask = { messages: [{ role: "user", content: "الفرق بين عسل السدر والبرسيم إيه؟" }] };

const variants = [
  "كلّمنا على 01220780112",
  "الرقم 0122 078 0112",
  "واتساب: +201220780112",
  "أو 00201220780112",
  "على 201220780112",
  "على ٠١٢٢٠٧٨٠١١٢",
];

for (const v of variants) {
  test("الشات مش بيرجّع رقم المتجر: " + v, async () => {
    const { out } = await call(ask, v);
    assert.strictEqual(out.statusCode, 200);
    assert.ok(!NUM_RE.test(out.body.reply), "الرقم ظهر في الرد: " + out.body.reply);
    assert.ok(!/01220780112/.test(out.body.reply));
  });
}

test("الرقم مش بيتبعت للموديل أصلاً", async () => {
  const { sys } = await call(ask, "أهلاً");
  assert.ok(!/01220780112|201220780112/.test(sys), "الرقم موجود في سياق الموديل");
});

test("كل إجابات بنك المعرفة خالية من رقم المتجر", () => {
  const bank = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "knowledge-bank.json"), "utf8"));
  for (const f of bank.faqs) {
    const a = String(f.answer || "");
    assert.ok(!/01220780112|201220780112/.test(a), "FAQ " + f.id + " فيه الرقم");
  }
});

test("رد فيه رقم مش بتاع المتجر مبيتشالش", async () => {
  const { out } = await call(ask, "ممكن نتكلم على 01055791095");
  assert.match(out.body.reply, /01055791095/);
});

test("سؤال حساس بيرد برد ثابت من غير أي رقم", async () => {
  const { out } = await call({ messages: [{ role: "user", content: "مصاريف الشحن كام بالظبط؟" }] }, "الشحن ٥٠ جنيه وكلّمنا على 01220780112");
  assert.strictEqual(out.statusCode, 200);
  assert.ok(!/01220780112|201220780112/.test(out.body.reply));
});

test("الرقم لسه موجود بره الشات: الفوتر واللينكات وصفحة السياسات", () => {
  const app = fs.readFileSync(path.join(__dirname, "..", "public", "app.js"), "utf8");
  const policies = fs.readFileSync(path.join(__dirname, "..", "public", "policies.html"), "utf8");
  const order = fs.readFileSync(path.join(__dirname, "..", "public", "assistant-order.js"), "utf8");
  assert.match(app, /WA_NUMBER = "201220780112"/);
  assert.match(policies, /wa\.me\/201220780112/);
  assert.match(policies, /01220780112/);
  assert.match(order, /WA_NUM = "01220780112"/);
});

test("الزائر التايه بياخد رد بيعي واضح ومفيهوش رقم", () => {
  const { unsureOpener } = require("../public/assistant-order.js");
  const products = [{ id: "sidr", name: "عسل سدر" }, { id: "bersim", name: "عسل برسيم" }];
  for (const q of ["أنا تايه مش عارف أختار", "محتار أبدأ منين", "عايز أشتري ومش عارف أنهي نوع"]) {
    const a = unsureOpener(q, products);
    assert.ok(a, "مفيش رد للجملة: " + q);
    assert.ok(!/01220780112|201220780112/.test(a));
    assert.match(a, /مناحلنا/);
    assert.match(a, /استبدل|نرجّعلك|استرجاع/);
  }
  assert.strictEqual(unsureOpener("عايز عسل سدر كيلو", products), null);
  assert.strictEqual(unsureOpener("السدر بكام؟", products), null);
});

test("سؤال الميزانية بيتجاوب من الكتالوج مش من رد استرجاع", () => {
  const { budgetAnswer } = require("../public/assistant-order.js");
  const products = [
    { id: "mawalih", name: "عسل موالح", sizes: [{ label: "1 كيلو", price: 200 }] },
    { id: "bersim", name: "عسل برسيم", sizes: [{ label: "1 كيلو", price: 150 }] },
    { id: "sidr", name: "عسل سدر", sizes: [{ label: "1 كيلو", price: 800 }] },
    { id: "royal", name: "غذاء ملكات", sizes: [{ label: "5 جرام", price: 70 }] },
  ];
  const a = budgetAnswer("الفلوس الي معايا ٣٠٠ جنيه اقدر اخد اي", products);
  assert.ok(a, "لازم يرد على سؤال الميزانية");
  assert.match(a, /300/);
  assert.match(a, /عسل موالح/);
  assert.ok(!/سدر/.test(a), "مينفعش يرشح حاجة أغلى من الميزانية");
  assert.ok(!/استرجاع|نرجّعلك|مشكلة في العسل/.test(a), "مينفعش يرد برد استرجاع");
  assert.match(a, /تحب أضيفهم للسلة|أجهّزلك الطلب/);
  // ومفيش رد ميزانية لسؤال عادي
  assert.strictEqual(budgetAnswer("عايز عسل سدر كيلو", products), null);
});

test("«فلوس» لوحدها مش سؤال استرجاع", () => {
  const { shopAnswer } = require("../public/assistant-order.js");
  const products = [{ id: "mawalih", name: "عسل موالح", sizes: [{ label: "1 كيلو", price: 200 }] }];
  const r = shopAnswer("الفلوس الي معايا ٣٠٠ جنيه اقدر اخد اي", products);
  assert.ok(!r || r.kind !== "returns", "مينفعش يتحوّل لرد استرجاع");
});
