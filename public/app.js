"use strict";

/* =====================================================================
   بيانات المنتجات: عدّل هنا بس (من غير ما تلمس التصميم)
   sizes: [{ label: "500 جم", price: 100 }]  -> price: null يعني "السعر عند الطلب"
   image: null -> بلاطة بديلة بلون الزيتي واللوجو
   ===================================================================== */
/* لما شريط الطلب يظهر، المحتوى بيتحرك جوه #pageScroll مش في الصفحة كلها */
function pageScroller() { return document.body.classList.contains("has-cartbar") ? document.getElementById("pageScroll") : null; }
function getScrollY() { const s = pageScroller(); return s ? s.scrollTop : window.scrollY; }
function getScrollMax() { const s = pageScroller(); return s ? Math.max(0, s.scrollHeight - s.clientHeight) : Math.max(0, document.documentElement.scrollHeight - innerHeight); }
// السكرول جوه #pageScroll مابيوصلش لـwindow، فبنعيد بثه عشان الهيدر والناڤ يشتغلوا زي العادي
(function () {
  const ps = document.getElementById("pageScroll");
  if (ps) ps.addEventListener("scroll", () => window.dispatchEvent(new Event("scroll")), { passive: true });
  // لو حد عمل scroll برمجي على window والشريط ظاهر، بنحوّله للمنطقة اللي بتتحرك فعلاً
  const _to = window.scrollTo.bind(window), _by = window.scrollBy.bind(window);
  window.scrollTo = function (a, b) {
    const s = pageScroller();
    if (!s) return _to(a, b);
    if (a && typeof a === "object") s.scrollTop = a.top != null ? a.top : s.scrollTop;
    else s.scrollTop = b != null ? b : a;
  };
  window.scrollBy = function (a, b) {
    const s = pageScroller();
    if (!s) return _by(a, b);
    if (a && typeof a === "object") s.scrollTop += a.top || 0;
    else s.scrollTop += b != null ? b : a;
  };
})();

const PRODUCTS = [
  { id: "mawalih", name: "عسل موالح",       sizes: [{ label: "1 كيلو", price: 200 }], image: "assets/products/jar-1.webp" },
  { id: "bersim",  name: "عسل برسيم",       sizes: [{ label: "1 كيلو", price: 150 }], image: "assets/products/jar-2.webp" },
  { id: "sidr",    name: "عسل سدر",         sizes: [{ label: "1 كيلو", price: 800 }], image: "assets/products/sidr-card.webp" },
  { id: "khalta",  name: "عسل خلطة",        sizes: [{ label: "1 كيلو", price: 900 }], image: "assets/products/jar-4.webp" },
  { id: "nuts",    name: "عسل بالمكسرات",   sizes: [{ label: "1 كيلو", price: 280 }], image: "assets/products/nuts-honey.webp" },
  { id: "wax",     name: "شمع عسل",         sizes: [{ label: "1 كيلو", price: 200 }], image: "assets/products/honeycomb.webp" },
  { id: "royal",   name: "غذاء ملكات",      sizes: [{ label: "5 جرام", price: 70 }], image: "assets/products/royal-jelly.webp" },
  { id: "pollen",  name: "حبوب لقاح فرط",   sizes: [{ label: "ربع كيلو", price: 200 }], image: "assets/products/bee-pollen.webp" }
];

// الأسعار الحالية من السيرفر (boot.js بيجيبها). مفيش سعر = "السعر قريبًا". لو مجتش، بنستخدم الأسعار اللي فوق.
function applyLivePrices(live) {
  if (!Array.isArray(live)) return false;
  // السعر الجاي من السيرفر بياخد الأولوية، لكن null ما بينزّلش سعر مكتوب في الكتالوج
  PRODUCTS.forEach(p => { const l = live.find(x => x.id === p.id); if (!l) return; p.sizes = p.sizes.map(z => { const m = (l.sizes || []).find(y => y.label === z.label); return m ? { label: z.label, price: typeof m.price === "number" ? m.price : z.price } : z; }); });
  return true;
}
window.__applyPrices = applyLivePrices;   // boot.js بيستخدمها لو الأسعار وصلت متأخرة
applyLivePrices(window.__PRICES);

const FACEBOOK_URL = "https://www.facebook.com/share/1Jzsvpbi4i/"; // TODO: حط رابط صفحة الفيسبوك هنا
const CUSTOM_SIZES = ["ربع كيلو", "نص كيلو", "3 ربع كيلو", "1 كيلو", "1.5 كيلو", "2 كيلو", "3 كيلو", "5 كيلو"];
const CUSTOM_SIZES_BY_PRODUCT = { royal: ["5 جرام", "10 جرام", "20 جرام", "50 جرام"] };
const GRAMS = { "ربع كيلو": 250, "نص كيلو": 500, "3 ربع كيلو": 750, "1 كيلو": 1000, "1.5 كيلو": 1500, "2 كيلو": 2000, "3 كيلو": 3000, "5 كيلو": 5000, "5 جرام": 5, "10 جرام": 10, "20 جرام": 20, "50 جرام": 50 };
function customPrice(id, size) {
  const p = PRODUCTS.find(x => x.id === id); const base = p && p.sizes.find(x => hasPrice(x));
  if (!base || !GRAMS[base.label] || !GRAMS[size]) return null;
  return Math.round(base.price * GRAMS[size] / GRAMS[base.label]);
}
const customSizesFor = id => CUSTOM_SIZES_BY_PRODUCT[id] || CUSTOM_SIZES;
const CUTOUTS = { mawalih: "jar-1", bersim: "jar-2", sidr: "jar-3", khalta: "jar-4", nuts: "nuts-honey", wax: "honeycomb", royal: "royal-jelly", pollen: "bee-pollen" };
const WA_NUMBER = "201220780112"; // واتساب صاحب المتجر
const waLink = text => `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;
const CART_KEY = "raheeq_cart_v1"; // بنخزّن المنتجات والكميات بس، مفيش بيانات شخصية

/* ====================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const byId = id => PRODUCTS.find(p => p.id === id);
const hasPrice = s => s && typeof s.price === "number" && isFinite(s.price);

/* تتبّع: أسماء الأحداث بس، من غير أي بيانات عميل */
const EVENT_MAP = { "add-to-order": "add_to_order", "whatsapp-footer": "wa_footer", "visit": "visit" };
function track(eventName) {
  const name = EVENT_MAP[eventName]; if (!name) return;
  try { fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }), keepalive: true }).catch(() => {}); } catch (e) { /* ignore */ }
}
// زيارة واحدة لكل جلسة تصفح
try { if (!sessionStorage.getItem("raheeq_visit")) { sessionStorage.setItem("raheeq_visit", "1"); track("visit"); } } catch (e) { /* ignore */ }

/* ---------------- Cart (منتجات وكميات بس) ---------------- */
let cart = loadCart();
function itemKey(i) { return `${i.id}|${i.size || ""}|${i.custom ? "c" : i.inquiry ? "q" : ""}`; }
function loadCart() {
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
    return raw.filter(i => i && byId(i.id) && Number.isInteger(i.qty) && i.qty > 0)
      .map(i => ({ id: i.id, qty: Math.min(i.qty, 99), size: typeof i.size === "string" ? i.size : null, inquiry: !!i.inquiry, custom: !!i.custom }))
      .filter(i => !i.custom || customSizesFor(i.id).includes(i.size));
  } catch (e) { return []; }
}
function saveCart() { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) { /* ignore */ } }
function addToCart(id, qty, size, inquiry, custom) {
  const item = { id, qty, size: size || null, inquiry: !!inquiry, custom: !!custom };
  const ex = cart.find(i => itemKey(i) === itemKey(item));
  if (ex) ex.qty = Math.min(99, ex.qty + qty); else cart.push(item);
  saveCart(); renderCart();
  toast(`اتضاف «${byId(id).name}» للطلب`);
  track("add-to-order");
}
function sizeOf(item) { if (item.custom) { const c = customPrice(item.id, item.size); return c == null ? null : { label: item.size, price: c }; } const p = byId(item.id); return p.sizes.find(s => s.label === item.size) || null; }

/* ---------------- Products ---------------- */
// مصدر واحد للسعر: الكارت والمساعد بيقروا من هنا
function resolvePrice(p) {
  if (!p || !p.sizes || !p.sizes.length) return null;
  const v = p.sizes[0].price;
  return typeof v === "number" ? v : null;
}

function renderProducts() {
  const grid = $("#productGrid");
  grid.innerHTML = PRODUCTS.map(p => {
    const media = p.image
      ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" width="400" height="400" loading="lazy" decoding="async">`
      : `<div class="card__ph"><img src="assets/logo/raheeq-logo-200.png" alt="" width="200" height="200" loading="lazy"></div>`;
    const hasSizes = p.sizes.some(hasPrice); // من غير سعر = "السعر عند الطلب" وبيتسأل عنه
    const one = p.sizes.length === 1 ? p.sizes[0] : null;
    const unit = one ? `<span class="card__unit">${esc(one.label)}</span>` : "";
    const priceRow = hasSizes && one
      ? `<div class="card__prow"><span class="card__price">${esc(one.price)} <small>ج.م</small></span>${unit}</div>`
      : hasSizes
      ? `<div class="card__prow"><select aria-label="اختار الحجم لـ ${esc(p.name)}" data-size>${p.sizes.map(s => `<option value="${esc(s.label)}">${esc(s.label)} - ${hasPrice(s) ? esc(s.price) + " ج.م" : "السعر عند الطلب"}</option>`).join("")}</select></div>`
      : `<div class="card__prow"><span class="card__price card__price--ask">السعر عند الطلب</span>${unit}</div>`;
    return `<article class="card" data-id="${esc(p.id)}">
      <div class="card__media${p.image ? "" : " is-loaded"}">${media}${p.image && p.image.includes("tile-soon") ? '<span class="card__tag">الصورة قريبًا</span>' : ""}</div>
      <div class="card__body">
        <h3 class="card__name">${esc(p.name)}</h3>
        ${priceRow}
        ${hasSizes ? `<div class="card__row">
          <div class="stepper" role="group" aria-label="الكمية">
            <button type="button" data-act="dec" aria-label="نقّص الكمية">−</button>
            <output data-qty aria-live="polite">1</output>
            <button type="button" data-act="inc" aria-label="زوّد الكمية">+</button>
          </div>
          <button type="button" class="btn btn--olive btn--sm" data-act="add">أضف للطلب</button>
        </div>` : `<button type="button" class="card__ask" data-act="ask">اسأل عن السعر</button>`}
      </div>
    </article>`;
  }).join("");
  /* الصورة بتظهر بنعومة لما تحمّل، ولحد ما تحمّل فيه لمعة خفيفة مكانها */
  $$(".card__media > img", grid).forEach(img => {
    const done = () => img.parentNode.classList.add("is-loaded");
    if (img.complete) done(); else { img.addEventListener("load", done, { once: true }); img.addEventListener("error", done, { once: true }); }
  });
  enterCards();
  // إشعار واحد واضح لو منتج مالوش سعر في أي مصدر — بدل «السعر عند الطلب» في كل كارت
  const pn = document.getElementById("priceNotice");
  if (pn) {
    const missing = PRODUCTS.filter(p => resolvePrice(p) == null).length;
    pn.hidden = missing === 0;
  }
}

