"use strict";
// اختبار كامل على Postgres حقيقي (PGlite = Postgres في الذاكرة) + تليجرام مزيّف.
const test = require("node:test"); const assert = require("node:assert");
const { PGlite } = require("@electric-sql/pglite");
const { createStore } = require("../lib/store");
const { makeService, configStatus } = require("../lib/service");
const { formatOrder } = require("../lib/notify");
const orderApi = require("../api/order"); const adminApi = require("../api/admin");

const ENV = { DATABASE_URL: "x", TELEGRAM_BOT_TOKEN: "TOKEN123", TELEGRAM_CHAT_ID: "42", ADMIN_PASSWORD: "correct-horse-battery" };
function mkTg(failTimes = 0) {
  const calls = []; let fails = failTimes;
  const fetchImpl = async (url, opt) => {
    calls.push({ url, body: JSON.parse(opt.body) });
    if (fails > 0) { fails--; return { ok: false, status: 500, json: async () => ({ ok: false, description: "boom" }) }; }
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  };
  return { calls, fetchImpl };
}
async function setup(failTimes = 0) {
  const db = new PGlite(); const store = createStore(db); await store.init();
  const tg = mkTg(failTimes);
  const service = makeService({ store, env: ENV, fetchImpl: tg.fetchImpl });
  return { db, store, service, tg };
}
const P = (o = {}) => ({ requestId: "r".repeat(24) + Math.random().toString(36).slice(2, 12), name: "منى", phone: "01112223334", address: "القاهرة", notes: "", items: [{ id: "sidr", size: "1 كيلو", qty: 2 }], ...o });
const mkRes = () => { const r = { code: 200, headers: {}, setHeader(k, v) { r.headers[k] = v; }, status(c) { r.code = c; return r; }, json(b) { r.body = b; return r; } }; return r; };

