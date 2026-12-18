"use strict";
// سيرفر محلي للتجربة بس: بيقدّم الموقع + API الحقيقي على Postgres في الذاكرة وتليجرام مزيّف. مش للنشر.
const http = require("http"), fs = require("fs"), path = require("path");
const { PGlite } = require("@electric-sql/pglite");
const { createStore } = require("../lib/store");
const mode = process.argv[2] || "ok"; const port = +process.argv[3] || 8123;
const ROOT = path.join(__dirname, "..", "public");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
const tgLog = [];
(async () => {
  const store = createStore(new PGlite()); await store.init();
  if (mode === "ok") Object.assign(process.env, { DATABASE_URL: "x", TELEGRAM_BOT_TOKEN: "T", TELEGRAM_CHAT_ID: "1", ADMIN_PASSWORD: "correct-horse-battery" });
  const fetchImpl = async (u, o) => { tgLog.push(JSON.parse(o.body).text); return { ok: true, status: 200, json: async () => ({ ok: true }) }; };
  // موديل مزيّف للتجربة المحلية بس: تصنيف بسيط بالكلمات، عشان نختبر الشات كله من غير مفتاح API.
  const llmStub = async (sys, msgs, cat) => {
    const last = msgs[msgs.length - 1].content;
    const ids = cat.map(p => p.id);
    const hit = ids.filter(id => last.includes(cat.find(p => p.id === id).name.replace("عسل ", "")));
    const orderish = /طلب|عايز|عاوز|اشتري|أشتري|هات|محتاج/.test(last);
    let intent = "other", reply = "مش متأكد إني فهمت قصدك. تحب أساعدك في الأسعار ولا الطلب؟";
    if (orderish) { intent = "order"; reply = hit.length ? "تمام، هجهزلك الطلب." : "تحب تطلب إيه؟"; }
    else if (/بكام|سعر|أسعار|اسعار/.test(last)) { intent = "price"; reply = "الأسعار بالجنيه ومن غير التوصيل: " + cat.filter(p => p.price != null).map(p => p.name + " " + p.price).join("، "); }
    else if (/توصيل|شحن/.test(last)) { intent = "delivery"; reply = "مصاريف التوصيل بتتحدد حسب المنطقة وبتتأكد على واتساب قبل الشحن."; }
    else if (/أكثر|اكثر|مبيع/.test(last)) { intent = "bestseller"; reply = "عسل الموالح هو الأكثر مبيعًا عندنا."; }
    else if (hit.length) { intent = "product_info"; const p = cat.find(x => x.id === hit[0]); reply = p.name + ": " + p.taste + "، " + p.use + "."; }
    else if (/اهلا|أهلا|هاي|سلام|صباح|مساء/.test(last)) { intent = "greet"; reply = "أهلًا بيك في رحيق الدار."; }
    return JSON.stringify({ intent, products: hit, qty: {}, reply, source_ids: [] });
  };
  const order = require("../api/order"), admin = require("../api/admin"), track = require("../api/track"), prices = require("../api/prices"), assistant = require("../api/assistant");
  http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://x");
    if (u.pathname === "/__tg") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(tgLog)); }
    if (u.pathname === "/__db") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(await store.listOrders(50))); }
    if (u.pathname === "/api/order" || u.pathname === "/api/admin" || u.pathname === "/api/track" || u.pathname === "/api/prices" || u.pathname === "/api/assistant") {
      let data = ""; for await (const c of req) data += c;
      const r = Object.assign(res, { status(c) { res.statusCode = c; return res; }, json(b) { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(b)); } });
      req.body = data ? JSON.parse(data) : undefined;
      if (mode === "slow") await new Promise(x => setTimeout(x, 300));
      if (mode === "drop") return req.destroy();
      if (u.pathname === "/api/assistant") return assistant(req, r, { store, fetchImpl, env: process.env, llm: llmStub });
      return (u.pathname === "/api/order" ? order : u.pathname === "/api/track" ? track : u.pathname === "/api/prices" ? prices : admin)(req, r, { store, fetchImpl, noDelay: true });
    }
    let p = u.pathname === "/" ? "/index.html" : u.pathname; if (p === "/admin") p = "/admin.html";
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end("nf"); }
    res.setHeader("content-type", MIME[path.extname(f)] || "application/octet-stream"); res.end(fs.readFileSync(f));
  }).listen(port, () => console.log("listening", port, mode));
})();
