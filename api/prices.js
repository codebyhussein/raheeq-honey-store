"use strict";
const { getRuntime } = require("../lib/runtime");
const { CATALOG, applyPrices } = require("../lib/catalog");
const { livePrices } = require("../lib/staging");
// أسعار البيع الحالية للموقع العام (من الأدمن لو اتعدّلت). سعر null = "السعر قريبًا". مفيش أي بيانات تانية.
module.exports = async function handler(req, res, overrides) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ ok: false });
  const env = (overrides && overrides.env) || process.env || {};
  const staging = String(env.ORDER_STAGING || "") === "1";
  let list = [];
  // على الستيدج: نفس أسعار المتجر الحي بالظبط (مفيش قاعدة بيانات على عامل المعاينة).
  if (staging) {
    list = await livePrices(overrides && overrides.fetchImpl, env);
  }
  if (!list.length) { try { const rt = getRuntime(process.env, overrides); if (rt.cfg.ok && rt.store.listPrices) list = await rt.store.listPrices(); } catch (e) { console.error("prices failed", e && e.message); } }
  const cat = applyPrices(CATALOG, list);
  return res.status(200).json({ ok: true, products: cat.map(p => ({ id: p.id, sizes: p.sizes.map(z => ({ label: z.label, price: z.price == null ? null : z.price })) })) });
};
