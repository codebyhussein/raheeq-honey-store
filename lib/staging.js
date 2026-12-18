"use strict";
// على الستيدج بس: بنجيب الأسعار من برودكشن عشان الكتالوج والأسعار يبقوا متطابقين تمامًا
// (عامل المعاينة مش متصل بقاعدة البيانات، فبيقرأ نفس الأرقام اللي الزائر شايفها في المتجر الحي).
const LIVE = "https://store.raheeq.workers.dev/api/prices";
async function livePrices(fetchImpl, env) {
  try {
    let r;
    if (env && env.PRICES_API && typeof env.PRICES_API.fetch === "function") {
      r = await env.PRICES_API.fetch("https://store.internal/api/prices", { headers: { accept: "application/json" } });
    } else {
      r = await (fetchImpl || fetch)(LIVE, { headers: { accept: "application/json" } });
    }
    if (!r.ok) return [];
    const j = await r.json();
    if (!j || !j.ok || !Array.isArray(j.products)) return [];
    const out = [];
    j.products.forEach(p => (p.sizes || []).forEach(s => out.push({ productId: p.id, size: s.label, price: s.price == null ? null : Number(s.price) })));
    return out.filter(x => x.price != null);
  } catch (e) { return []; }
}
module.exports = { livePrices, LIVE };
