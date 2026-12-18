"use strict";
/**
 * بنك معرفة مساعد رحيق — منقول من ملف المحتوى المعتمد data/knowledge-bank.json
 * (48 بطاقة «هل تعلم» بمصادرها، 34 سؤال وجواب معتمد، 8 منتجات، قواعد المساعد).
 * الأسعار هنا صورة وقت المراجعة؛ السعر اللي بيتعرض أو يتأكد بيتقرأ لايف من كتالوج المتجر.
 */
const bank = require("../data/knowledge-bank.json");

// ربط معرّفات البنك بمعرّفات المتجر في الموقع.
const ID_MAP = { citrus: "mawalih", clover: "bersim", sidr: "sidr", mix: "khalta", nut: "nuts", wax: "wax", royal_jelly: "royal", pollen: "pollen" };

const SOURCES = bank.sources;

const FACTS = (bank.did_you_know || []).map(f => ({
  id: f.id,
  text: (f.text || "").trim(),
  // اسم المصدر الخارجي ولينكه بس (زي ما القايمة المسموح بها بتقول) — مفيش sections داخلية
  source: f.source && f.source.url ? { label: f.source.name, url: f.source.url } : null,
}));

/* قايمة الحقول المسموح تظهر للعميل، جاية من البنك نفسه (review_notes.runtime_visibility_allowlist).
   أي حقل مش في القايمة (seller_gaps، review_notes، source_ids…) ممنوع يدخل في أي رد أو برومبت. */
const ALLOW = (bank.review_notes && bank.review_notes.runtime_visibility_allowlist) || {
  products: ["name", "what_it_is", "taste_and_colour", "use", "benefits_and_limits", "audience", "storage", "resolved_catalogue_price_and_pack"],
  faqs: ["question", "answer"],
  facts: ["text"],
};
const PRODUCT_FIELDS = ALLOW.products || [];
const FAQ_FIELDS = ALLOW.faqs || [];
const pick = (c, field) => (PRODUCT_FIELDS.indexOf(field) >= 0 ? c[field] : undefined);
const clean = v => {
  if (v == null) return null;
  if (typeof v === "string") { const t = v.trim(); return t ? t : null; }
  if (Array.isArray(v)) return v.length ? v : null;
  if (typeof v === "object") { const o = {}; for (const k of Object.keys(v)) { const t = clean(v[k]); if (t != null) o[k] = t; } return Object.keys(o).length ? o : null; }
  return v;
};

const PRODUCTS = bank.catalogue.map(c => ({
  id: ID_MAP[c.id] || c.id,
  bankId: c.id,
  name: clean(pick(c, "name")),
  pack: c.displayed_pack || null,
  snapshotPrice: c.catalogue_price_egp != null ? c.catalogue_price_egp : c.displayed_price_egp,
  what: clean(pick(c, "what_it_is")),
  taste: clean(pick(c, "taste_and_colour")),
  use: clean(pick(c, "use")),
  limits: clean(pick(c, "benefits_and_limits")),
  audience: clean(pick(c, "audience")),
  storage: clean(pick(c, "storage")),
}));

const QA = bank.faqs.map(f => {
  const q = {};
  if (FAQ_FIELDS.indexOf("question") >= 0) q.q = clean(f.question);
  if (FAQ_FIELDS.indexOf("answer") >= 0) q.a = clean(f.answer);
  return Object.assign(q, {
    id: f.id,
    mode: f.response_mode || null,                 // verbatim = تتقال بالنص زي ما هي
    priceBinding: (f.price_bindings && f.price_bindings.price) ? (ID_MAP[f.price_bindings.price] || f.price_bindings.price) : null,
    livePriceLine: f.live_price_line ? Object.assign({}, f.live_price_line, { product_id: ID_MAP[f.live_price_line.product_id] || f.live_price_line.product_id }) : null,
  });
});

const RULES = {
  bestsellerId: "mawalih", // إفادة صاحب المتجر فقط، من غير ترتيب مبيعات أو نسبة
  maxReplyChars: 700,
  noMedical: true,
  orderNeedsConfirm: true,
  whatsapp: bank.whatsapp.display_number,
  whatsappSource: bank.whatsapp.contact_page,
  disclosure: bank.assistant_disclosure,
  rules: bank.assistant_rules,
};

/* نسخة مضغوطة بتروح للموديل في كل طلب (نص البنك كامل من غير بيانات المراجعة الداخلية). */
const PROMPT_BANK = {
  catalogue: PRODUCTS.map(p => ({ id: p.id, name: p.name, pack: p.pack, what: p.what, taste: p.taste, use: p.use, limits: p.limits, audience: p.audience, storage: p.storage })),
  qa: QA.map(f => ({ id: f.id, q: f.q, a: f.a, mode: f.mode })),
  facts: FACTS.map(f => ({ id: f.id, text: f.text })),
};

/* أي سطر مصدر أو إشارة داخلية (نسخة المعاينة / staging) ممنوع يوصل للعميل. */
function stripInternal(text) {
  const names = Object.values(SOURCES || {}).map(s => s && s.name).filter(Boolean);
  const kept = String(text == null ? "" : text)
    .split("\n")
    .filter(line => {
      const l = line.trim();
      if (!l) return false;
      if (/^المصدر\s*:/.test(l)) return false;
      if (/(نسخة\s*المعاينة|المعاينة|staging|preview\.|workers\.dev)/i.test(l)) return false;
      if (names.some(n => l === n || l.indexOf(n) === 0)) return false;
      if (/^رحيق الدار\s*:/.test(l)) return false;
      return true;
    })
    .join("\n");
  return stripHedges(kept);
}

/* جُمل «مش عارفين» الداخلية (نقص بيانات عندنا) ممنوع تظهر للعميل. */
const HEDGE_STRONG = /(مش\s*مؤكد|غير\s*مؤكد|مش\s*منشور|غير\s*منشور|مش\s*معروف|غير\s*معروف|مش\s*موضح|غير\s*موضح|مش\s*مذكور|غير\s*مذكور|مش\s*موصوف|غير\s*موصوف|ما\s*نقدرش\s*نوصف|مش\s*عندنا\s*بيانات|معلومة\s*غير\s*متاحة)/;
const HEDGE_WEAK = /(محتاج(ة|ين)?\s*تأكيد|مش\s*متأكد|غير\s*متأكد)/;
const DATA_WORD = /(معلومة|معلومات|بيانات|تفاصيل|مدة|بلد|منشأ|نوع|أنواع|نسب|سعر|ميعاد|مكونات|تحليل|حفظ|عبوة|العبوة)/;
function isHedge(sentence) {
  if (HEDGE_STRONG.test(sentence)) return true;
  // «محتاجة تأكيد» و«مش متأكد» بيتشالوا بس لو الكلام عن بياناتنا، مش عن كلام العميل
  return HEDGE_WEAK.test(sentence) && DATA_WORD.test(sentence);
}
function stripHedges(text) {
  return String(text == null ? "" : text).split("\n").map(function (line) {
    return line.split(/(?<=[.!؟])\s+/).filter(function (s) {
      return s.trim() && !isHedge(s);
    }).join(" ").trim();
  }).filter(Boolean).join("\n").trim();
}

module.exports = { SOURCES, FACTS, PRODUCTS, QA, RULES, PROMPT_BANK, stripInternal };
