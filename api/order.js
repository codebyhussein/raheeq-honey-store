"use strict";
const { getRuntime } = require("../lib/runtime");
const { OrderError, buildOrder } = require("../lib/order");
const { CATALOG, applyPrices } = require("../lib/catalog");
const { publicView } = require("../lib/service");
const { livePrices } = require("../lib/staging");

// وضع الستيدج: بيمشي نفس التحقق والحساب بالظبط، بس مفيش كتابة في قاعدة البيانات ومفيش إشعار تليجرام.
// بيتفعّل بمتغير ORDER_STAGING=1 على عامل المعاينة بس، فبرودكشن ما بيتأثرش.
let stagingSeq = 0;

module.exports = async function handler(req, res, overrides) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ ok: false, error: "method" }); }
  const env = (overrides && overrides.env) || process.env;
  const staging = String(env.ORDER_STAGING || "") === "1";
  const rt = getRuntime(process.env, overrides);
  if (!staging && !rt.cfg.ok) return res.status(503).json({ ok: false, error: "not_configured" });
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { return res.status(400).json({ ok: false, error: "bad_request" }); } }
  if (staging) {
    try {
      let prices = []; try { if (rt.store && rt.store.listPrices) prices = await rt.store.listPrices(); } catch (e) { /* الكتالوج الأساسي */ }
      if (!prices.length) prices = await livePrices(overrides && overrides.fetchImpl, env);
      const built = buildOrder(body, applyPrices(CATALOG, prices));
      stagingSeq = (stagingSeq + 1) % 900;
      const view = publicView({ ...built, orderNo: 90000 + (Date.now() % 10000) });
      return res.status(200).json({ ok: true, staging: true, order: view });
    } catch (e) {
      if (e instanceof OrderError) return res.status(e.code === "rate_limited" ? 429 : e.code === "conflict" ? 409 : 400).json({ ok: false, error: e.code, message: e.message });
      console.error("staging order failed", e && e.message);
      return res.status(500).json({ ok: false, error: "server" });
    }
  }
  try {
    const order = await rt.service.placeOrder(body);
    return res.status(200).json({ ok: true, order });
  } catch (e) {
    if (e instanceof OrderError) return res.status(e.code === "rate_limited" ? 429 : e.code === "conflict" ? 409 : 400).json({ ok: false, error: e.code, message: e.message });
    console.error("order failed", e && e.message);
    return res.status(500).json({ ok: false, error: "server" });
  }
};
