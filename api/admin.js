"use strict";
const { getRuntime } = require("../lib/runtime");
const { safeEqual } = require("../lib/service");
const { STATUSES, EXPENSE_KINDS } = require("../lib/store");
const { CATALOG, GRAMS } = require("../lib/catalog");
const crypto = require("crypto");

const PER_IP_MAX = 5, PER_IP_WINDOW_MIN = 15, GLOBAL_MAX = 60, GLOBAL_WINDOW_MIN = 60;
function clientKey(req) {
  const h = req.headers || {};
  const ip = String(h["x-real-ip"] || String(h["x-forwarded-for"] || "").split(",")[0].trim() || (req.socket && req.socket.remoteAddress) || "unknown");
  return crypto.createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

module.exports = async function handler(req, res, overrides) {
  res.setHeader("Cache-Control", "no-store");
  const rt = getRuntime(process.env, overrides);
  if (!rt.cfg.ok) return res.status(503).json({ ok: false, error: "not_configured", missing: rt.cfg.missing });
  // الحماية من تخمين كلمة السر محفوظة في قاعدة البيانات، فبتشتغل عبر كل نسخ السيرفر.
  // الفحص بيتم قبل مقارنة الكلمة، فحتى الكلمة الصح بتتحجب أثناء الإغلاق.
  const key = clientKey(req);
  try {
    if ((await rt.store.countAuthFailures(key, PER_IP_WINDOW_MIN)) >= PER_IP_MAX || (await rt.store.countAuthFailures(null, GLOBAL_WINDOW_MIN)) >= GLOBAL_MAX) {
      res.setHeader("Retry-After", "900");
      return res.status(429).json({ ok: false, error: "locked" });
    }
    const auth = String(req.headers.authorization || "");
    const pass = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!pass || !safeEqual(pass, process.env.ADMIN_PASSWORD)) {
      await rt.store.recordAuthFailure(key);
      await new Promise(r => setTimeout(r, overrides && overrides.noDelay ? 0 : 800));
      return res.status(401).json({ ok: false, error: "unauthorized" });
    }
  } catch (e) { console.error("admin auth failed", e && e.message); return res.status(500).json({ ok: false, error: "server" }); }
  try {
    if (req.method === "GET") {
      await rt.service.retryPending(5);
      return res.status(200).json({ ok: true, orders: await rt.store.listOrders(500), stats: await rt.store.eventStats(130), costs: await rt.store.listCosts(), expenses: await rt.store.listExpenses(), catalog: CATALOG, prices: await rt.store.listPrices(), grams: GRAMS });
    }
    if (req.method === "POST") {
      let b = req.body; if (typeof b === "string") b = JSON.parse(b);
      const money = v => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= 1000000 ? Math.round(n * 100) / 100 : null; };
      if (b && b.action === "setCost") {
        const p = CATALOG.find(x => x.id === b.productId), sz = p && p.sizes.find(x => x.label === b.size);
        const c = b.cost === null || b.cost === "" ? null : money(b.cost);
        if (!sz || (b.cost !== null && b.cost !== "" && c == null)) return res.status(400).json({ ok: false, error: "bad_request" });
        await rt.store.setCost(p.id, sz.label, c); return res.status(200).json({ ok: true, costs: await rt.store.listCosts() });
      }
      if (b && b.action === "setPrice") {
        const p = CATALOG.find(x => x.id === b.productId), sz = p && p.sizes.find(x => x.label === b.size);
        const empty = b.price === null || b.price === "";
        const pr = empty ? null : Number(b.price);
        if (!sz || (!empty && !(Number.isInteger(pr) && pr > 0 && pr <= 100000))) return res.status(400).json({ ok: false, error: "bad_request" });
        await rt.store.setPrice(p.id, sz.label, pr); return res.status(200).json({ ok: true, prices: await rt.store.listPrices() });
      }
      if (b && b.action === "addExpense") {
        const a = money(b.amount), name = String(b.name || "").trim();
        if (!name || a == null || !EXPENSE_KINDS.includes(b.kind)) return res.status(400).json({ ok: false, error: "bad_request" });
        const day = /^\d{4}-\d{2}-\d{2}$/.test(String(b.day || "")) ? String(b.day) : null;
        await rt.store.addExpense(name, a, b.kind, day); return res.status(200).json({ ok: true, expenses: await rt.store.listExpenses() });
      }
      if (b && b.action === "deleteExpense") {
        const eid = Number(b.id); if (!Number.isInteger(eid)) return res.status(400).json({ ok: false, error: "bad_request" });
        await rt.store.deleteExpense(eid); return res.status(200).json({ ok: true, expenses: await rt.store.listExpenses() });
      }
      if (b && b.action === "addManualOrder") {
        const name = String(b.name || "").trim().slice(0, 80), phone = String(b.phone || "").trim().slice(0, 20);
        const src = Array.isArray(b.items) ? b.items : [];
        if (!name || !/^[0-9+]{8,16}$/.test(phone) || !src.length || src.length > 20 || !STATUSES.includes(b.status || "delivered")) return res.status(400).json({ ok: false, error: "bad_request" });
        const items = []; let total = 0;
        for (const it of src) {
          const p = CATALOG.find(x => x.id === it.id), qty = Number(it.qty), price = money(it.linePrice);
          if (!p || !Number.isInteger(qty) || qty < 1 || qty > 100 || price == null || !GRAMS[it.size]) return res.status(400).json({ ok: false, error: "bad_request" });
          items.push({ id: p.id, name: p.name, size: it.size, qty, linePrice: price, custom: !p.sizes.some(z => z.label === it.size) });
          total += price;
        }
        const col = b.collected == null || b.collected === "" ? null : money(b.collected);
        const o = await rt.store.createManualOrder({ name, phone, address: String(b.address || "").slice(0, 200), notes: String(b.notes || "").slice(0, 300), items, total, status: b.status || "delivered", collected: col });
        return res.status(200).json({ ok: true, order: o });
      }
      const id = Number(b && b.id);
      if (!Number.isInteger(id)) return res.status(400).json({ ok: false, error: "bad_request" });
      if (b.action === "setPrices") {
        const o0 = await rt.store.getOrder(id); if (!o0) return res.status(404).json({ ok: false, error: "not_found" });
        const arr = Array.isArray(b.prices) ? b.prices : [];
        if (arr.length !== o0.items.length) return res.status(400).json({ ok: false, error: "bad_request" });
        const prices = arr.map(v => (v === null || v === "") ? null : money(v));
        if (prices.some((v, i) => v == null && arr[i] !== null && arr[i] !== "")) return res.status(400).json({ ok: false, error: "bad_request" });
        const col = b.collected === null || b.collected === "" || b.collected === undefined ? null : money(b.collected);
        if (col == null && b.collected !== null && b.collected !== "" && b.collected !== undefined) return res.status(400).json({ ok: false, error: "bad_request" });
        const o = await rt.store.setOrderPrices(id, prices.some(v => v != null) ? prices : null, col);
        return res.status(200).json({ ok: true, order: o });
      }
      if (b.action === "status") {
        if (!STATUSES.includes(b.status)) return res.status(400).json({ ok: false, error: "bad_request" });
        const o = await rt.store.setStatus(id, b.status);
        return o ? res.status(200).json({ ok: true, order: o }) : res.status(404).json({ ok: false, error: "not_found" });
      }
      if (b.action === "renotify") {
        const sent = await rt.service.tryNotify(id, 0);
        return res.status(200).json({ ok: true, sent, order: await rt.store.getOrder(id) });
      }
    }
    return res.status(400).json({ ok: false, error: "bad_request" });
  } catch (e) { console.error("admin failed", e && e.message); return res.status(500).json({ ok: false, error: "server" }); }
};
