"use strict";
const crypto = require("crypto");
const { CATALOG, customSizesFor, customPrice, hasPrice } = require("./catalog");
const { normalizePhone, validPhone, digitsOf: phoneDigits } = require("./phone");

const MAX_ITEMS = 20, MAX_QTY = 99;
const AR = { "٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9","۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9" };

// الأرقام بتتوحّد في lib/phone.js: مصري وسعودي بأي صيغة، وأي دولة تانية زي ما هي.
const clean = (s, max) => String(s == null ? "" : s).replace(/\r/g, "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);

class OrderError extends Error { constructor(code, message) { super(message); this.code = code; } }

// بيرجع { items, total, needsPricing, customer } أو بيرمي OrderError. مفيش أي سعر بييجي من العميل.
function buildOrder(body, catalog = CATALOG) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new OrderError("bad_request", "الطلب مش مفهوم.");
  const requestId = String(body.requestId || "");
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(requestId)) throw new OrderError("bad_request", "الطلب مش مفهوم.");
  const name = clean(body.name, 80), phone = normalizePhone(body.phone);
  const address = clean(body.address, 200), notes = clean(body.notes, 400);
  if (!name) throw new OrderError("invalid_name", "اكتب اسمك من فضلك.");
  if (!validPhone(phone)) throw new OrderError("invalid_phone", "اكتب رقم موبايل صحيح: 01xxxxxxxxx أو +9665xxxxxxxx (٧ لـ ١٥ رقم).");
  const raw = Array.isArray(body.items) ? body.items : [];
  if (!raw.length) throw new OrderError("empty_cart", "ضيف منتج واحد على الأقل.");
  if (raw.length > MAX_ITEMS) throw new OrderError("too_many_items", "عدد المنتجات كبير.");

  const merged = new Map();
  for (const it of raw) {
    if (!it || typeof it !== "object") throw new OrderError("bad_item", "منتج غير معروف.");
    const p = catalog.find(x => x.id === it.id);
    if (!p) throw new OrderError("bad_item", "منتج غير معروف.");
    const qty = it.qty;
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) throw new OrderError("bad_qty", "الكمية غير صحيحة.");
    let entry;
    if (it.custom === true) {
      if (!customSizesFor(p.id).includes(it.size)) throw new OrderError("bad_item", "الحجم غير متاح.");
      const up = customPrice(p.id, it.size, catalog);
      entry = up == null
        ? { id: p.id, name: p.name, size: it.size, qty, unitPrice: null, linePrice: null, inquiry: true, custom: true }
        : { id: p.id, name: p.name, size: it.size, qty, unitPrice: up, linePrice: up * qty, inquiry: false, custom: true };
    } else if (it.inquiry === true) {
      entry = { id: p.id, name: p.name, size: null, qty: 1, unitPrice: null, linePrice: null, inquiry: true };
    } else {
      const s = p.sizes.find(x => x.label === it.size);
      if (!s || !hasPrice(s)) throw new OrderError("bad_item", "الحجم غير متاح.");
      entry = { id: p.id, name: p.name, size: s.label, qty, unitPrice: s.price, linePrice: s.price * qty, inquiry: false };
    }
    const key = `${entry.id}|${entry.size || ""}|${entry.custom ? "c" : entry.inquiry ? "q" : ""}`;
    const ex = merged.get(key);
    if (ex) {
      if (ex.inquiry && !ex.custom) continue;
      ex.qty += entry.qty; if (ex.qty > MAX_QTY) throw new OrderError("bad_qty", "الكمية غير صحيحة.");
      if (ex.unitPrice != null) ex.linePrice = ex.unitPrice * ex.qty;
    } else merged.set(key, entry);
  }
  const items = [...merged.values()];
  const priced = items.filter(i => !i.inquiry);
  const needsPricing = items.some(i => i.inquiry);
  const total = priced.length ? priced.reduce((s, i) => s + i.linePrice, 0) : null;
  const customer = { name, phone, address, notes };
  const payloadHash = crypto.createHash("sha256").update(JSON.stringify({ customer, items: items.map(i => [i.id, i.size, i.qty, i.inquiry, !!i.custom]) })).digest("hex");
  return { requestId, payloadHash, items, total, needsPricing, customer };
}
module.exports = { buildOrder, OrderError, normalizePhone, validPhone, phoneDigits };
