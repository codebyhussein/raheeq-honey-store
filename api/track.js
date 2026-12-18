"use strict";
const { getRuntime } = require("../lib/runtime");
const { EVENT_NAMES } = require("../lib/store");
// تسجيل أحداث مجهولة (زيارة، ضغطة واتساب، إضافة للطلب). بيزوّد عدّاد يومي بس. مفيش IP ولا كوكيز.
module.exports = async function handler(req, res, overrides) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false });
  let b = req.body; try { if (typeof b === "string") b = JSON.parse(b); } catch (e) { b = null; }
  const name = b && typeof b.name === "string" ? b.name : "";
  if (!EVENT_NAMES.includes(name)) return res.status(400).json({ ok: false });
  const rt = getRuntime(process.env, overrides);
  if (!rt.cfg.ok) return res.status(200).json({ ok: true });
  try { await rt.store.recordEvent(name); } catch (e) { console.error("track failed", e && e.message); }
  return res.status(200).json({ ok: true });
};