/* الكروت بتدخل مرة واحدة بس، واحد ورا التاني بترتيبهم في الشبكة (فاصل أقصر على الموبايل) */
let cardIO = null, focusIO = null;
function enterCards() {
  const grid = $("#productGrid"); if (!grid) return;
  const cards = $$(".card", grid);
  if (cardIO) { cardIO.disconnect(); cardIO = null; }
  if (focusIO) { focusIO.disconnect(); focusIO = null; }
  if (reduceMotion || !("IntersectionObserver" in window)) { cards.forEach(c => c.classList.add("is-seen")); return; }
  const step = window.matchMedia("(max-width:899px)").matches ? 45 : 70;
  cardIO = new IntersectionObserver(entries => {
    const batch = entries.filter(e => e.isIntersecting).map(e => e.target).sort((a, b) => cards.indexOf(a) - cards.indexOf(b));
    batch.forEach((c, k) => { c.style.setProperty("--sd", (k * step) + "ms"); c.classList.add("is-seen"); cardIO.unobserve(c); });
  }, { threshold: .12, rootMargin: "0px 0px -6% 0px" });
  cards.forEach(c => cardIO.observe(c));
  /* شاشات اللمس مفيهاش هوفر: الصف اللي في نص الشاشة هو اللي بيترفع */
  if (window.matchMedia("(hover:none)").matches) {
    focusIO = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle("is-focus", e.isIntersecting)), { rootMargin: "-38% 0px -38% 0px" });
    cards.forEach(c => focusIO.observe(c));
  }
}
$("#productGrid").addEventListener("click", e => {
  const btn = e.target.closest("button[data-act]"); if (!btn) return;
  const card = btn.closest(".card"); const id = card.dataset.id;
  const out = $("[data-qty]", card); let q = out ? (parseInt(out.textContent, 10) || 1) : 1;
  const act = btn.dataset.act;
  if (act === "inc") { if (q < 99) { out.textContent = q + 1; roll(out, 1); } }
  else if (act === "dec") { if (q > 1) { out.textContent = q - 1; roll(out, -1); } }
  else if (act === "add") {
    const sel = $("[data-size]", card), prod = byId(id);
    const only = prod && prod.sizes.length === 1 ? prod.sizes[0].label : null;   // كارت بحجم واحد: الحجم هو الوحيد المتاح
    addToCart(id, q, sel ? sel.value : only, false); out.textContent = "1"; flashAdded(btn);
  }
  else if (act === "ask") addToCart(id, 1, null, true);
});

/* ---------------- Motion helpers ---------------- */
const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function bump(el) { el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump"); }
/* الرقم بيتزحلق لفوق لما يزيد ولتحت لما يقل */
function roll(el, dir) { if (reduceMotion || !el) return; el.classList.remove("roll-up", "roll-down"); void el.offsetWidth; el.classList.add(dir > 0 ? "roll-up" : "roll-down"); }
function pop(el) { if (reduceMotion || !el) return; el.classList.remove("is-pop"); void el.offsetWidth; el.classList.add("is-pop"); }
function flyToCart(btn) {
  if (reduceMotion || !btn.animate) return;
  const card = btn.closest(".card"), img = card && card.querySelector(".card__media img");
  const tgt = $("#cartBar") || $(".menu-btn"); if (!tgt) return;
  const s = (img || btn).getBoundingClientRect(), t = tgt.getBoundingClientRect();
  const dot = document.createElement("div"); dot.className = "fly";
  if (img) dot.style.backgroundImage = `url("${img.currentSrc || img.src}")`;
  const x0 = s.left + s.width / 2 - 28, y0 = s.top + s.height / 2 - 28;
  const x1 = t.left + t.width / 2 - 28, y1 = Math.min(t.top + t.height / 2, innerHeight - 40) - 28;
  document.body.appendChild(dot);
  dot.animate([
    { transform: `translate(${x0}px,${y0}px) scale(1.1)`, opacity: 1 },
    { transform: `translate(${(x0 + x1) / 2}px,${Math.min(y0, y1) - 70}px) scale(.8)`, opacity: 1, offset: .5 },
    { transform: `translate(${x1}px,${y1}px) scale(.25)`, opacity: .3 }
  ], { duration: 720, easing: "cubic-bezier(.4,.1,.3,1)" }).onfinish = () => { dot.remove(); const b = $("#cartBar"); if (b) { b.classList.remove("bounce"); void b.offsetWidth; b.classList.add("bounce"); } };
}
function flashAdded(btn) {
  flyToCart(btn); pop(btn);
  if (!reduceMotion && navigator.vibrate) { try { navigator.vibrate(10); } catch (e) { /* ignore */ } }   // نبضة خفيفة على الموبايل
  const card = btn.closest(".card");
  if (card) { card.classList.remove("is-added"); void card.offsetWidth; card.classList.add("is-added"); setTimeout(() => card.classList.remove("is-added"), 900); }
  if (btn._t) clearTimeout(btn._t); else btn._label = btn.textContent;   // ضغطتين ورا بعض ما يثبّتوش النص المؤقت
  btn.classList.add("is-added");
  btn.innerHTML = '<svg class="btn__tick" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span>اتضافت للطلب</span>';
  btn._t = setTimeout(() => { btn.classList.remove("is-added"); btn.textContent = btn._label; btn._t = 0; }, 1400);
}

/* ---------------- Cart UI ---------------- */
let seenKeys = new Set(), cartRoll = null, lastSum = null;
let renderCart = function () {
  const list = $("#cartList"), empty = $("#cartEmpty");
  const count = cart.reduce((n, i) => n + i.qty, 0);
  empty.hidden = cart.length > 0; list.hidden = cart.length === 0;
  list.innerHTML = cart.map((i, idx) => {
    const p = byId(i.id);
    const tag = i.custom ? "طلب مخصص: " + i.size + (customPrice(i.id, i.size) == null ? " (السعر بيتأكد معاك)" : " - " + customPrice(i.id, i.size) * i.qty + " ج.م") : i.inquiry ? "استفسار عن الأحجام والسعر" : (i.size || "");
    return `<li data-idx="${idx}"${seenKeys.has(itemKey(i)) ? "" : ' class="is-new"'}>
      <img class="cart__img" src="${esc(p.image || "assets/logo/raheeq-logo-200.png")}" alt="" width="56" height="56">
      <span class="cart__name">${esc(p.name)}${tag ? `<span class="cart__tag">${esc(tag)}</span>` : ""}</span>
      <button type="button" class="cart__rm" data-act="rm" aria-label="احذف ${esc(p.name)} من الطلب">حذف</button>
      <div class="cart__ctl"><div class="stepper" role="group" aria-label="كمية ${esc(p.name)}">
        <button type="button" data-act="dec" aria-label="نقّص الكمية">−</button><output${cartRoll && cartRoll.key === itemKey(i) ? ` class="roll-${cartRoll.dir > 0 ? "up" : "down"}"` : ""}>${i.qty}</output><button type="button" data-act="inc" aria-label="زوّد الكمية">+</button>
      </div></div></li>`;
  }).join("");
  seenKeys = new Set(cart.map(itemKey)); cartRoll = null;
  // الإجمالي بيظهر بس لو كل المنتجات ليها سعر من البيانات
  const priced = cart.filter(i => !i.inquiry && hasPrice(sizeOf(i)));
  const totalEl = $("#cartTotal");
  totalEl.hidden = priced.length === 0;
  if (priced.length) {
    const sum = priced.reduce((s, i) => s + sizeOf(i).price * i.qty, 0);
    totalEl.textContent = priced.length === cart.length
      ? "إجمالي المنتجات: " + sum + " ج.م (من غير التوصيل)"
      : "إجمالي المنتجات المسعّرة: " + sum + " ج.م (من غير التوصيل ومن غير منتجات الاستفسار)";
    if (lastSum !== null && lastSum !== sum && !reduceMotion) bump(totalEl);
    lastSum = sum;
  } else lastSum = null;
  $("#cartNote").hidden = cart.length === 0;
  const badge = $("#topBadge"); const prev = badge.textContent; badge.hidden = count === 0; badge.textContent = count; if (prev !== String(count) && !reduceMotion) { badge.classList.remove("pop"); void badge.offsetWidth; badge.classList.add("pop"); }
  const barText = $("#cartBarText");
  barText.textContent = count === 1 ? "طلبك: 1" : `طلبك: ${count}`;
  barText.setAttribute("aria-label", `طلبك: ${count} منتج`);
  if (prev !== String(count) && !reduceMotion) bump(barText);
  updateCartBar();
};
$("#cartList").addEventListener("click", e => {
  const btn = e.target.closest("button[data-act]"); if (!btn) return;
  const idx = +btn.closest("li").dataset.idx; const it = cart[idx]; if (!it) return;
  if (btn.dataset.act === "inc") { if (it.qty < 99) { it.qty++; cartRoll = { key: itemKey(it), dir: 1 }; } }
  else if (btn.dataset.act === "dec") { if (it.qty > 1) { it.qty--; cartRoll = { key: itemKey(it), dir: -1 }; } }
  else if (btn.dataset.act === "rm") {
    const li = btn.closest("li");
    if (!reduceMotion) { li.classList.add("out"); setTimeout(() => { cart.splice(idx, 1); saveCart(); renderCart(); }, 280); return; }
    cart.splice(idx, 1);
  }
  saveCart(); renderCart();
});

/* شريط الطلب الثابت على الموبايل */
let orderVisible = false;
let lastY = 0;                                  // آخر مكان سكرول معروف، في أي وضع
function noteY() { lastY = getScrollY(); }
window.addEventListener("scroll", noteY, { passive: true });

function updateCartBar() {
  // has-cartbar = المحتوى بيتحرك جوه #pageScroll (طول ما فيه طلب)
  // bar-up      = شريط الطلب ظاهر (بيختفي على قسم الطلب عشان ما يزحمش الفورم)
  const hasItems = cart.length > 0;
  const show = hasItems && !orderVisible;
  const bar = $("#cartBar");
  bar.classList.toggle("is-visible", show);
  bar.setAttribute("aria-hidden", show ? "false" : "true");
  const wasScroller = document.body.classList.contains("has-cartbar");
  if (hasItems === wasScroller) { document.body.classList.toggle("bar-up", show); return; }
  const ps = document.getElementById("pageScroll");
  const y = lastY;
  document.body.classList.toggle("has-cartbar", hasItems);
  document.body.classList.toggle("bar-up", show);
  if (!ps) return;
  if (hasItems) ps.scrollTop = y; else window.scrollTo(0, y);
  lastY = y;
}
if ("IntersectionObserver" in window) {
  new IntersectionObserver(es => { orderVisible = es[0].isIntersecting; updateCartBar(); }, { threshold: 0.15 }).observe($("#order"));
}

/* ---------------- Toast ---------------- */
let toastT;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2200); }

