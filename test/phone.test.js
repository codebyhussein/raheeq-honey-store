"use strict";
const test = require("node:test");
const assert = require("node:assert");
const phone = require("../lib/phone.js");
const browser = require("../public/phone-intl.js");
const { normalizePhone, validPhone } = require("../lib/order.js");

const EG = "+201055791095";
const SA = "+966551234567";

const cases = [
  ["مصري بالصفر", "01055791095", EG],
  ["مصري 011", "01155791095", "+201155791095"],
  ["مصري 012", "01220780112", "+201220780112"],
  ["مصري 015", "01555791095", "+201555791095"],
  ["مصري من غير الصفر", "1055791095", EG],
  ["مصري بـ +20", "+201055791095", EG],
  ["مصري بـ 0020", "00201055791095", EG],
  ["مصري بـ 20", "201055791095", EG],
  ["مصري بمسافات وشرطات", "010 5579-1095", EG],
  ["مصري بأرقام عربية", "٠١٠٥٥٧٩١٠٩٥", EG],
  ["سعودي بالصفر", "0551234567", SA],
  ["سعودي من غير الصفر", "551234567", SA],
  ["سعودي بـ +966", "+966551234567", SA],
  ["سعودي بـ 00966", "00966551234567", SA],
  ["سعودي بـ 966", "966551234567", SA],
  ["دولة تانية زي ما هي", "+4915112345678", "+4915112345678"]
];

for (const [name, input, want] of cases) {
  test("phone: " + name + " → " + want, () => {
    assert.equal(phone.normalizePhone(input), want);
    assert.equal(browser.normalizePhone(input), want, "المتصفح لازم يطابق السيرفر");
    assert.equal(normalizePhone(input), want, "الطلب لازم يقبل نفس الصيغة");
    assert.equal(phone.validPhone(input), true);
    assert.equal(browser.validPhone(input), true);
    assert.equal(validPhone(input), true);
  });
}

test("phone: أرقام مش صح بترجع false", () => {
  for (const bad of ["", "123", "abc", "+9665"]) {
    assert.equal(phone.validPhone(bad), false, bad);
    assert.equal(browser.validPhone(bad), false, bad);
  }
});

test("phone: الموبايل المصري الغلط (كود مش موجود) ميتقبلش كرقم مصري", () => {
  assert.equal(phone.normalizePhone("01355791095"), "01355791095");
  assert.equal(phone.validPhone("01355791095"), true); // بيتقبل كرقم دولي عام، مش كمصري
});

test("phone: splitPhone بيرجع الكود والرقم المحلي", () => {
  assert.deepEqual(phone.splitPhone("01055791095"), { dial: "20", local: "1055791095" });
  assert.deepEqual(phone.splitPhone("+966551234567"), { dial: "966", local: "551234567" });
});

test("order: طلب برقم مصري بالصفر بيعدي وبيتخزن موحّد", () => {
  const { buildOrder } = require("../lib/order.js");
  const body = {
    requestId: "a".repeat(32),
    name: "حسين",
    phone: "01055791095",
    address: "القاهرة",
    items: [{ id: "mawalih", size: "1 كيلو", qty: 1 }]
  };
  const o = buildOrder(body);
  assert.equal(o.customer.phone, EG);
});
