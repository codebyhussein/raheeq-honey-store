"use strict";
const test = require("node:test");
const assert = require("node:assert");
const subscribe = require("../api/subscribe.js");

function fakeRes() {
  const out = { statusCode: 200, headers: {}, body: null };
  const res = {
    setHeader(k, v) { out.headers[k] = v; },
    status(c) { out.statusCode = c; return res; },
    json(o) { out.body = o; return res; }
  };
  return { res, out };
}

test("subscribe: بيبعت الإيميل على تليجرام ويرجّع ok", async () => {
  const calls = [];
  const fetchImpl = async (url, opts) => { calls.push({ url, body: JSON.parse(opts.body) }); return { ok: true, json: async () => ({ ok: true }) }; };
  const { res, out } = fakeRes();
  await subscribe({ method: "POST", body: JSON.stringify({ email: "a@b.co" }) }, res, { env: { TELEGRAM_BOT_TOKEN: "t", TELEGRAM_CHAT_ID: "1" }, fetchImpl });
  assert.equal(out.statusCode, 200);
  assert.deepEqual(out.body, { ok: true });
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /sendMessage$/);
  assert.match(calls[0].body.text, /a@b\.co/);
});

test("subscribe: إيميل غلط بيترفض من غير ما يبعت حاجة", async () => {
  let called = false;
  const fetchImpl = async () => { called = true; return { ok: true, json: async () => ({ ok: true }) }; };
  const { res, out } = fakeRes();
  await subscribe({ method: "POST", body: JSON.stringify({ email: "nope" }) }, res, { env: { TELEGRAM_BOT_TOKEN: "t", TELEGRAM_CHAT_ID: "1" }, fetchImpl });
  assert.equal(out.statusCode, 400);
  assert.equal(called, false);
});

test("subscribe: لو تليجرام رفض، بيرجّع 502", async () => {
  const fetchImpl = async () => ({ ok: false, status: 404, json: async () => ({ ok: false, description: "Not Found" }) });
  const { res, out } = fakeRes();
  await subscribe({ method: "POST", body: JSON.stringify({ email: "a@b.co" }) }, res, { env: { TELEGRAM_BOT_TOKEN: "t", TELEGRAM_CHAT_ID: "1" }, fetchImpl });
  assert.equal(out.statusCode, 502);
});

test("subscribe: GET مرفوض", async () => {
  const { res, out } = fakeRes();
  await subscribe({ method: "GET" }, res, { env: {} });
  assert.equal(out.statusCode, 405);
});