/* ---------------- WhatsApp numbers ---------------- */
/* ---------------- Form + message ---------------- */
const AR_DIGITS = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9", "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9" };
function normalizePhone(v) {
  let s = String(v == null ? "" : v).replace(/[٠-٩۰-۹]/g, d => AR_DIGITS[d]).replace(/[\s\-().\u00a0]/g, "");
  if (s.startsWith("+")) return "+" + s.slice(1).replace(/[^0-9]/g, "");
  return s.replace(/[^0-9]/g, "");
}
// ٧ لـ ١٥ رقم — أي دولة. الرقم بيتحفظ زي ما العميل كتبه بكود الدولة.
const phoneDigits = s => String(s == null ? "" : s).replace(/[^0-9]/g, "");
const validPhone = s => { const d = phoneDigits(s); return d.length >= 7 && d.length <= 15; };
const clean = (s, max) => String(s || "").replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);

function showErr(id, msg, input) { const e = $("#" + id); e.textContent = msg; e.hidden = !msg; if (input) input.setAttribute("aria-invalid", msg ? "true" : "false"); }
const ORDER_ENDPOINT = "/api/order";
const REQ_KEY = "raheeq_req_v1";
let sending = false;
function hashStr(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return String(h >>> 0); }
function newId() { const a = new Uint8Array(18); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => a[i] = Math.random() * 256); return [...a].map(b => b.toString(16).padStart(2, "0")).join(""); }
// نفس الطلب (نفس المحتوى) بيرجع بنفس الرقم المميّز لو المحاولة اتكررت، عشان ما يتسجّلش مرتين.
function requestIdFor(payload) {
  const h = hashStr(JSON.stringify(payload));
  try { const o = JSON.parse(sessionStorage.getItem(REQ_KEY) || "null"); if (o && o.h === h && o.id) return o.id; } catch (e) { /* ignore */ }
  const id = newId(); try { sessionStorage.setItem(REQ_KEY, JSON.stringify({ h, id })); } catch (e) { /* ignore */ }
  return id;
}
function showDone(order) {
  const lines = order.items.map(i => i.custom && !i.inquiry ? `- [طلب مخصص] ${i.name}، ${i.size}، الكمية: ${i.qty}، ${i.linePrice} ج.م` : i.custom ? `- [طلب مخصص] ${i.name}، ${i.size}، الكمية: ${i.qty} (السعر بيتأكد معاك)` : i.inquiry ? `- ${i.name} (استفسار عن السعر)` : `- ${i.name}، ${i.size}، الكمية: ${i.qty}، ${i.linePrice} ج.م`);
  if (order.total != null) lines.push("", order.needsPricing ? `إجمالي المنتجات المسعّرة: ${order.total} ج.م (من غير التوصيل ومن غير منتجات الاستفسار)` : `إجمالي المنتجات: ${order.total} ج.م (من غير التوصيل)`);
  $("#doneMsg").textContent = `تم استلام طلبك رقم ${order.orderNo}`;
  $("#doneSummary").textContent = lines.join("\n");
  $("#afterSend").hidden = false;
  $("#afterSend").scrollIntoView({ behavior: "smooth", block: "nearest" });
}
function failMsg(status, j) {
  if (status === 429) return "بعتّ طلبات كتير في وقت قصير. جرّب بعد شوية.";
  if (status === 400 && j && j.message) return j.message;
  return "ما قدرناش نسجّل طلبك دلوقتي، واختياراتك لسه موجودة. جرّب تاني بعد شوية.";
}
/* ---------------- اختيار الدولة جنب رقم الموبايل ---------------- */
const PH = window.RKPhone;
let CC = PH ? PH.find("EG") : null;
function ccHint() {
  if (!PH || !CC) return;
  const h = $("#fPhoneHint");
  // الرقم مع كود الدولة في عنصر LTR عشان ما يتقلبش في وسط الكلام العربي
  const ex = CC.iso === "EG" ? "1" + "x".repeat(9) : "1" + "x".repeat(Math.max(0, CC.len - 1));
  if (h) h.innerHTML = 'مثال: <bdi dir="ltr">+' + CC.dial + " " + ex + "</bdi> — اكتب الرقم من غير الصفر الأول";
  const i = $("#fPhone");
  if (i) i.placeholder = CC.iso === "EG" ? "10xxxxxxxxx" : "x".repeat(CC.len);
}
function paintCC() {
  if (!PH || !CC) return;
  $("#ccFlag").textContent = PH.flag(CC.iso);
  $("#ccDial").textContent = "+" + CC.dial;
  $("#ccBtn").setAttribute("aria-label", "كود الدولة: " + CC.name + " +" + CC.dial);
  ccHint();
}
function renderCCList(q) {
  if (!PH) return;
  const box = $("#ccList"); if (!box) return;
  const t = String(q || "").trim().toLowerCase().replace(/^\+/, "");
  box.innerHTML = "";
  PH.COUNTRIES.filter(c => !t || c.name.includes(t) || c.iso.toLowerCase().includes(t) || c.dial.indexOf(t) === 0).forEach(c => {
    const li = document.createElement("li");
    li.setAttribute("role", "option");
    li.dataset.iso = c.iso;
    li.setAttribute("aria-selected", CC && c.iso === CC.iso ? "true" : "false");
    li.innerHTML = '<span class="cc-flag" aria-hidden="true">' + PH.flag(c.iso) + '</span><span class="cc-name"></span><span class="cc-dial" dir="ltr"></span>';
    li.querySelector(".cc-name").textContent = c.name;
    li.querySelector(".cc-dial").textContent = "+" + c.dial;
    li.addEventListener("click", () => { selectCC(c.iso); closeCC(); });
    box.appendChild(li);
  });
}
function openCC() { const p = $("#ccPanel"); if (!p) return; p.hidden = false; $("#ccBtn").setAttribute("aria-expanded", "true"); renderCCList(""); const s = $("#ccSearch"); if (s) { s.value = ""; s.focus(); } }
function closeCC() { const p = $("#ccPanel"); if (!p) return; p.hidden = true; $("#ccBtn").setAttribute("aria-expanded", "false"); }
function selectCC(iso) {
  if (!PH) return;
  CC = PH.find(iso);
  paintCC();
  // الرقم اللي مكتوب بيتشال منه صفر البداية بس، ومفيش رقم بيتشال
  const f = $("#fPhone");
  if (f && f.value) f.value = PH.localDigits(f.value);
  if (f) { f.focus(); try { f.setSelectionRange(f.value.length, f.value.length); } catch (e) { } }
}
/* الشات بيكتب رقم دولي كامل في الخانة: بنفكّه لدولة + رقم محلي، وبنجهّز الشكل النهائي اللي هيتبعت */
window.RKSetPhone = function (value) {
  if (!PH) return String(value == null ? "" : value);
  const raw = String(value == null ? "" : value).trim();
  const f = $("#fPhone");
  if (!f) return raw;
  if (raw.charAt(0) === "+") {
    const d = PH.digits(raw);
    const match = PH.COUNTRIES.filter(c => d.indexOf(c.dial) === 0).sort((a, b) => b.dial.length - a.dial.length)[0];
    if (match) { CC = match; paintCC(); f.value = d.slice(match.dial.length); }
    else f.value = d;
    return PH.buildIntl(CC, f.value) || raw;
  }
  f.value = PH.localDigits(raw);
  return PH.buildIntl(CC, f.value);
};

