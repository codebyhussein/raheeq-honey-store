"use strict";
// كتالوج الأسعار على السيرفر. ده المرجع الوحيد للسعر. العميل بيبعت id + size + qty بس.
// لتغيير سعر: عدّل هنا وفي PRODUCTS في app.js (اختبار test/catalog.test.js بيفشل لو اختلفوا).
// size = null / sizes = [] يعني "السعر عند الطلب" (استفسار): بيتسجّل من غير سعر ومش بيدخل في الإجمالي.
const CATALOG = [
  { id: "mawalih", name: "عسل موالح",     sizes: [{ label: "1 كيلو", price: 200 }] },
  { id: "bersim",  name: "عسل برسيم",     sizes: [{ label: "1 كيلو", price: 150 }] },
  { id: "sidr",    name: "عسل سدر",       sizes: [{ label: "1 كيلو", price: 800 }] },
  { id: "khalta",  name: "عسل خلطة",      sizes: [{ label: "1 كيلو", price: 900 }] },
  { id: "nuts",    name: "عسل بالمكسرات", sizes: [{ label: "1 كيلو", price: 280 }] },
  { id: "wax",     name: "شمع عسل",       sizes: [{ label: "1 كيلو", price: 200 }] },
  { id: "royal",   name: "غذاء ملكات",    sizes: [{ label: "5 جرام", price: 70 }] },
  { id: "pollen",  name: "حبوب لقاح فرط", sizes: [{ label: "ربع كيلو", price: 200 }] }
];
// الطلب المخصص: العميل يختار منتج + وزن من القايمة دي. مفيش سعر بيتحسب تلقائي، السعر بيتأكد مع العميل.
const CUSTOM_SIZES = ["ربع كيلو", "نص كيلو", "3 ربع كيلو", "1 كيلو", "1.5 كيلو", "2 كيلو", "3 كيلو", "5 كيلو"];
const CUSTOM_SIZES_BY_PRODUCT = { royal: ["5 جرام", "10 جرام", "20 جرام", "50 جرام"] };

// وزن بالجرام من التسمية. بيُستخدم لحساب سعر الطلب المخصص بالتناسب من سعر الكيلو بتاع الموقع.
const GRAMS = { "ربع كيلو": 250, "نص كيلو": 500, "3 ربع كيلو": 750, "1 كيلو": 1000, "1.5 كيلو": 1500, "2 كيلو": 2000, "3 كيلو": 3000, "5 كيلو": 5000, "5 جرام": 5, "10 جرام": 10, "20 جرام": 20, "50 جرام": 50 };

// السعر بالتناسب من أول حجم مسعّر للمنتج. null لو المنتج ملوش سعر (بيتأكد مع العميل).
function customPrice(id, size, catalog = CATALOG) {
  const p = catalog.find(x => x.id === id); const base = p && p.sizes.find(x => typeof x.price === "number");
  if (!base || !GRAMS[base.label] || !GRAMS[size]) return null;
  return Math.round(base.price * GRAMS[size] / GRAMS[base.label]);
}
// أسعار معدّلة من الأدمن (جدول product_prices) فوق الأسعار الأساسية. بترجع كتالوج جديد من غير ما تغيّر الأصلي.
const hasPrice = s => s && typeof s.price === "number" && isFinite(s.price);
function applyPrices(catalog, overrides) {
  const m = new Map((overrides || []).map(o => [o.productId + "|" + o.size, o.price]));
  return catalog.map(p => ({ ...p, sizes: p.sizes.map(z => m.has(p.id + "|" + z.label) ? { ...z, price: m.get(p.id + "|" + z.label) } : z) }));
}
const customSizesFor = id => CUSTOM_SIZES_BY_PRODUCT[id] || CUSTOM_SIZES;
module.exports = { applyPrices, hasPrice, GRAMS, CATALOG, CUSTOM_SIZES, customSizesFor, customPrice };
