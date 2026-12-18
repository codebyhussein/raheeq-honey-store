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

test("worker: صفحة ثابتة بتتقدّم من الأصول مع هيدرز الأمان", async () => {
  const { call } = await setupFull();
  const r = await call("/");
  assert.strictEqual(r.status, 200);
  assert.strictEqual(await r.text(), "STATIC:/");
  assert.strictEqual(r.headers.get("X-Content-Type-Options"), "nosniff");
  assert.strictEqual(r.headers.get("Referrer-Policy"), "strict-origin-when-cross-origin");
});

test("worker: /admin بياخد هيدرز الحماية", async () => {
  const { call } = await setupFull();
  const r = await call("/admin");
  assert.strictEqual(r.headers.get("X-Frame-Options"), "DENY");
  assert.strictEqual(r.headers.get("Cache-Control"), "no-store");
});

test("worker: طلب كامل عبر /api/order بيتسجّل وبيبعت إشعار", async () => {
  const { call, tgCalls } = await setupFull();
  const post = (b) => call("/api/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
  const r = await post({ ...base, items });
  const j = await r.json();
  assert.strictEqual(r.status, 200); assert.strictEqual(j.ok, true);
  assert.strictEqual(j.order.orderNo, 1001); assert.strictEqual(j.order.total, 200);
  assert.strictEqual(tgCalls.length, 1); assert.ok(tgCalls[0].includes("1001"));
  // نفس requestId = نفس الطلب، مفيش إشعار تاني
  const r2 = await post({ ...base, items });
  const j2 = await r2.json();
  assert.strictEqual(j2.order.orderNo, 1001); assert.strictEqual(tgCalls.length, 1);
});

test("worker: رفض method غلط وطلب فاضي", async () => {
  const { call } = await setupFull();
  assert.strictEqual((await call("/api/order")).status, 405);
  const r = await call("/api/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  assert.strictEqual(r.status, 400);
});

test("worker: الإدارة من غير/مع كلمة السر", async () => {
  const { call } = await setupFull();
  const un = await call("/api/admin");
  assert.strictEqual(un.status, 401);
  const ok = await call("/api/admin", { headers: { Authorization: "Bearer " + ENV.ADMIN_PASSWORD } });
  const j = await ok.json();
  assert.strictEqual(ok.status, 200); assert.strictEqual(j.ok, true); assert.ok(Array.isArray(j.orders));
});

test("worker: تتبّع مجهول يتسجّل ويظهر في الإدارة، واسم غلط مرفوض", async () => {
  const { call } = await setupFull();
  const post = (name) => call("/api/track", { method: "POST", body: JSON.stringify({ name }) });
  assert.equal((await post("visit")).status, 200); assert.equal((await post("visit")).status, 200); assert.equal((await post("wa_footer")).status, 200);
  assert.equal((await post("evil")).status, 400);
  assert.equal((await call("/api/track")).status, 405);
  const r = await call("/api/admin", { headers: { authorization: "Bearer test-password-123" } });
  const j = await r.json();
  assert.equal(j.stats.find(x => x.name === "visit").n, 2); assert.equal(j.stats.find(x => x.name === "wa_footer").n, 1);
});