function initCC() {
  if (!PH) return;
  paintCC();
  const btn = $("#ccBtn"), panel = $("#ccPanel"), search = $("#ccSearch");
  if (!btn || !panel) return;
  btn.addEventListener("click", () => { panel.hidden ? openCC() : closeCC(); });
  if (search) search.addEventListener("input", () => renderCCList(search.value));
  document.addEventListener("click", e => { if (!panel.hidden && !e.target.closest(".phone-row") && !e.target.closest(".cc-panel")) closeCC(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) closeCC(); });
  const f = $("#fPhone");
  if (f) f.addEventListener("blur", () => { if (f.value) f.value = PH.localDigits(f.value); });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initCC); else initCC();

$("#orderForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (sending) return;
  const name = clean($("#fName").value, 80);
  const phone = PH ? PH.buildIntl(CC, $("#fPhone").value) : normalizePhone($("#fPhone").value);
  const address = clean($("#fAddress").value, 200), notes = clean($("#fNotes").value, 400);
  let ok = true;
  showErr("sendError", ""); $("#afterSend").hidden = true;
  if (!cart.length) { showErr("sendError", "ضيف منتج واحد على الأقل للطلب الأول."); ok = false; }
  if (!name) { showErr("eName", "اكتب اسمك من فضلك.", $("#fName")); ok = false; } else showErr("eName", "", $("#fName"));
  const typedPhone = String($("#fPhone").value || "").trim();
  const phoneOk = typedPhone.charAt(0) === "+"
    ? (function () { const d = PH ? PH.digits(typedPhone) : typedPhone.replace(/[^0-9]/g, ""); return d.length >= 7 && d.length <= 15; })()
    : (PH ? PH.valid(CC, typedPhone) : validPhone(phone));
  if (!phoneOk) { showErr("ePhone", "اكتب رقم موبايل صحيح لكود الدولة \u2066+" + (CC ? CC.dial : "") + "\u2069 (من غير الصفر الأول).", $("#fPhone")); ok = false; } else showErr("ePhone", "", $("#fPhone"));
  if (!ok) { const first = $("#orderForm [aria-invalid=true]"); if (first) first.focus(); return; }
  // مفيش أسعار بتتبعت: السيرفر بيحسب السعر من عنده.
  const payload = { name, phone, address, notes, items: cart.map(i => i.custom ? { id: i.id, size: i.size, qty: i.qty, custom: true } : i.inquiry ? { id: i.id, qty: 1, inquiry: true } : { id: i.id, size: i.size, qty: i.qty }) };
  const requestId = requestIdFor(payload);
  const btn = $("#sendBtn"); const label = btn.textContent;
  sending = true; btn.disabled = true; btn.textContent = "بنسجّل طلبك...";
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
    let res; try { res = await fetch(ORDER_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, requestId }), signal: ctl.signal }); } finally { clearTimeout(t); }
    const j = await res.json().catch(() => null);
    if (res.ok && j && j.ok === true && j.order && Number.isInteger(j.order.orderNo)) {
      // اتسجّل فعلًا: بس هنا نفضّي السلة والفورم.
      cart = []; saveCart(); renderCart();
      $("#orderForm").reset();
      try { sessionStorage.removeItem(REQ_KEY); } catch (er) { /* ignore */ }
      track("order-saved");
      showDone(j.order);
    } else {
      showErr("sendError", failMsg(res.status, j));
    }
  } catch (err) {
    showErr("sendError", failMsg(0, null));
  } finally { sending = false; btn.disabled = false; btn.textContent = label; }
});
const dlg = $("#clearDialog");
const askClear = () => { if (typeof dlg.showModal === "function") dlg.showModal(); else if (confirm("متأكد إنك عايز تحذف الطلب؟")) clearOrder(); };
$("#clearBtn").addEventListener("click", askClear);
const barClear = $("#cartBarClear"); if (barClear) barClear.addEventListener("click", askClear);
$("#clearNo").addEventListener("click", () => dlg.close());
$("#clearYes").addEventListener("click", () => { dlg.close(); clearOrder(); });
function clearOrder() {
  cart = []; saveCart(); renderCart();
  const done = $("#afterSend"); if (done) done.hidden = true;
  // مراجعة الشات بتتلغي مع السلة، والفورم في الصفحة ما بنلمسهوش
  try { if (window.RAHEEQ_ASSISTANT && window.RAHEEQ_ASSISTANT.cancel) window.RAHEEQ_ASSISTANT.cancel(); } catch (e) { }
  toast("اتحذف الطلب");
}

/* ---------------- Misc ---------------- */
(function () { const a = $("#waFooter"); if (a) { a.href = waLink("السلام عليكم، عايز أستفسر عن منتجات رحيق الدار"); a.addEventListener("click", () => track("whatsapp-footer")); } })();
/* newsletter: الاشتراك بيروح على تليجرام المتجر على طول، وواتساب فاضل كطريقة تانية من الفوتر */
(function () {
  const f = $("#newsForm"); if (!f) return;
  const i = $("#newsEmail"), n = $("#newsNote"), ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  let busy = false;
  f.addEventListener("submit", e => {
    e.preventDefault();
    if (busy) return;
    const v = (i.value || "").trim();
    if (!ok.test(v)) { n.textContent = "اكتب بريد إلكتروني صحيح"; n.classList.add("is-err"); i.focus(); return; }
    n.classList.remove("is-err");
    busy = true; n.textContent = "بنسجّل اشتراكك...";
    fetch("/api/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: v }) })
      .then(r => r.ok ? r.json() : Promise.reject(new Error("http")))
      .then(j => {
        if (!j || !j.ok) throw new Error("bad");
        n.textContent = "تم الاشتراك ✅ هنبعتلك كل جديد";
        i.value = ""; track("newsletter");
      })
      .catch(() => { n.textContent = "مقدرناش نسجّل الاشتراك. جرّب تاني أو كلّمنا على واتساب"; n.classList.add("is-err"); })
      .finally(() => { busy = false; });
  });
})();
if (FACEBOOK_URL) { const a = $("#fbLink"); a.href = FACEBOOK_URL; a.hidden = false; }
// خلفية قسم "إزاي تطلب" بتتحمّل لما نقرب منه
(function () { const how = $("#how"); const set = () => how.classList.add("has-bg");
  if ("IntersectionObserver" in window) { const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { set(); io.disconnect(); } }, { rootMargin: "400px" }); io.observe(how); } else set(); })();

renderProducts(); renderCart();

