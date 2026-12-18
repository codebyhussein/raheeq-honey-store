"use strict";
const crypto = require("crypto");
const { buildOrder, OrderError } = require("./order");
const { CATALOG, applyPrices } = require("./catalog");
const { sendTelegram } = require("./notify");

// بنتحقق من الإعدادات كلها. لو ناقص أي حاجة الموقع بيرفض الطلبات (503) بدل ما يتظاهر إنه قبلها.
function configStatus(env) {
  const missing = [];
  if (!env.DATABASE_URL) missing.push("DATABASE_URL");
  if (!env.TELEGRAM_BOT_TOKEN) missing.push("TELEGRAM_BOT_TOKEN");
  if (!env.TELEGRAM_CHAT_ID) missing.push("TELEGRAM_CHAT_ID");
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12) missing.push("ADMIN_PASSWORD (12 حرف على الأقل)");
  return { ok: missing.length === 0, missing };
}

function makeService({ store, env, fetchImpl, waitUntil }) {
  const notifyCfg = { token: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID, fetchImpl };
  async function tryNotify(id, gap = 0) {
    const claimed = await store.claimForNotify(id, gap);
    if (!claimed) return false;
    try { await sendTelegram(claimed, notifyCfg); await store.markNotified(id); return true; }
    catch (e) { await store.markNotifyFailed(id, e.message); return false; }
  }
  async function retryPending(limit = 5) {
    const pend = await store.pendingNotifications(limit);
    let sent = 0;
    for (const o of pend) if (await tryNotify(o.id, 30)) sent++;
    return sent;
  }
  async function placeOrder(body) {
    let overrides = []; try { overrides = store.listPrices ? await store.listPrices() : []; } catch (e) { console.error("prices failed", e && e.message); }
    const built = buildOrder(body, applyPrices(CATALOG, overrides));
    const existing = await store.findByRequestId(built.requestId);
    if (existing) {
      // نفس الرقم المميّز بمحتوى مختلف = تعارض. مفيش بيانات طلب تاني بترجع ومفيش تعديل.
      if (existing.payloadHash !== built.payloadHash) throw new OrderError("conflict", "الطلب ده اتسجّل قبل كده بمحتوى مختلف.");
      return publicView(existing);
    }
    if ((await store.recentCountByPhone(built.customer.phone, 10)) >= 5) throw new OrderError("rate_limited", "طلبات كتير في وقت قصير. جرّب بعد شوية.");
    const { order, duplicate } = await store.createOrder(built);
    if (duplicate && order.payloadHash !== built.payloadHash) throw new OrderError("conflict", "الطلب ده اتسجّل قبل كده بمحتوى مختلف.");
    if (!duplicate) await tryNotify(order.id, 0);
    // في Workers: ctx.waitUntil بيضمن إن المحاولات تكمل بعد الرد. في باقي المنصات نفس السلوك القديم.
    const more = retryPending(3).catch(() => {});
    if (waitUntil) waitUntil(more);
    return publicView(order);
  }
  return { placeOrder, retryPending, tryNotify };
}
function publicView(o) {
  return { orderNo: o.orderNo, items: o.items.map(i => ({ name: i.name, size: i.size, qty: i.qty, linePrice: i.linePrice, inquiry: i.inquiry, custom: !!i.custom })), total: o.total, needsPricing: o.needsPricing };
}
function safeEqual(a, b) {
  const x = crypto.createHash("sha256").update(String(a)).digest(), y = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}
module.exports = { configStatus, makeService, publicView, safeEqual };
