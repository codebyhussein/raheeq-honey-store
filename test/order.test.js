"use strict";
const test = require("node:test"); const assert = require("node:assert");
const { buildOrder, OrderError } = require("../lib/order");
const base = { requestId: "a".repeat(32), name: "أحمد", phone: "٠١٠١٢٣٤٥٦٧٨", address: "", notes: "" };
const code = f => { try { f(); } catch (e) { return e.code; } };
test("حساب السعر من السيرفر وتجاهل أي سعر من العميل", () => {
  const o = buildOrder({ ...base, items: [{ id: "mawalih", size: "1 كيلو", qty: 2, price: 1, linePrice: 1, total: 1 }, { id: "royal", size: "5 جرام", qty: 3 }] });
  assert.strictEqual(o.total, 400 + 210); assert.strictEqual(o.items[0].linePrice, 400); assert.strictEqual(o.customer.phone, "+201012345678"); assert.strictEqual(o.needsPricing, false);
});
test("منتج الاستفسار مش بيتحسب صفر، وعلامة تسعير", () => {
  const o = buildOrder({ ...base, items: [{ id: "nuts", qty: 1, inquiry: true }] });
  assert.strictEqual(o.total, null); assert.strictEqual(o.needsPricing, true);
  const m = buildOrder({ ...base, items: [{ id: "nuts", qty: 1, inquiry: true }, { id: "bersim", size: "1 كيلو", qty: 1 }] });
  assert.strictEqual(m.total, 150); assert.strictEqual(m.needsPricing, true);
});
test("رفض: منتج/حجم/كمية غلط، وسلة فاضية، وموبايل غلط", () => {
  assert.strictEqual(code(() => buildOrder({ ...base, items: [{ id: "x", size: "1 كيلو", qty: 1 }] })), "bad_item");
  assert.strictEqual(code(() => buildOrder({ ...base, items: [{ id: "mawalih", size: "2 كيلو", qty: 1 }] })), "bad_item");
  assert.strictEqual(code(() => buildOrder({ ...base, items: [{ id: "wax", size: "2 كيلو", qty: 1 }] })), "bad_item");
  assert.strictEqual(code(() => buildOrder({ ...base, items: [{ id: "mawalih", size: "1 كيلو", qty: 0 }] })), "bad_qty");
  assert.strictEqual(code(() => buildOrder({ ...base, items: [{ id: "mawalih", size: "1 كيلو", qty: 1.5 }] })), "bad_qty");
  assert.strictEqual(code(() => buildOrder({ ...base, items: [{ id: "mawalih", size: "1 كيلو", qty: 100 }] })), "bad_qty");
  assert.strictEqual(code(() => buildOrder({ ...base, items: [] })), "empty_cart");
  assert.strictEqual(code(() => buildOrder({ ...base, phone: "123", items: [{ id: "wax", size: "1 كيلو", qty: 1 }] })), "invalid_phone");
  assert.strictEqual(code(() => buildOrder({ ...base, name: "  ", items: [{ id: "wax", size: "1 كيلو", qty: 1 }] })), "invalid_name");
  assert.strictEqual(code(() => buildOrder({ ...base, requestId: "short", items: [{ id: "wax", size: "1 كيلو", qty: 1 }] })), "bad_request");
});
test("دمج نفس المنتج والحجم وحد 99", () => {
  const o = buildOrder({ ...base, items: [{ id: "wax", size: "1 كيلو", qty: 2 }, { id: "wax", size: "1 كيلو", qty: 3 }] });
  assert.strictEqual(o.items.length, 1); assert.strictEqual(o.items[0].qty, 5); assert.strictEqual(o.total, 1000);
  assert.strictEqual(code(() => buildOrder({ ...base, items: [{ id: "wax", size: "1 كيلو", qty: 60 }, { id: "wax", size: "1 كيلو", qty: 60 }] })), "bad_qty");
});

test("custom order: product + weight, no auto price", () => {
  const { buildOrder } = require("../lib/order");
  const base = { requestId: "a".repeat(32), name: "س", phone: "01012345678", address: "", notes: "" };
  const o = buildOrder({ ...base, items: [{ id: "sidr", size: "نص كيلو", qty: 2, custom: true }, { id: "sidr", size: "نص كيلو", qty: 1, custom: true }, { id: "wax", size: "1 كيلو", qty: 1 }] });
  assert.equal(o.items.length, 2); assert.equal(o.items[0].qty, 3); assert.equal(o.items[0].custom, true); assert.equal(o.items[0].linePrice, 1200); assert.equal(o.total, 1400); assert.equal(o.needsPricing, false);
  // أوزان مخصصة مسموحة: بتتسعّر من سعر الكيلو
  const n = buildOrder({ ...base, items: [{ id: "pollen", size: "نص كيلو", qty: 1, custom: true }, { id: "royal", size: "10 جرام", qty: 1, custom: true }] });
  assert.equal(n.items[0].linePrice, 400); assert.equal(n.items[1].linePrice, 140); assert.equal(n.total, 540); assert.equal(n.needsPricing, false);
  assert.throws(() => buildOrder({ ...base, items: [{ id: "sidr", size: "7 كيلو", qty: 1, custom: true }] }));
});

