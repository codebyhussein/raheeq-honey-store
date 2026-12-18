"use strict";
function formatOrder(o) {
  const lines = o.items.map(i => i.custom && !i.inquiry
    ? `- [طلب مخصص] ${i.name}، ${i.size}، الكمية: ${i.qty}، ${i.linePrice} ج.م`
    : i.custom
    ? `- [طلب مخصص] ${i.name}، ${i.size}، الكمية: ${i.qty} (السعر محتاج تأكيد منك)`
    : i.inquiry
    ? `- ${i.name} (استفسار عن الأحجام والسعر)`
    : `- ${i.name}، ${i.size}، الكمية: ${i.qty}، ${i.linePrice} ج.م`);
  const out = [`طلب جديد رقم ${o.orderNo}`, "", ...lines, ""];
  if (o.total != null) out.push(o.needsPricing ? `إجمالي المنتجات المسعّرة: ${o.total} ج.م (من غير التوصيل ومن غير منتجات الاستفسار)` : `الإجمالي: ${o.total} ج.م (من غير التوصيل)`);
  if (o.needsPricing) out.push("فيه منتج محتاج تسعير منك.");
  out.push("", `الاسم: ${o.customer.name}`, `الموبايل: ${o.customer.phone}`, `العنوان: ${o.customer.address || "لا يوجد"}`, `ملاحظات: ${o.customer.notes || "لا يوجد"}`);
  return out.join("\n");
}
// تليجرام: نص عادي من غير parse_mode، عشان كلام العميل ما يتفسّرش كتنسيق.
async function sendTelegram(order, { token, chatId, fetchImpl = fetch }) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST", headers: { "content-type": "application/json" }, signal: ctl.signal,
      body: JSON.stringify({ chat_id: chatId, text: formatOrder(order), disable_web_page_preview: true })
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.ok) throw new Error(`telegram ${res.status} ${j.description || ""}`.trim());
  } finally { clearTimeout(t); }
}
module.exports = { sendTelegram, formatOrder };