/* ---------------- Hero: كل المنتجات بتتبدل واحدة ورا التانية فوق الخشبة ---------------- */
(function () {
  const stage = $("#heroStage"), wrap = $("#heroSlides"); if (!stage || !wrap) return;
  const items = PRODUCTS.filter(p => CUTOUTS[p.id]);
  if (!items.length) return;
  wrap.innerHTML = '<div class="hs__slide is-on"><div class="hs__copy"><h2 class="hs__name"></h2><p class="hs__line"></p><div class="hs__acts"><a class="btn btn--gold" href="#order" data-act="hs-order">اطلب دلوقتي</a></div></div></div>';
  /* كل منتج بيقف على نفس خط الخشبة وبنفس الحجم البصري */
  const FIT = { mawalih: [70.1, 17.5], bersim: [64.2, 17.5], sidr: [72.9, 17.5], khalta: [59, 17.5], nuts: [65.7, 17.5], wax: [81.9, 17.5], royal: [82.3, 17.5], pollen: [82.5, 17.5] };
  /* الهيرو بقى بنفس صورة المنتج زي الجريد: البرطمان واقف على الخشبة جوه مشهد الجنينة */
  stage.innerHTML = items.map((p, i) => {
    const src = p.image || ('assets/cutouts/' + CUTOUTS[p.id] + '.webp');
    return '<img src="' + esc(src) + '" alt="' + esc(p.name) + '"' + (i ? ' loading="lazy"' : ' fetchpriority="high"') + ' decoding="async"' + (i === 0 ? ' class="is-on"' : '') + '>'; }).join("");
  const imgs = [].slice.call(stage.children), slide = wrap.firstElementChild;
  const nameEl = $(".hs__name", wrap), lineEl = $(".hs__line", wrap);
  const lineOf = p => { const s = p.sizes.find(hasPrice); return s ? s.label + " - " + s.price + " ج.م" : "السعر عند الطلب"; };
  let i = 0;
  const show = n => {
    i = (n + items.length) % items.length;
    for (let k = 0; k < imgs.length; k++) imgs[k].classList.toggle("is-on", k === i);
    const p = items[i]; slide.dataset.id = p.id; nameEl.textContent = p.name; lineEl.textContent = lineOf(p);
    slide.classList.remove("is-swap"); void slide.offsetWidth; slide.classList.add("is-swap");
    /* شريحة السدر: البطاقة جوه الصورة، باقي الشرائح زي ما هي */
    const vis = document.querySelector(".hero__visual");
    if (vis) vis.classList.add("has-inside-pill");
    /* مع كل صورة بتدخل: النحل يطير من جديد */
    if (typeof window.__heroSwarm === "function") window.__heroSwarm();
  };
  show(0);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let timer = null, inView = true;
  const play = () => { if (calm || timer || !inView || document.hidden) return; timer = setInterval(() => show(i + 1), 8800); };
  const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(es => { inView = es[0].isIntersecting; if (inView) { play(); if (typeof window.__heroSwarm === "function") window.__heroSwarm(); } else stop(); }, { threshold: .2 }).observe(stage);
  } else play();
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else play(); });
  wrap.addEventListener("click", e => {
    const a = e.target.closest("a[data-act=hs-order]"); if (!a) return;
    const id = a.closest(".hs__slide").dataset.id, pr = byId(id), sz = pr.sizes.find(hasPrice);
    if (sz) addToCart(id, 1, sz.label, false); else addToCart(id, 1, null, true);
  });
})();