test("الموبايل بيقبل أي دولة: مصري أو سعودي أو سويسري، والرقم بيتخزن موحّد", () => {
  const { normalizePhone, validPhone } = require("../lib/order.js");
  const base = { requestId: "a".repeat(40), name: "محمد", address: "القاهرة", items: [{ id: "wax", size: "1 كيلو", qty: 1 }] };
  const { buildOrder } = require("../lib/order.js");
  const cases = [
    ["01012345678", "+201012345678"],
    ["0101 234 5678", "+201012345678"],
    ["1055791095", "+201055791095"],
    ["+201012345678", "+201012345678"],
    ["00201012345678", "+201012345678"],
    ["+966512345678", "+966512345678"],
    ["+966 51 234 5678", "+966512345678"],
    ["0551234567", "+966551234567"],
    ["0041791234567", "+41791234567"],
    ["+41 79 123 45 67", "+41791234567"],
    ["٠١٠١٢٣٤٥٦٧٨", "+201012345678"],
  ];
  for (const [typed, stored] of cases) {
    assert.strictEqual(normalizePhone(typed), stored, typed);
    assert.strictEqual(validPhone(stored), true, typed);
    const o = buildOrder({ ...base, phone: typed });
    assert.strictEqual(o.customer.phone, stored, "الطلب لازم يحمل الرقم موحّد: " + typed);
  }
  assert.strictEqual(validPhone("12345"), false);
  assert.strictEqual(validPhone("+1234567890123456"), false);
  assert.strictEqual(normalizePhone("+966512345678").startsWith("0"), false);
});

test("لينك واتساب الإداري بيسيب الرقم الدولي بكود دولته", () => {
  const fs = require("fs");
  const admin = fs.readFileSync(require("path").join(__dirname, "../public/admin.js"), "utf8");
  assert.match(admin, /startsWith\("00"\)/);
  assert.match(admin, /startsWith\("0"\)/);
  assert.strictEqual(/replace\(\/\^0\/, "20"\)/.test(admin), false);
});

test("اختيار الدولة: الرقم بيتحفظ +كود الدولة، والصفر الأول بيتشال", () => {
  const P = require("../public/phone-country.js");
  const cases = [
    ["EG", "01012345678", "+201012345678"],
    ["EG", "1012345678", "+201012345678"],
    ["SA", "0512345678", "+966512345678"],
    ["AE", "0501234567", "+971501234567"],
    ["KW", "91234567", "+96591234567"],
    ["CH", "0791234567", "+41791234567"],
    ["DE", "015112345678", "+4915112345678"],
    ["GB", "07911234567", "+447911234567"],
    ["US", "4155550123", "+14155550123"],
  ];
  for (const [iso, typed, stored] of cases) {
    const c = P.find(iso);
    assert.strictEqual(P.buildIntl(c, typed), stored, iso + " " + typed);
    assert.strictEqual(P.valid(c, typed), true, iso + " " + typed);
    // الطلب بيحمل نفس القيمة الدولية
    const { buildOrder } = require("../lib/order.js");
    const o = buildOrder({ requestId: "b".repeat(40), name: "سارة", phone: P.buildIntl(c, typed), address: "جدة", items: [{ id: "sidr", size: "1 كيلو", qty: 1 }] });
    assert.strictEqual(o.customer.phone, stored);
  }
  // القايمة فيها الدول المطلوبة على الأقل
  const need = ["EG", "SA", "AE", "KW", "QA", "BH", "OM", "JO", "LB", "CH", "DE", "GB", "US"];
  for (const iso of need) assert.ok(P.COUNTRIES.some(c => c.iso === iso), "ناقصة: " + iso);
  // رقم قصير أوي مرفوض، والرقم الحقيقي مش بيترفض
  assert.strictEqual(P.valid(P.find("EG"), "123"), false);
  assert.strictEqual(P.valid(P.find("SA"), "0512345678"), true);
});
