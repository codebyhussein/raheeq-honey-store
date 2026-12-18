"use strict";
// اشتراك النشرة: بيوصل على تليجرام المتجر على طول، ومفيش تخزين ومفيش قاعدة بيانات.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
module.exports = async function handler(req, res, overrides) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ ok: false, error: "method" }); }
  const env = (overrides && overrides.env) || process.env;
  const fetchImpl = (overrides && overrides.fetchImpl) || fetch;
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { return res.status(400).json({ ok: false, error: "bad_request" }); } }
  const email = String((body && body.email) || "").trim().slice(0, 120);
  if (!EMAIL.test(email)) return res.status(400).json({ ok: false, error: "email" });
  const token = env.TELEGRAM_BOT_TOKEN, chatId = env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return res.status(503).json({ ok: false, error: "not_configured" });
  const text = "اشتراك جديد في نشرة رحيق الدار:\n" + email;
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST", headers: { "content-type": "application/json" }, signal: ctl.signal,
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(`telegram ${r.status} ${j.description || ""}`.trim());
  } catch (e) {
    console.error("subscribe notify failed", e && e.message);
    return res.status(502).json({ ok: false, error: "notify" });
  } finally { clearTimeout(t); }
  return res.status(200).json({ ok: true });
};