/* ---------------- Swarm: النحل يدخل كله مرة واحدة بهدوء، يكوّن حرفي HY، يثبت ثانيتين، وبعدين يتفرّق ---------------- */
(function () {
  const disc = document.querySelector(".hero__disc"); if (!disc) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const P = [
[46.6,40.9,22,-47,0.16,1.62,28,22],
    [52.8,41.6,-15,-57,0.19,1.47,28,10],
    [43.9,45.9,-25,65,0.28,1.57,28,0],
    [49.7,46.6,-2,-74,0.59,1.70,24,-22],
    [55.3,46.6,28,-37,0.36,1.43,26,0],
    [41.7,50.8,20,69,0.26,1.70,26,-22],
    [47.2,51.2,62,13,0.76,1.51,24,10],
    [52.8,51.8,21,-50,0.34,1.84,26,-10],
    [58.1,50.7,3,53,0.25,1.93,22,-10],
    [44.8,56.1,46,20,0.53,1.64,26,10],
    [49.7,56.0,47,-20,0.15,1.37,26,-10],
    [55.6,56.7,-17,56,0.00,1.35,26,0],
    [61.1,55.9,2,-52,0.78,1.70,26,-10],
    [41.6,61.2,3,47,0.54,1.81,22,22],
    [47.7,61.5,-11,-41,0.77,1.65,26,10],
    [52.7,60.8,-71,-9,0.26,1.58,24,22],
    [58.9,61.7,51,-45,0.04,1.69,24,-22],
    [43.8,66.4,32,-46,0.78,1.51,22,22],
    [50.4,66.3,47,19,0.42,1.95,24,-22],
    [55.4,66.4,-25,64,0.79,1.49,26,22],
    [47.4,70.7,27,33,0.68,1.61,26,10],
    [53.0,70.7,-21,-37,0.58,1.94,26,-10],
    [49.5,75.8,22,39,0.73,1.38,28,10],
    [55.9,25.7,45,-28,0.33,1.60,22,10],
    [54.1,30.6,65,16,0.38,1.59,28,0],
    [49.7,31.9,-55,27,0.67,1.62,24,22],
    [45.8,28.6,-23,62,0.17,1.74,26,-10],
    [45.1,22.9,-8,53,0.78,1.81,26,22],
    [49.3,20.3,-60,24,0.29,1.46,24,0],
    [54.2,20.9,29,-69,0.10,1.86,26,0],
    [44.5,17.9,-29,-49,0.17,1.66,26,22],
    [42.4,14.2,40,-42,0.12,1.61,24,-22],
    [55.5,17.3,-2,53,0.72,1.53,22,0],
    [59.0,14.2,48,45,0.52,1.86,24,22],
    [39.2,52.6,-62,-4,0.15,1.43,26,10],
    [35.5,52.9,-50,-34,0.73,1.94,26,-22],
    [32.0,51.7,-29,-38,0.58,1.44,28,-10],
    [28.4,48.9,-67,34,0.15,1.66,28,0],
    [24.2,47.3,19,-56,0.17,1.64,22,10],
    [20.9,43.3,-47,49,0.61,1.64,26,-10],
    [18.4,40.6,12,44,0.39,1.65,24,-22],
    [17.0,37.1,2,-73,0.51,1.84,22,-22],
    [15.4,34.4,43,5,0.83,1.69,24,-22],
    [15.0,31.4,-39,41,0.44,1.93,26,-22],
    [16.2,29.7,51,22,0.44,1.45,22,0],
    [85.0,33.0,42,21,0.83,1.87,22,0],
    [84.2,36.6,2,71,0.82,1.63,26,22],
    [83.0,40.1,-57,35,0.75,1.45,26,-22],
    [80.5,42.6,-34,-37,0.18,1.36,28,-22],
    [77.2,46.6,41,-31,0.16,1.49,26,-10],
    [73.2,48.2,-16,64,0.80,1.52,26,0],
    [69.5,50.7,57,-11,0.61,1.58,26,10],
    [65.7,51.9,-69,-31,0.04,1.63,26,22],
    [62.5,53.4,25,-70,0.40,1.40,28,22],
    [59.8,52.8,67,-22,0.65,1.64,28,22],
    [58.2,51.2,49,9,0.58,1.94,26,10]
  ];
  /* نقاط كلمة «رحيق» بالعربي: نقطة لكل نحلة على خط القلم نفسه (اتسحبت من خط Cairo 700) */
  const HY84 = [[0.323,0.031],[0.309,0.031],[0.239,0.031],[0.225,0.031],[0.217,0.058],[0.246,0.058],[0.302,0.058],[0.33,0.058],[0.239,0.086],[0.225,0.086],[0.323,0.086],[0.309,0.086],[0.28,0.27],[0.29,0.27],[0.301,0.27],[0.316,0.27],[0.331,0.27],[0.269,0.272],[0.259,0.273],[0.717,0.273],[0.727,0.273],[0.707,0.275],[0.738,0.275],[0.248,0.276],[0.697,0.278],[0.748,0.278],[0.238,0.28],[0.686,0.28],[0.526,0.281],[0.969,0.281],[0.677,0.282],[0.758,0.282],[0.228,0.284],[0.768,0.287],[0.217,0.293],[0.341,0.296],[0.778,0.296],[0.209,0.305],[0.664,0.305],[0.788,0.307],[0.526,0.311],[0.797,0.32],[0.201,0.322],[0.969,0.323],[0.341,0.331],[0.654,0.335],[0.804,0.338],[0.196,0.341],[0.526,0.343],[0.341,0.356],[0.81,0.358],[0.192,0.362],[0.969,0.367],[0.526,0.373],[0.815,0.379],[0.189,0.384],[0.341,0.384],[0.818,0.402],[0.526,0.405],[0.188,0.406],[0.341,0.409],[0.969,0.409],[0.185,0.427],[0.526,0.435],[0.341,0.437],[0.821,0.44],[0.185,0.45],[0.969,0.453],[0.341,0.459],[0.526,0.467],[0.184,0.471],[0.073,0.479],[0.822,0.479],[0.341,0.482],[0.185,0.494],[0.969,0.495],[0.526,0.497],[0.059,0.501],[0.341,0.504],[0.185,0.517],[0.823,0.518],[0.045,0.524],[0.341,0.527],[0.526,0.529],[0.188,0.538],[0.969,0.539],[0.341,0.55],[0.823,0.557],[0.19,0.56],[0.041,0.562],[0.526,0.568],[0.341,0.573],[0.192,0.582],[0.969,0.582],[0.823,0.583],[0.341,0.595],[0.038,0.6],[0.196,0.603],[0.526,0.609],[0.823,0.61],[0.341,0.618],[0.201,0.621],[0.969,0.625],[0.036,0.634],[0.823,0.637],[0.526,0.64],[0.341,0.643],[0.216,0.646],[0.969,0.648],[0.234,0.659],[0.253,0.663],[0.821,0.663],[0.271,0.666],[0.529,0.666],[0.29,0.668],[0.308,0.668],[0.318,0.668],[0.329,0.668],[0.344,0.668],[0.359,0.668],[0.371,0.668],[0.385,0.668],[0.397,0.668],[0.409,0.668],[0.421,0.668],[0.433,0.668],[0.45,0.668],[0.467,0.668],[0.484,0.668],[0.501,0.668],[0.519,0.668],[0.538,0.668],[0.553,0.668],[0.569,0.668],[0.578,0.668],[0.588,0.668],[0.597,0.668],[0.607,0.668],[0.616,0.668],[0.626,0.668],[0.645,0.668],[0.66,0.668],[0.677,0.668],[0.693,0.668],[0.709,0.668],[0.725,0.668],[0.741,0.668],[0.757,0.668],[0.773,0.668],[0.785,0.668],[0.797,0.668],[0.809,0.668],[0.034,0.671],[0.969,0.672],[0.969,0.696],[0.033,0.707],[0.34,0.709],[0.969,0.719],[0.34,0.731],[0.032,0.742],[0.968,0.742],[0.34,0.754],[0.967,0.766],[0.338,0.776],[0.035,0.779],[0.965,0.788],[0.336,0.799],[0.963,0.813],[0.038,0.817],[0.333,0.834],[0.959,0.837],[0.045,0.852],[0.954,0.86],[0.46,0.86],[0.474,0.86],[0.544,0.86],[0.559,0.86],[0.325,0.866],[0.948,0.879],[0.055,0.882],[0.453,0.887],[0.482,0.887],[0.537,0.887],[0.566,0.887],[0.315,0.893],[0.939,0.897],[0.07,0.905],[0.928,0.908],[0.301,0.912],[0.917,0.914],[0.544,0.915],[0.559,0.915],[0.46,0.915],[0.474,0.915],[0.907,0.917],[0.085,0.92],[0.287,0.924],[0.896,0.929],[0.102,0.93],[0.272,0.932],[0.119,0.937],[0.257,0.937],[0.134,0.938],[0.149,0.94],[0.241,0.94],[0.164,0.941],[0.18,0.941],[0.195,0.941],[0.211,0.941],[0.226,0.941]];
  /* نقاط الموبايل: نفس الكلمة بعدد أقل ونحل أصغر عشان تبان واضحة على قرص صغير */
  const HY_P = [[0.32,0.028],[0.236,0.028],[0.304,0.04],[0.22,0.04],[0.246,0.058],[0.33,0.058],[0.22,0.077],[0.304,0.077],[0.236,0.088],[0.32,0.088],[0.28,0.27],[0.301,0.27],[0.331,0.27],[0.259,0.273],[0.717,0.273],[0.738,0.275],[0.697,0.278],[0.238,0.28],[0.526,0.281],[0.969,0.281],[0.677,0.282],[0.758,0.282],[0.217,0.293],[0.341,0.296],[0.778,0.296],[0.664,0.305],[0.797,0.32],[0.201,0.322],[0.969,0.323],[0.341,0.331],[0.654,0.335],[0.526,0.343],[0.81,0.358],[0.192,0.362],[0.969,0.367],[0.341,0.384],[0.818,0.402],[0.526,0.405],[0.188,0.406],[0.969,0.409],[0.341,0.437],[0.821,0.44],[0.185,0.45],[0.969,0.453],[0.526,0.467],[0.073,0.479],[0.822,0.479],[0.341,0.482],[0.185,0.494],[0.969,0.495],[0.059,0.501],[0.823,0.518],[0.045,0.524],[0.341,0.527],[0.526,0.529],[0.188,0.538],[0.969,0.539],[0.823,0.557],[0.041,0.562],[0.526,0.568],[0.341,0.573],[0.192,0.582],[0.969,0.582],[0.038,0.6],[0.526,0.609],[0.823,0.61],[0.341,0.618],[0.201,0.621],[0.969,0.625],[0.036,0.634],[0.216,0.646],[0.234,0.659],[0.253,0.663],[0.821,0.663],[0.271,0.666],[0.29,0.668],[0.308,0.668],[0.329,0.668],[0.359,0.668],[0.385,0.668],[0.409,0.668],[0.433,0.668],[0.45,0.668],[0.467,0.668],[0.484,0.668],[0.501,0.668],[0.519,0.668],[0.538,0.668],[0.569,0.668],[0.588,0.668],[0.607,0.668],[0.626,0.668],[0.645,0.668],[0.66,0.668],[0.677,0.668],[0.693,0.668],[0.709,0.668],[0.725,0.668],[0.741,0.668],[0.757,0.668],[0.773,0.668],[0.797,0.668],[0.034,0.671],[0.969,0.672],[0.033,0.707],[0.34,0.709],[0.969,0.719],[0.032,0.742],[0.34,0.754],[0.967,0.766],[0.035,0.779],[0.336,0.799],[0.963,0.813],[0.038,0.817],[0.333,0.834],[0.045,0.852],[0.472,0.857],[0.556,0.857],[0.954,0.86],[0.325,0.866],[0.456,0.869],[0.54,0.869],[0.055,0.882],[0.482,0.887],[0.566,0.887],[0.315,0.893],[0.939,0.897],[0.07,0.905],[0.54,0.906],[0.456,0.906],[0.301,0.912],[0.917,0.914],[0.556,0.917],[0.472,0.918],[0.085,0.92],[0.287,0.924],[0.896,0.929],[0.102,0.93],[0.272,0.932],[0.119,0.937],[0.257,0.937],[0.149,0.94],[0.241,0.94],[0.18,0.941],[0.211,0.941]];
  const HY_ASPECT = 0.4516;    /* ارتفاع الكلمة / عرضها */
  const narrow = matchMedia("(max-width: 700px)").matches;
  const HY = narrow ? HY_P : HY84;
  const N = HY.length;
  const TOTAL = 8400;         /* طول المشهد: دخول من برة الإطار، تبعترة، تجميع، ثبات، تفرّق */
  const T_OUT = 6400;         /* بداية التفرّق */
  let box = null, timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  let seed = 20261216;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const between = (a, b) => a + rnd() * (b - a);
  const easeOut = u => 1 - Math.pow(1 - u, 2.3);   /* بتوصل بهدوء */
  const easeIn = u => Math.pow(u, 1.8);            /* بتطلع من غير قطع */
  /* مسار منحني: نقطة تحكّم بعيد عن الخط المستقيم، والعيّنات متقاربة في الآخر = سرعة بتقل عند الوصول */
  const curve = (from, to, bend, ease, steps) => {
    const dx = to[0] - from[0], dy = to[1] - from[1], len = Math.hypot(dx, dy) || 1;
    const c = [(from[0] + to[0]) / 2 - (dy / len) * bend * len, (from[1] + to[1]) / 2 + (dx / len) * bend * len];
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = ease(i / steps), v = 1 - t;
      pts.push([v * v * from[0] + 2 * v * t * c[0] + t * t * to[0], v * v * from[1] + 2 * v * t * c[1] + t * t * to[1]]);
    }
    return pts;
  };

  const run = () => {
    if (document.hidden) return;
    timers.forEach(clearTimeout); timers = [];
    if (box) { box.remove(); box = null; }
    const W = disc.clientWidth, H = disc.clientHeight;
    if (!W || !H) return;
    /* التشكيل في نص الصورة، وفوق بطاقة الاسم والسعر وبعيد عن الحواف */
    const pill = disc.querySelector(".hs__copy");
    const pillTop = pill ? pill.getBoundingClientRect().top - disc.getBoundingClientRect().top : H * 0.78;
    const maxW = W * (narrow ? 0.92 : 0.80), maxH = Math.max(H * 0.16, Math.min(H * 0.46, pillTop - H * 0.08));
    let hyW = maxW, hyH = hyW * HY_ASPECT;
    if (hyH > maxH) { hyH = maxH; hyW = hyH / HY_ASPECT; }
    const cx = W / 2;
    const cy = Math.max(hyH / 2 + H * 0.05, Math.min(H * 0.5, pillTop - hyH / 2 - H * 0.05));

    seed = 20261216;
    const b = document.createElement("div");
    b.className = "swarm"; b.setAttribute("aria-hidden", "true");
    b.style.setProperty("--sw", (hyW * 1.45).toFixed(0) + "px");
    b.style.setProperty("--sh", (hyH * 2.35).toFixed(0) + "px");
    b.style.setProperty("--sy", cy.toFixed(0) + "px");
    const frag = document.createDocumentFragment();
    const anims = [];
    const key = (t, x, y) => ({ offset: Math.max(0, Math.min(1, t / TOTAL)), transform: "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0)", easing: "linear" });

    for (let i = 0; i < N; i++) {
      const s = (narrow ? 9 : 14) + Math.round(rnd() * (narrow ? 3 : 4));
      /* كل نحلة بحجم وزاوية وشفافية مختلفة شوية، ومكانها على الحرف مش مضبوط بالمليمتر = شكل طبيعي مش شبكة */
      const rot = (rnd() * 2 - 1) * 30, sc = 0.88 + rnd() * 0.24, opa = 0.82 + rnd() * 0.14;
      const tx = cx + (HY[i][0] - 0.5) * hyW + (rnd() * 2 - 1) * (hyW * 0.010);
      const ty = cy + (HY[i][1] - 0.5) * hyH + (rnd() * 2 - 1) * (hyH * 0.012);
      const mx = W * between(0.12, 0.88), my = H * between(0.10, 0.90);
      const side = Math.floor(rnd() * 4), pad = Math.max(W, H) * between(0.10, 0.26);
      let ex, ey;
      if (side === 0) { ex = -pad; ey = H * between(0.05, 0.95); }
      else if (side === 1) { ex = W + pad; ey = H * between(0.05, 0.95); }
      else if (side === 2) { ex = W * between(0.03, 0.97); ey = -pad; }
      else { ex = W * between(0.03, 0.97); ey = H + pad; }
      const outSide = Math.floor(rnd() * 4), opad = Math.max(W, H) * between(0.12, 0.30);
      let ox, oy;
      if (outSide === 0) { ox = -opad; oy = H * between(0.05, 0.95); }
      else if (outSide === 1) { ox = W + opad; oy = H * between(0.05, 0.95); }
      else if (outSide === 2) { ox = W * between(0.03, 0.97); oy = -opad; }
      else { ox = W * between(0.03, 0.97); oy = H + opad; }

      const t0 = between(0, 480), d1 = between(1450, 1950);   /* سرعة الطيران نفس البرودكشن (1.4-1.9 ثانية للمشوار) */
      const t1 = Math.max(t0 + d1 + between(150, 400), between(1900, 2400));
      const d2 = between(1400, 1700);
      const t2 = t1 + d2;
      const t3 = Math.max(T_OUT, t2 + between(900, 1150)), d3 = between(1400, 1800);

      const kf = [];
      curve([ex, ey], [mx, my], between(-0.26, 0.26), easeOut, 9).forEach((p, n) => kf.push(key(t0 + d1 * n / 9, p[0], p[1])));
      kf.push(key(t1, mx, my));
      curve([mx, my], [tx, ty], between(-0.16, 0.16), easeOut, 9).forEach((p, n) => { if (n) kf.push(key(t1 + d2 * n / 9, p[0], p[1])); });
      kf.push(key(t3, tx, ty));
      curve([tx, ty], [ox, oy], between(-0.2, 0.2), easeIn, 8).forEach((p, n) => { if (n) kf.push(key(t3 + d3 * n / 8, p[0], p[1])); });

      const el = document.createElement("span");
      el.className = "swarm__b";
      el.style.cssText = "left:0;top:0";
      const f = document.createElement("span");
      f.className = "swarm__f";
      f.style.cssText = "--fd:" + (between(-1.9, -0.3)).toFixed(2) + "s;--ft:" + between(1.5, 2.7).toFixed(2) + "s";
      const bee = document.createElement("i");
      bee.className = "swarm__i";
      bee.style.cssText = "--s:" + s + "px;--r:" + rot.toFixed(0) + "deg";
      f.appendChild(bee); el.appendChild(f); frag.appendChild(el);

      const r0 = rot + between(-18, 18), rMid = rot * 0.5 + between(-12, 12);
      anims.push([el, kf, TOTAL]);
      anims.push([bee, [
        { offset: 0, opacity: 0, transform: "scale(" + (0.5 * sc).toFixed(2) + ") rotate(" + r0.toFixed(0) + "deg)", easing: "ease-out" },
        { offset: Math.max(0.02, (t0 + d1 * 0.6) / TOTAL), opacity: opa, transform: "scale(" + sc.toFixed(2) + ") rotate(" + rMid.toFixed(0) + "deg)", easing: "linear" },
        { offset: Math.max(0.05, (t1 - 170) / TOTAL), opacity: opa, transform: "scale(" + (sc * 1.07).toFixed(2) + ") rotate(" + (rMid * 0.35).toFixed(0) + "deg)", easing: "ease-out" },
        { offset: Math.max(0.08, (t2 + 90) / TOTAL), opacity: opa, transform: "scale(" + sc.toFixed(2) + ") rotate(0deg)", easing: "linear" },
        { offset: Math.min(0.97, t3 / TOTAL), opacity: opa, transform: "scale(" + sc.toFixed(2) + ") rotate(0deg)", easing: "ease-in" },
        { offset: 1, opacity: 0, transform: "scale(" + (0.55 * sc).toFixed(2) + ") rotate(" + between(-34, 34).toFixed(0) + "deg)" }
      ], TOTAL]);
    }
    b.appendChild(frag);
    disc.appendChild(b); box = b;
    anims.forEach(a => { if (a[0].animate) a[0].animate(a[1], { duration: a[2], fill: "both" }); });

    requestAnimationFrame(() => { b.classList.add("is-in"); later(3600, () => { b.classList.add("is-hy"); disc.classList.add("is-writing"); }); });
    later(T_OUT, () => { b.classList.remove("is-hy"); disc.classList.remove("is-writing"); });
    later(TOTAL + 120, () => { b.remove(); disc.classList.remove("is-writing"); if (box === b) box = null; });
  };

  window.__heroSwarm = run;
  const arm = () => setTimeout(run, 600);
  if (document.readyState === "complete") arm(); else addEventListener("load", arm, { once: true });
})();