test("طلب يتسجّل بسعر السيرفر وتليجرام يستلمه مرة واحدة", async () => {
  const { service, store, tg } = await setup();
  const v = await service.placeOrder(P({ items: [{ id: "sidr", size: "1 كيلو", qty: 2, price: 1 }] }));
  assert.strictEqual(v.total, 1600); assert.strictEqual(v.orderNo, 1001);
  assert.strictEqual(tg.calls.length, 1);
  assert.ok(tg.calls[0].url.includes("/botTOKEN123/sendMessage")); assert.strictEqual(tg.calls[0].body.chat_id, "42");
  assert.ok(tg.calls[0].body.text.includes("1600") && tg.calls[0].body.text.includes("طلب جديد رقم 1001"));
  assert.strictEqual(tg.calls[0].body.parse_mode, undefined);
  const [o] = await store.listOrders(10); assert.ok(o.notifiedAt);
});
test("نفس requestId مرتين = طلب واحد وإشعار واحد", async () => {
  const { service, store, tg } = await setup(); const p = P();
  const a = await service.placeOrder(p), b = await service.placeOrder(p);
  assert.strictEqual(a.orderNo, b.orderNo); assert.strictEqual((await store.listOrders(10)).length, 1); assert.strictEqual(tg.calls.length, 1);
});
test("طلبين متوازيين بنفس requestId = صف واحد", async () => {
  const { service, store } = await setup(); const p = P();
  await Promise.allSettled([service.placeOrder(p), service.placeOrder(p), service.placeOrder(p)]);
  assert.strictEqual((await store.listOrders(10)).length, 1);
});
test("فشل تليجرام: الطلب يفضل متسجّل ويترد نجاح، وإعادة المحاولة تبعته", async () => {
  const { service, store, tg } = await setup(1);
  const v = await service.placeOrder(P());
  assert.ok(v.orderNo); let [o] = await store.listOrders(10);
  assert.strictEqual(o.notifiedAt, null); assert.ok(o.notifyError.includes("telegram 500"));
  assert.strictEqual(await service.tryNotify(o.id, 0), true);
  [o] = await store.listOrders(10); assert.ok(o.notifiedAt); assert.strictEqual(o.notifyError, null); assert.strictEqual(tg.calls.length, 2);
  assert.strictEqual(await service.tryNotify(o.id, 0), false); assert.strictEqual(tg.calls.length, 2); // ما يتبعتش تاني
});
test("retryPending بيحترم الفاصل ويبعت المعلّق بس", async () => {
  const { service, store, tg } = await setup(1);
  await service.placeOrder(P());
  assert.strictEqual(await service.retryPending(), 0); // لسه جوّه فاصل ال30 ثانية
  assert.strictEqual(tg.calls.length, 1);
});
test("حد الطلبات: 5 لنفس الموبايل في 10 دقايق", async () => {
  const { service } = await setup();
  for (let i = 0; i < 5; i++) await service.placeOrder(P());
  await assert.rejects(service.placeOrder(P()), e => e.code === "rate_limited");
});
test("تنسيق إشعار تليجرام: استفسار وإجمالي", () => {
  const t = formatOrder({ orderNo: 7, items: [{ name: "عسل بالمكسرات", inquiry: true }, { name: "شمع عسل", size: "1 كيلو", qty: 1, linePrice: 200, inquiry: false }], total: 200, needsPricing: true, customer: { name: "س", phone: "01012345678", address: "", notes: "" } });
  assert.ok(t.includes("استفسار") && t.includes("إجمالي المنتجات المسعّرة: 200") && t.includes("محتاج تسعير"));
});
test("إعدادات ناقصة: configStatus بيرفض ومفيش حفظ", async () => {
  assert.strictEqual(configStatus({}).ok, false);
  assert.ok(configStatus({ ...ENV, ADMIN_PASSWORD: "short" }).missing.some(m => m.startsWith("ADMIN_PASSWORD")));
  assert.strictEqual(configStatus(ENV).ok, true);
  const res = mkRes(); const old = { ...process.env };
  for (const k of Object.keys(ENV)) delete process.env[k];
  await orderApi({ method: "POST", body: P() }, res);
  assert.strictEqual(res.code, 503); assert.strictEqual(res.body.ok, false);
  const r2 = mkRes(); await adminApi({ method: "GET", headers: {} }, r2); assert.strictEqual(r2.code, 503);
  Object.assign(process.env, old);
});
test("API: نجاح، رفض بيانات، رفض GET", async () => {
  const { store, tg } = await setup(); Object.assign(process.env, ENV);
  const ov = { store, fetchImpl: tg.fetchImpl };
  let res = mkRes(); await orderApi({ method: "POST", body: P() }, res, ov); assert.strictEqual(res.code, 200); assert.strictEqual(res.body.ok, true); assert.ok(Number.isInteger(res.body.order.orderNo));
  res = mkRes(); await orderApi({ method: "POST", body: P({ phone: "1" }) }, res, ov); assert.strictEqual(res.code, 400); assert.strictEqual(res.body.ok, false);
  res = mkRes(); await orderApi({ method: "GET" }, res, ov); assert.strictEqual(res.code, 405);
  res = mkRes(); await orderApi({ method: "POST", body: "{bad" }, res, ov); assert.strictEqual(res.code, 400);
});
test("الإدارة: كلمة سر، قائمة، تغيير حالة، إعادة إشعار", async () => {
  const { store, tg } = await setup(1); Object.assign(process.env, ENV);
  const ov = { store, fetchImpl: tg.fetchImpl, noDelay: true };
  await orderApi({ method: "POST", body: P() }, mkRes(), ov);
  let r = mkRes(); await adminApi({ method: "GET", headers: {} }, r, ov); assert.strictEqual(r.code, 401);
  r = mkRes(); await adminApi({ method: "GET", headers: { authorization: "Bearer wrong" } }, r, ov); assert.strictEqual(r.code, 401);
  const h = { authorization: "Bearer " + ENV.ADMIN_PASSWORD };
  r = mkRes(); await adminApi({ method: "GET", headers: h }, r, ov); assert.strictEqual(r.code, 200); assert.strictEqual(r.body.orders.length, 1);
  const id = r.body.orders[0].id;
  r = mkRes(); await adminApi({ method: "POST", headers: h, body: { action: "status", id, status: "confirmed" } }, r, ov); assert.strictEqual(r.body.order.status, "confirmed");
  r = mkRes(); await adminApi({ method: "POST", headers: h, body: { action: "status", id, status: "hax" } }, r, ov); assert.strictEqual(r.code, 400);
  r = mkRes(); await adminApi({ method: "POST", headers: h, body: { action: "renotify", id } }, r, ov); assert.strictEqual(r.body.sent, true);
});

