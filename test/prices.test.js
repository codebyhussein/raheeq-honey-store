"use strict";
// اختبار مدخل Cloudflare Workers محليًا: PGlite بدل Neon، وتليجرام مزيّف، من غير شبكة خارجية.
const test = require("node:test"); const assert = require("node:assert");
const { PGlite } = require("@electric-sql/pglite");
const { createStore } = require("../lib/store");

const ENV = { DATABASE_URL: "postgres://local-test", TELEGRAM_BOT_TOKEN: "test-token", TELEGRAM_CHAT_ID: "1234567890", ADMIN_PASSWORD: "test-password-123" };
for (const [k, v] of Object.entries(ENV)) process.env[k] = v;

const base = { requestId: "w".repeat(40), name: "حسين", phone: "01012345678", address: "القاهرة", notes: "" };
const items = [{ id: "mawalih", size: "1 كيلو", qty: 1 }];

async function setup() {
  const worker = await import("../worker/worker.js");
  const store = createStore(new PGlite()); await store.init();
  const tgCalls = [];
  const fetchImpl = async (url, opt) => { tgCalls.push(JSON.parse(opt.body).text); return { ok: true, status: 200, json: async () => ({ ok: true }) }; };
  worker.__setStoreForTests(store);
  worker.__setFetchForTests(fetchImpl);
  const pending = [];
  const ctx = { waitUntil(p) { pending.push(p); } };
  const env = { ...ENV, ASSETS: { fetch: async (req) => new Response("STATIC:" + new URL(req.url).pathname, { status: 200 }) } };
  const call = (path, init = {}, ov = {}) =>
    worker.default.fetch(new Request("https://raheeq-test.workers.dev" + path, init), env, { ...ctx, ...ov, waitUntil: ctx.waitUntil });
  return { call, tgCalls, pending, store, fetchImpl };
}
// نحتاج fetchImpl داخل overrides: نبنيه داخل call
async function setupFull() {
  const s = await setup();
  const call = (path, init = {}, extraOv = {}) => {
    const ov = { fetchImpl: s.fetchImpl, noDelay: true, ...extraOv };
    const worker = null;
    return s.call(path, init, ov);
  };
  return { ...s, call };
}

const J = { "Content-Type": "application/json" };
test("أسعار قابلة للتعديل من الأدمن: الموقع والطلبات الجديدة بتاخد السعر الجديد", async () => {
  const { call, store, pending } = await setup();
  const adm = b => call("/api/admin", { method: "POST", headers: { ...J, Authorization: "Bearer " + ENV.ADMIN_PASSWORD }, body: JSON.stringify(b) });
  const get = async path => (await call(path)).json();
  let pr = await get("/api/prices");
  assert.strictEqual(pr.products.find(p => p.id === "mawalih").sizes[0].price, 200);
  assert.strictEqual(pr.products.find(p => p.id === "nuts").sizes[0].price, 280);
  // حجم مش موجود = مرفوض
  const place = (n, it) => call("/api/order", { method: "POST", headers: J, body: JSON.stringify({ ...base, requestId: String(n).repeat(40).slice(0, 40), items: it }) });
  assert.strictEqual((await place(1, [{ id: "nuts", size: "3 كيلو", qty: 1 }])).status, 400);
  // تعديل سعر الموالح
  assert.strictEqual((await adm({ action: "setPrice", productId: "mawalih", size: "1 كيلو", price: 250 })).status, 200);
  pr = await get("/api/prices"); assert.strictEqual(pr.products.find(p => p.id === "mawalih").sizes[0].price, 250);
  let r = await place(2, items); const j = await r.json(); await Promise.all(pending);
  assert.strictEqual(j.ok, true); assert.strictEqual(j.order.total, 250);
  // تعديل سعر المكسرات بيوصل للموقع والطلبات
  assert.strictEqual((await adm({ action: "setPrice", productId: "nuts", size: "1 كيلو", price: 400 })).status, 200);
  r = await place(3, [{ id: "nuts", size: "1 كيلو", qty: 2 }]); const k = await r.json(); await Promise.all(pending);
  assert.strictEqual(k.order.total, 800);
  // رفض أسعار غلط ومن غير باسورد
  assert.strictEqual((await adm({ action: "setPrice", productId: "mawalih", size: "1 كيلو", price: -5 })).status, 400);
  assert.strictEqual((await adm({ action: "setPrice", productId: "nope", size: "1 كيلو", price: 5 })).status, 400);
  assert.strictEqual((await call("/api/admin", { method: "POST", headers: J, body: JSON.stringify({ action: "setPrice", productId: "mawalih", size: "1 كيلو", price: 1 }) })).status, 401);
  // رجوع للسعر الأصلي
  await adm({ action: "setPrice", productId: "mawalih", size: "1 كيلو", price: null });
  pr = await get("/api/prices"); assert.strictEqual(pr.products.find(p => p.id === "mawalih").sizes[0].price, 200);
});