/* ---------------- Testimonials: آراء حقيقية من testimonials.json، والقسم مخفي لو فاضي ---------------- */
(function () {
  const sec = $("#reviews"); if (!sec) return;
  fetch("/testimonials.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : []).then(list => {
    if (!Array.isArray(list)) return;
    const ok = list.filter(t => t && typeof t.text === "string" && t.text.trim()).slice(0, 12);
    if (!ok.length) return;
    const wrap = $("#reviewList");
    ok.forEach(t => {
      const f = document.createElement("figure"); f.className = "review";
      const q = document.createElement("blockquote"); q.textContent = t.text.trim().slice(0, 400);
      const c = document.createElement("figcaption"); c.textContent = String(t.name || "عميل").slice(0, 60) + (t.city ? "، " + String(t.city).slice(0, 40) : "");
      f.append(q, c); wrap.appendChild(f);
    });
    sec.hidden = false;
  }).catch(() => {});
})();

/* ---------------- Custom order ---------------- */
(function () {
  const pSel = $("#cProduct"), sSel = $("#cSize"), qOut = $("#cQty"), list = $("#cList"), go = $("#cGo");
  pSel.innerHTML = PRODUCTS.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
  const fillSizes = () => { sSel.innerHTML = customSizesFor(pSel.value).map(z => `<option value="${esc(z)}">${esc(z)}</option>`).join(""); };
  fillSizes(); pSel.addEventListener("change", fillSizes);
  let q = 1; const setQ = n => { const v = Math.max(1, Math.min(99, n)); if (v !== q) roll(qOut, v > q ? 1 : -1); q = v; qOut.textContent = q; };
  $("#cInc").addEventListener("click", () => setQ(q + 1)); $("#cDec").addEventListener("click", () => setQ(q - 1));
  $("#cAdd").addEventListener("click", () => { addToCart(pSel.value, q, sSel.value, customPrice(pSel.value, sSel.value) == null, true); setQ(1); pop($("#cAdd")); });
  function draw() {
    const mine = cart.map((i, idx) => ({ i, idx })).filter(x => x.i.custom);
    list.hidden = go.hidden = mine.length === 0;
    list.innerHTML = mine.map(({ i, idx }) => `<li data-idx="${idx}"><span class="cart__name">${esc(byId(i.id).name)}<span class="cart__tag">${esc(i.size)} × ${i.qty}${customPrice(i.id, i.size) == null ? " (السعر بيتأكد معاك)" : " - " + customPrice(i.id, i.size) * i.qty + " ج.م"}</span></span><button type="button" class="cart__rm" data-act="rm" aria-label="احذف ${esc(byId(i.id).name)} من القايمة">حذف</button></li>`).join("");
  }
  list.addEventListener("click", e => { const b = e.target.closest("button[data-act=rm]"); if (!b) return; cart.splice(+b.closest("li").dataset.idx, 1); saveCart(); renderCart(); });
  const orig = renderCart; renderCart = function () { orig(); draw(); }; renderCart();
})();

