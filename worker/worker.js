// مدخل Cloudflare Workers: نفس منطق api/ وlib/ زي ما هو.
// الفروق عن Netlify/Vercel:
// - التخزين: درايفر @neondatabase/serverless (HTTP) بدل pg (TCP مش متاح في Workers).
// - process.env بيتملّى تلقائيًا من متغيرات/أسرار العامل لما nodejs_compat متفعّل.
// - retryPending بعد الرد بيتحط في ctx.waitUntil عشان العامل ما يقفلوش في النص.
import { neon } from "@neondatabase/serverless";
import { createStore } from "../lib/store.js";
import orderHandler from "../api/order.js";
import adminHandler from "../api/admin.js";
import trackHandler from "../api/track.js";
import pricesHandler from "../api/prices.js";
import assistantHandler from "../api/assistant.js";
import subscribeHandler from "../api/subscribe.js";

let cachedStore = null;
let storeOverride = null;
let fetchOverride = null;
// للاختبار المحلي فقط: حقن مخزن بديل (PGlite) بدل Neon، وfetch مزيّف لتليجرام.
export function __setStoreForTests(s) { storeOverride = s; }
export function __setFetchForTests(f) { fetchOverride = f; }

function getStore(env) {
  if (storeOverride) return storeOverride;
  if (!env.DATABASE_URL) return undefined; // الإعدادات الناقصة بترجع 503 من المعالج
  if (!cachedStore) {
    const sql = neon(env.DATABASE_URL);
    const db = { query: async (text, params) => ({ rows: await sql.query(text, params) }) };
    cachedStore = createStore(db);
  }
  return cachedStore;
}

// تحويل طلب Fetch لشكل (req,res) اللي بتستخدمه دوال api/، وردّهم لـ Response.
function shim(handler, overrides) {
  return async (request) => {
    const headers = {};
    request.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
    const ip = request.headers.get("cf-connecting-ip");
    if (ip) headers["x-real-ip"] = ip;
    let body;
    if (request.method !== "GET" && request.method !== "HEAD") body = await request.text();
    const req = { method: request.method, headers, body: body || undefined };
    const out = { statusCode: 200, headers: {}, body: "" };
    const res = {
      setHeader(k, v) { out.headers[k] = String(v); },
      status(c) { out.statusCode = c; return res; },
      json(o) { out.headers["Content-Type"] = "application/json; charset=utf-8"; out.body = JSON.stringify(o); return res; },
    };
    await handler(req, res, overrides);
    return new Response(out.body, { status: out.statusCode, headers: out.headers });
  };
}

const SECURITY_HEADERS = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" };
const ADMIN_HEADERS = { ...SECURITY_HEADERS, "X-Frame-Options": "DENY", "Cache-Control": "no-store" };

function withHeaders(response, extra) {
  const r = new Response(response.body, response);
  for (const [k, v] of Object.entries(extra)) r.headers.set(k, v);
  return r;
}

export default {
  async fetch(request, env, ctx) {
    const p = new URL(request.url).pathname;
    const overrides = { store: getStore(env), env, fetchImpl: fetchOverride || undefined, waitUntil: (pr) => ctx.waitUntil(pr) };
    try {
      if (p === "/api/order") return await shim(orderHandler, overrides)(request);
      if (p === "/api/track") return await shim(trackHandler, overrides)(request);
      if (p === "/api/prices") return await shim(pricesHandler, overrides)(request);
      if (p === "/api/admin") return await shim(adminHandler, overrides)(request);
      if (p === "/api/assistant") return await shim(assistantHandler, overrides)(request);
      if (p === "/api/subscribe") return await shim(subscribeHandler, overrides)(request);
      if (p === "/admin" || p === "/admin/" || p.startsWith("/admin/")) {
        return withHeaders(await env.ASSETS.fetch(request), ADMIN_HEADERS);
      }
      return withHeaders(await env.ASSETS.fetch(request), SECURITY_HEADERS);
    } catch (e) {
      console.error("worker failed", e && e.message);
      return Response.json({ ok: false, error: "server" }, { status: 500 });
    }
  },
};

// build marker 1797502507