// ---------- أمان ----------
test("نفس requestId بمحتوى مختلف = 409 ومفيش تسريب ولا تعديل", async () => {
  const { store, tg } = await setup(); Object.assign(process.env, ENV);
  const ov = { store, fetchImpl: tg.fetchImpl };
  const rid = "k".repeat(40);
  let r = mkRes(); await orderApi({ method: "POST", body: P({ requestId: rid, name: "صاحب الطلب", phone: "01099998888", address: "سر العنوان" }) }, r, ov); assert.strictEqual(r.code, 200);
  r = mkRes(); await orderApi({ method: "POST", body: P({ requestId: rid, name: "مهاجم", phone: "01011112222", items: [{ id: "wax", size: "1 كيلو", qty: 1 }] }) }, r, ov);
  assert.strictEqual(r.code, 409); assert.deepStrictEqual(Object.keys(r.body).sort(), ["error", "message", "ok"]);
  assert.ok(!JSON.stringify(r.body).includes("صاحب") && !JSON.stringify(r.body).includes("سر العنوان") && !JSON.stringify(r.body).includes("1001"));
  const all = await store.listOrders(10); assert.strictEqual(all.length, 1); assert.strictEqual(all[0].customer.name, "صاحب الطلب"); assert.strictEqual(tg.calls.length, 1);
});
test("سباق: نفس الرقم بمحتوى مختلف بالتوازي = صف واحد فقط والباقي بيترفض", async () => {
  const { service, store } = await setup(); const rid = "z".repeat(40);
  const res = await Promise.allSettled([1, 2, 3, 4].map(i => service.placeOrder(P({ requestId: rid, name: "ن" + i }))));
  assert.strictEqual((await store.listOrders(10)).length, 1);
  assert.ok(res.some(r => r.status === "fulfilled"));
});
test("حقن SQL وXSS في بيانات العميل بيتخزّن كنص ومش بيكسر حاجة", async () => {
  const { service, store, tg } = await setup();
  const evil = `x'); DROP TABLE orders;-- <img src=x onerror=alert(1)> <script>alert(2)</script> "&`;
  const v = await service.placeOrder(P({ name: evil, address: evil, notes: evil }));
  assert.ok(v.orderNo);
  const [o] = await store.listOrders(5); assert.ok(o.customer.name.includes("DROP TABLE")); assert.strictEqual((await store.listOrders(5)).length, 1);
  assert.strictEqual(tg.calls[0].body.parse_mode, undefined);
  await assert.rejects(store.setStatus(o.id, "new'; DROP TABLE orders;--"));
  assert.strictEqual((await store.listOrders(5)).length, 1);
});
test("الإدارة: قفل بعد 5 محاولات غلط من نفس العنوان، حتى الكلمة الصح بتتحجب، وبيتشارك عبر النسخ", async () => {
  const { store, tg } = await setup(); Object.assign(process.env, ENV);
  const ov = { store, fetchImpl: tg.fetchImpl, noDelay: true };
  const mk = pw => ({ method: "GET", headers: { authorization: "Bearer " + pw, "x-forwarded-for": "9.9.9.9" } });
  for (let i = 0; i < 5; i++) { const r = mkRes(); await adminApi(mk("wrong" + i), r, ov); assert.strictEqual(r.code, 401); }
  let r = mkRes(); await adminApi(mk(ENV.ADMIN_PASSWORD), r, ov); assert.strictEqual(r.code, 429); assert.strictEqual(r.headers["Retry-After"], "900");
  // عنوان تاني مش مقفول
  r = mkRes(); await adminApi({ method: "GET", headers: { authorization: "Bearer " + ENV.ADMIN_PASSWORD, "x-forwarded-for": "8.8.8.8" } }, r, ov); assert.strictEqual(r.code, 200);
});
test("الإدارة: حد عام عبر عناوين كتير", async () => {
  const { store, tg } = await setup(); Object.assign(process.env, ENV);
  const ov = { store, fetchImpl: tg.fetchImpl, noDelay: true };
  for (let i = 0; i < 60; i++) await store.recordAuthFailure("ip" + i);
  const r = mkRes(); await adminApi({ method: "GET", headers: { authorization: "Bearer " + ENV.ADMIN_PASSWORD, "x-forwarded-for": "7.7.7.7" } }, r, ov); assert.strictEqual(r.code, 429);
});