/* ---------------- Scroll reveal + topbar shadow ---------------- */
(function () {
  const els = $$("[data-reveal]");
  if (reduceMotion || !("IntersectionObserver" in window)) { els.forEach(e => e.classList.add("in")); }
  else {
    /* كل عنصر بيظهر مرة واحدة: إعادة الحركة مع كل سكرول بتتعب العين */
    const io = new IntersectionObserver(es => es.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
    }), { threshold: 0.1, rootMargin: "0px 0px -4% 0px" });
    els.forEach(e => io.observe(e));
  }
  const bar = $(".topbar"); const on = () => bar.classList.toggle("scrolled", getScrollY() > 8);
  window.addEventListener("scroll", on, { passive: true }); on();
})();


/* ---------------- Header: mobile menu + active section ---------------- */
(function () {
  const btn = document.getElementById("menuBtn"), nav = document.getElementById("mainNav"), bar = document.getElementById("top");
  if (!btn || !nav) return;
  const close = () => { nav.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); document.body.classList.remove("menu-open"); };
  btn.addEventListener("click", () => { const o = nav.classList.toggle("open"); btn.setAttribute("aria-expanded", o ? "true" : "false"); document.body.classList.toggle("menu-open", o); });
  nav.addEventListener("click", e => { if (e.target.closest("a")) close(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  document.addEventListener("click", e => { if (!bar.contains(e.target)) close(); });
  const links = [...nav.querySelectorAll("[data-nav]")];
  const secs = links.map(a => document.getElementById(a.dataset.nav)).filter(Boolean);
  const setActive = () => {
    const y = getScrollY() + 120; let cur = secs[0];
    secs.forEach(s => { if (s.offsetTop <= y) cur = s; });
    if (getScrollY() >= getScrollMax() - 4) cur = secs[secs.length - 1];
    links.forEach(a => a.classList.toggle("active", cur && a.dataset.nav === cur.id));
  };
  window.addEventListener("scroll", setActive, { passive: true }); window.addEventListener("resize", setActive); setActive();
})();

/* ---------------- Skin motion: hero intro, ribbon, scroll progress ---------------- */
(function () {
  const hero = $("#hero"); if (!hero) return;
  const plate = $(".hero__plate", hero);
  const ready = () => hero.classList.add("is-ready");
  if (plate && plate.decode) { plate.decode().then(ready).catch(ready); } else setTimeout(ready, 60);
  setTimeout(ready, 900); // never hold the intro hostage to one image
})();
(function () {
  const bar = $("#scrollProgress"); if (!bar) return;
  let ticking = false;
  const paint = () => {
    ticking = false;
    const max = getScrollMax();
    const p = max > 0 ? Math.min(1, Math.max(0, getScrollY() / max)) : 0;
    bar.style.transform = `scaleX(${p})`;
  };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(paint); } }, { passive: true });
  addEventListener("resize", paint); paint();
})();
/* hero product leans a few pixels with the pointer: depth, not decoration */
(function () {
  const hero = $("#hero"); if (!hero || reduceMotion) return;
  if (!matchMedia("(pointer:fine)").matches) return;
  let raf = null, tx = 0, ty = 0;
  hero.addEventListener("pointermove", e => {
    const r = hero.getBoundingClientRect();
    tx = ((e.clientX - r.left) / r.width - .5) * -18;
    ty = ((e.clientY - r.top) / r.height - .5) * -12;
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = null; hero.style.setProperty("--px", tx.toFixed(1) + "px"); hero.style.setProperty("--py", ty.toFixed(1) + "px"); });
  }, { passive: true });
  hero.addEventListener("pointerleave", () => { hero.style.setProperty("--px", "0px"); hero.style.setProperty("--py", "0px"); });
})();

/* ---------------- About: منتجاتنا بتلف حوالين الشعار ---------------- */
(function () {
  const stage = $("#aboutOrbit"); if (!stage) return;
  const chips = $$(".orbit__chip", stage), paths = $$(".orbit__path", stage);
  if (!chips.length) return;
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W = 0, H = 0, raf = 0, last = 0, tt = 0, paused = false, items = [], rings = [];

  function geometry() {
    const core = stage.querySelector(".orbit__core");
    const coreHalf = core ? core.offsetWidth / 2 : 60;
    const single = W < 520;                       // phone: one ring, everything circles the emblem
    const groups = single
      ? [chips.slice()]
      : [0, 1].map(ri => chips.filter(c => (+c.dataset.ring || 0) === ri));
    const halfW = groups.map(g => g.reduce((m, c) => Math.max(m, c.offsetWidth / 2), 0));
    const halfH = groups.map(g => g.reduce((m, c) => Math.max(m, c.offsetHeight / 2), 0));
    const fit = i => Math.min(1 - (halfW[i] + 6) / (W / 2), 1 - (halfH[i] + 6) / (H / 2));
    let fOuter, fInner;
    if (single) {
      fOuter = Math.max(.5, Math.min(fit(0), .84));
      fInner = 0;
    } else {
      fOuter = Math.max(.55, Math.min(fit(1), .84));
      fInner = Math.min(fit(0), fOuter * .7);
      fInner = Math.max(fInner, Math.min((coreHalf + halfW[0] + 10) / (W / 2), fOuter - .14));
    }
    rings = single
      ? [{ f: fOuter, turn: 150, start: -90, els: groups[0] }]
      : [{ f: fInner, turn: 96, start: -90, els: groups[0] }, { f: fOuter, turn: 142, start: -45, els: groups[1] }];
  }

  function place() {
    const cx = W / 2, cy = H / 2;
    items.forEach(o => {
      const rad = o.a * Math.PI / 180;
      const wob = reduceMotion ? 0 : Math.sin(tt * .9 + o.i * 1.7) * 3;
      const x = Math.cos(rad) * o.r.f * cx;
      const y = Math.sin(rad) * o.r.f * cy + wob;
      o.el.style.transform = `translate(-50%,-50%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    });
  }

  function build() {
    W = stage.clientWidth; H = stage.clientHeight;
    if (!W || !H) return;
    geometry();
    paths.forEach((p, i) => {
      const r = rings[i];
      if (!r) { p.style.display = "none"; return; }
      p.style.display = ""; p.style.width = (r.f * W).toFixed(1) + "px"; p.style.height = (r.f * H).toFixed(1) + "px";
    });
    items = [];
    rings.forEach(r => r.els.forEach((el, k) => items.push({ el, r, a: r.start + (360 * k) / r.els.length, i: items.length })));
    place();
    stage.classList.add("is-ready");
    run();
  }

  function tick(now) {
    raf = 0;
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
    if (!paused) { tt += dt; items.forEach(o => { o.a = (o.a + (360 / o.r.turn) * dt) % 360; }); place(); }
    raf = requestAnimationFrame(tick);
  }
  function run() { if (reduceMotion || raf || !items.length) return; last = 0; raf = requestAnimationFrame(tick); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; }

  build();
  stage.addEventListener("pointerenter", () => { paused = true; });
  stage.addEventListener("pointerleave", () => { paused = false; });
  stage.addEventListener("focusin", () => { paused = true; });
  stage.addEventListener("focusout", () => { paused = false; });
  let rt = 0;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(build, 150); });
  if (reduceMotion) return;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? run() : stop()), { rootMargin: "160px" }).observe(stage);
  }
})();


/* ---- editorial why/how motion: parallax + drawn sequence ---- */
(() => {
  const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const why = document.querySelector(".whyx");
  const how = document.querySelector(".howx");
  if (!why && !how) return;
  const steps = how ? [].slice.call(how.querySelectorAll(".howx__step")) : [];
  let raf = 0, inWhy = false, inHow = false;
  const c01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  function paint() {
    raf = 0;
    const vh = window.innerHeight;
    if (why && inWhy && !calm) {
      const r = why.getBoundingClientRect();
      const t = c01((vh - r.top) / (vh + r.height));
      why.style.setProperty("--par", (t * 54 - 27).toFixed(1) + "px");
    }
    if (how) {
      const r = how.getBoundingClientRect();
      const p = calm ? 1 : c01((vh * 0.84 - r.top) / (r.height * 0.7));
      how.style.setProperty("--p", p.toFixed(3));
      if (!calm) how.style.setProperty("--hpar", ((p - .5) * 40).toFixed(1) + "px");
      steps.forEach((s, i) => s.classList.toggle("is-on", p >= (i + 1) / (steps.length + .55)));
    }
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(paint); };
  addEventListener("scroll", kick, { passive: true });
  addEventListener("resize", kick);
  if ("IntersectionObserver" in window) {
    if (why) new IntersectionObserver(es => { inWhy = es[0].isIntersecting; kick(); }, { rootMargin: "140px" }).observe(why);
    if (how) new IntersectionObserver(es => { inHow = es[0].isIntersecting; kick(); }, { rootMargin: "140px" }).observe(how);
  } else { inWhy = inHow = true; }
  kick();
})();

/* الصفحة جاهزة: شريط التحميل يكمّل ويختفي */
if (typeof window.__rkLoad === "function") window.__rkLoad(1);
