"use strict";
const $ = s => document.querySelector(s);
const ST = { new: "جديد", confirmed: "اتأكد", delivered: "اتسلّم", cancelled: "اتلغى" };
const SCOL = { new: "#e0a21a", confirmed: "#4f9a37", delivered: "#3a74c0", cancelled: "#c24b4b" };
const FLOW = ["new", "confirmed", "delivered"];
let pw = ""; // كلمة السر في الذاكرة بس: مش بتتخزّن في المتصفح ولا بتتحط في رابط
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => (Math.round(n || 0)).toLocaleString("en-US");
const PREF_KEY = "raheeq_admin_prefs";
const prefs = Object.assign({ showTest: false, refresh: 60 }, (() => { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch (e) { return {}; } })());
const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) { /* ignore */ } };
let PRICES = [], COSTS = [], EXPENSES = [], CATALOG = [], GRAMS = {}, ORDERS = [], STATS = [], maxSeen = 0, timer = null;
const F = { status: "all", q: "", sort: "new", range: "all" }; // فلاتر صفحة الطلبات
let chartMode = "orders", openId = null;

async function api(method, body) {
  const r = await fetch("/api/admin", { method, headers: { "Authorization": "Bearer " + pw, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({})); return { status: r.status, j };
}
function toast(m) { const t = $("#toast"); t.textContent = m; t.style.display = "block"; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = "none", 2200); }
// واتساب بياخد أرقام بس: 01xxxxxxxxx ← 20…، وأي رقم دولي بيتسيب بكود دولته زي ما هو
const waLink = phone => {
  let d = String(phone == null ? "" : phone).replace(/[^0-9]/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = "20" + d.slice(1);
  return "https://wa.me/" + d;
};
const isTest = o => {
  const pd = String(o.customer.phone == null ? "" : o.customer.phone).replace(/[^0-9]/g, "");
  const testNums = ["01055791095", "01000000000", "01012345678", "201055791095", "966512345678"];
  return /تجرب|بجرب|اختبار|للحذف|\btest\b/i.test((o.customer.name || "") + " " + (o.customer.notes || "")) || testNums.indexOf(pd) >= 0;
}; // أرقام الاختبار (رقم صاحب المتجر وأرقام وهمية)
const pool = () => ORDERS.filter(o => prefs.showTest || !isTest(o));       // الطلبات المعروضة
const real = () => ORDERS.filter(o => !isTest(o));                          // للأرقام: من غير التجارب
const counted = () => real().filter(o => o.status !== "cancelled");         // للإيرادات: من غير الملغي
const dkey = d => { const x = new Date(d); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
const lastDays = n => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (n - 1 - i)); return dkey(d); });
const itemsText = o => o.items.map(i => `${i.name}${i.size ? " " + i.size : ""}${i.inquiry ? "" : " ×" + i.qty}`).join("، ");
const dt = d => new Date(d).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" });

/* ---------- profit (التكلفة والمصاريف) ---------- */
const KIND = { per_unit: "على كل وحدة", per_order: "على كل طلب", fixed: "ثابتة (مرة واحدة)" };
function unitCost(id, size) {
  const hit = COSTS.find(c => c.productId === id && c.size === size); if (hit) return hit.cost;
  const g = GRAMS[size]; if (!g) return null;
  const base = COSTS.find(c => c.productId === id && GRAMS[c.size]); // تناسب مع الوزن لو الحجم مش مسجّل
  return base ? base.cost * g / GRAMS[base.size] : null;
}
const effPrice = (id, size, base) => { const o = PRICES.find(x => x.productId === id && x.size === size); return o ? o.price : base; };
const sumKind = k => EXPENSES.filter(e => e.kind === k).reduce((a, e) => a + e.amount, 0);
// ربح الطلب: الإيراد - تكلفة المنتجات - مصاريف الوحدة - مصاريف الطلب. null لو فيه تكلفة ناقصة أو طلب محتاج تسعير.
const linePrice = (o, k) => { const v = o.salePrices && o.salePrices[k]; return v != null ? v : (o.items[k].linePrice || 0); };
const orderRev = o => o.collected != null ? o.collected : o.items.reduce((a, i, k) => a + (i.inquiry && !(o.salePrices && o.salePrices[k] != null) ? 0 : linePrice(o, k)), 0);
const resolved = o => !o.needsPricing || o.items.every((i, k) => !i.inquiry || (o.salePrices && o.salePrices[k] != null) || (i.linePrice != null));
function orderProfit(o) {
  const priced = o.items.filter(i => !i.inquiry); let cogs = 0, missing = false, units = 0;
  o.items.forEach((i, k) => { if (i.inquiry && !(o.salePrices && o.salePrices[k] != null)) return; if (i.inquiry) { missing = true; return; } const c = unitCost(i.id, i.size); if (c == null) missing = true; else cogs += c * i.qty; units += i.qty; });
  const overhead = units * sumKind("per_unit") + sumKind("per_order");
  const rev = orderRev(o);
  return { rev, cogs, overhead, profit: (missing || !resolved(o) || !priced.length) ? null : rev - cogs - overhead };
}
const fmtP = p => p == null ? '<span class="mut">—</span>' : `<b class="${p < 0 ? "neg" : "pos"}">${money(p)} ج.م</b>`;
function profitAgg() {
  const m = new Map();
  counted().forEach(o => o.items.forEach((i, k) => { if (i.inquiry && !(o.salePrices && o.salePrices[k] != null)) return; const r = m.get(i.id) || { id: i.id, name: i.name, qty: 0, rev: 0, cogs: 0, missing: false };
    const c = unitCost(i.id, i.size); r.qty += i.qty; r.rev += linePrice(o, k); if (c == null) r.missing = true; else r.cogs += c * i.qty; m.set(i.id, r); }));
  const pu = sumKind("per_unit");
  return [...m.values()].map(r => Object.assign(r, { profit: r.missing ? null : r.rev - r.cogs - r.qty * pu }));
}
function totals(list) {
  let rev = 0, profit = 0, known = 0, unknown = 0;
  list.forEach(o => { const p = orderProfit(o); rev += p.rev; if (p.profit == null) unknown++; else { profit += p.profit; known++; } });
  return { rev, profit, known, unknown };
}

/* ---------- charts (SVG بدون مكتبات) ---------- */
function barChart(vals, labels, color, fmt, opt) {
  opt = opt || {};
  const prev = opt.prev || [];
  const W = 640, H = 200, pl = 8, pb = 22, pt = 10, n = vals.length, max = Math.max(1, ...vals, ...prev), bw = (W - pl * 2) / n;
  let g = "";
  for (let i = 0; i <= 3; i++) { const y = pt + (H - pb - pt) * (1 - i / 3); g += `<line x1="${pl}" x2="${W - pl}" y1="${y}" y2="${y}" stroke="#eee8d8"/>`; }
  // خط متقطع = نفس الأيام من الشهر اللي فات، عشان الفرق يبان من غير ما تقرا أرقام
  const line = prev.length ? `<polyline fill="none" stroke="#b9b3a0" stroke-width="1.6" stroke-dasharray="4 3" stroke-linejoin="round" points="${prev.map((v, i) => `${(pl + i * bw + bw / 2).toFixed(1)},${(H - pb - (H - pb - pt) * Math.min(v, max) / max).toFixed(1)}`).join(" ")}"/>` : "";
  const bars = vals.map((v, i) => { const h = (H - pb - pt) * v / max, x = pl + i * bw + bw * .18; return `<rect x="${x.toFixed(1)}" y="${(H - pb - h).toFixed(1)}" width="${(bw * .64).toFixed(1)}" height="${Math.max(h, v ? 2 : 0).toFixed(1)}" rx="3" fill="${color}"><title>${esc(labels[i])}: ${esc(fmt(v))}</title></rect>`; }).join("");
  const lab = labels.map((l, i) => ((n - 1 - i) % 4 === 0) ? `<text x="${(pl + i * bw + bw / 2).toFixed(1)}" y="${H - 6}" font-size="11" text-anchor="middle" fill="#8a8d80">${esc(l)}</text>` : "").join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="رسم بياني">${g}${line}${bars}${lab}<text x="${W - pl}" y="9" font-size="11" text-anchor="end" fill="#8a8d80">${esc(fmt(max))}</text></svg>`;
}
function hbars(rows, fmt) {
  const max = Math.max(1, ...rows.map(r => r.v));
  return rows.length ? rows.map(r => `<div class="bar${r.d ? " d4" : ""}"><span title="${esc(r.n)}">${esc(r.n)}</span><div class="t"><i style="width:${(100 * r.v / max).toFixed(0)}%"></i></div><b>${esc(fmt(r.v))}</b>${r.d ? `<span class="d">${r.d}</span>` : ""}</div>`).join("") : `<div class="empty">لسه مفيش بيانات.</div>`;
}
function productAgg(list) {
  const m = new Map();
  (list || counted()).forEach(o => o.items.forEach(i => { if (i.inquiry) return; const r = m.get(i.id) || { id: i.id, name: i.name, qty: 0, rev: 0, orders: 0, custom: 0 }; r.qty += i.qty; r.rev += i.linePrice || 0; r.orders++; if (i.custom) r.custom++; m.set(i.id, r); }));
  return [...m.values()];
}

/* ---------- الشهور (نظرة الشهر ومقارنته بالشهر اللي فات) ---------- */
const ORDER_CAP = 500; // لازم يطابق الحد في api/admin.js
const MONTHS = 4;      // كام شهر تختار منهم في القايمة
const curYM = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
const ymAdd = (ym, delta) => { const p = ym.split("-").map(Number); const d = new Date(p[0], p[1] - 1 + delta, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
const ymDays = ym => { const p = ym.split("-").map(Number); const n = new Date(p[0], p[1], 0).getDate(); return Array.from({ length: n }, (_, i) => dkey(new Date(p[0], p[1] - 1, i + 1))); };
const ymName = ym => { const p = ym.split("-").map(Number); return new Date(p[0], p[1] - 1, 1).toLocaleDateString("ar-EG", { month: "long" }); };
const ymLabel = ym => ymName(ym) + "\u00a0" + ym.split("-")[0];
let hMonth = curYM();
const cmpTxt = (cur, prev, fmt, plbl) => {
  const diff = cur - prev, pct = prev > 0 ? Math.round(100 * diff / prev) : null;
  const cls = diff > 0 ? "pos" : diff < 0 ? "neg" : "mut", arw = diff > 0 ? "▲" : diff < 0 ? "▼" : "•";
  return `<span class="${cls}">${arw} ${fmt(Math.abs(diff))}${pct == null ? "" : " (" + Math.abs(pct) + "%)"}</span> <span class="mut">عن ${plbl}</span>`;
};
// أرقام شهر كامل: الطلبات والإيراد والزيارات والمصاريف والربح + تفصيل يوم بيوم
function monthAgg(ym) {
  const days = ymDays(ym), set = new Set(days);
  const list = counted().filter(o => set.has(dkey(o.createdAt))), t = totals(list);
  const expenses = EXPENSES.filter(e => set.has(e.day)).reduce((a, e) => a + e.amount, 0);
  const byDay = Object.fromEntries(days.map(d => [d, { o: 0, r: 0, v: 0 }]));
  list.forEach(o => { const k = dkey(o.createdAt); if (byDay[k]) { byDay[k].o++; byDay[k].r += orderRev(o); } });
  let visits = 0, adds = 0, wa = 0;
  STATS.forEach(s => { const k = String(s.day).slice(0, 10); if (!set.has(k)) return; if (s.name === "visit") { visits += s.n; if (byDay[k]) byDay[k].v += s.n; } else if (s.name === "add_to_order") adds += s.n; else if (s.name === "wa_footer") wa += s.n; });
  return { ym, days, list, orders: list.length, revenue: t.rev, profit: t.profit, known: t.known, unknown: t.unknown, expenses, net: t.profit - expenses, visits, adds, wa, byDay };
}

/* ---------- pages ---------- */
function pageHome() {
  const c = counted(), rs = real();
  const months = Array.from({ length: MONTHS }, (_, i) => ymAdd(curYM(), -i));
  if (months.indexOf(hMonth) < 0) hMonth = months[0];
  const ym = hMonth, pm = ymAdd(ym, -1), lbl = ymLabel(ym);
  // في نص المقارنة بنكتب اسم الشهر بس (السنة بتظهر لو الشهر اللي فات من سنة تانية)
  const plbl = pm.slice(0, 4) === ym.slice(0, 4) ? ymName(pm) : ymLabel(pm);
  const M = monthAgg(ym), P = monthAgg(pm);
  const tk = dkey(new Date()), wk = new Set(lastDays(7));
  const today = c.filter(o => dkey(o.createdAt) === tk);
  const oToday = today.length, rToday = today.reduce((a, o) => a + orderRev(o), 0);
  const o7 = c.filter(o => wk.has(dkey(o.createdAt))).length;
  const nNew = rs.filter(o => o.status === "new").length;
  const moneyF = v => money(v) + " ج.م", cntF = v => v + " طلب";
  const conv = M.visits ? (100 * M.orders / M.visits).toFixed(1) + "%" : "-";
  const pconv = P.visits ? (100 * P.orders / P.visits).toFixed(1) + "%" : "-";
  const kpi = (l, v, s, cls) => `<div class="card kpi ${cls || ""}"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
  const vs = (ok, html) => ok ? html : '<span class="mut">مفيش بيانات للشهر اللي فات</span>';
  // الربح: نفس حساب الصفحة القديم (ربح الطلبات − المصاريف المسجّلة في نفس الشهر)
  const profitV = (M.known || M.expenses) ? `<span class="${M.net < 0 ? "neg" : "pos"}">${money(M.net)}</span> <small>ج.م</small>` : "-";
  const profitS = M.known
    ? `${vs(P.known > 0, cmpTxt(M.net, P.net, moneyF, plbl))}<br>ربح الطلبات ${money(M.profit)} − مصاريف ${money(M.expenses)}${M.unknown ? ` • ${M.unknown} ناقصه تكلفة` : ""}`
    : (COSTS.length ? "فيه تكلفة ناقصة" : '<a href="#/products">ضيف التكلفة من صفحة المنتجات</a>');
  // من البداية: نفس الطلبات المحسوبة فوق، بس من غير حد زمني
  const at = totals(c), aExp = EXPENSES.reduce((a, e) => a + e.amount, 0), aNet = at.profit - aExp;
  const firstTs = ORDERS.length ? Math.min.apply(null, ORDERS.map(o => new Date(o.createdAt).getTime())) : null;
  const firstDay = firstTs ? new Date(firstTs).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric", numberingSystem: "latn" }) : null;
  const firstExp = EXPENSES.map(e => e.day).filter(Boolean).sort()[0] || null;
  const truncated = ORDERS.length >= ORDER_CAP;
  const allNotes = [
    !EXPENSES.length ? '<span class="warn">مفيش مصاريف مسجّلة على النظام، فالرقم ده ربح الطلبات قبل المصاريف.</span>' : "",
    at.unknown ? `<span class="mut">${at.unknown} طلب ناقصه تكلفة ومش داخل في الربح.</span>` : "",
    truncated ? `<span class="mut">الأرقام من آخر ${ORDER_CAP} طلب بس.</span>` : ""
  ].filter(Boolean).join(" ");
  const allProfitV = at.known ? `<span class="${aNet < 0 ? "neg" : "pos"}">${money(aNet)}</span> <small>ج.م</small>` : (COSTS.length ? "-" : '<a href="#/products" style="font-size:16px">ضيف التكلفة الأول</a>');
  const allProfitS = at.known ? `ربح الطلبات ${money(at.profit)} − مصاريف ${money(aExp)}` : "محتاج تكلفة المنتجات";
  // رسم الشهر: أعمدة الشهر المختار + خط متقطع لنفس الأيام من الشهر اللي فات
  const key = { orders: "o", revenue: "r", visits: "v" }[chartMode];
  const curVals = M.days.map(k => M.byDay[k][key]);
  const prevVals = P.days.map(k => P.byDay[k][key]).slice(0, curVals.length);
  while (prevVals.length < curVals.length) prevVals.push(0);
  const series = { orders: ["#46583B", cntF], revenue: ["#C89532", moneyF], visits: ["#3a74c0", v => v + " زيارة"] }[chartMode];
  const curTotal = chartMode === "orders" ? M.orders : chartMode === "revenue" ? M.revenue : M.visits;
  const prevTotal = chartMode === "orders" ? P.orders : chartMode === "revenue" ? P.revenue : P.visits;
  const sc = ORDERS.length ? Object.keys(ST).map(k => [k, rs.filter(o => o.status === k).length]) : [];
  const tot = Math.max(1, rs.length);
  const prevProd = new Map(productAgg(P.list).map(p => [p.id, p.rev]));
  const top = productAgg(M.list).sort((a, b) => b.rev - a.rev).slice(0, 5).map(p => {
    const pv = prevProd.get(p.id) || 0, diff = p.rev - pv, pct = pv ? Math.round(100 * diff / pv) : null;
    const cls = diff > 0 ? "pos" : diff < 0 ? "neg" : "mut";
    return { n: p.name, v: p.rev, d: `<span class="${cls}">${diff > 0 ? "▲" : diff < 0 ? "▼" : "•"} ${pct == null ? "جديد" : Math.abs(pct) + "%"}</span>` };
  });
  const latest = pool().slice(0, 6);
  return `<div class="head"><h2>نظرة عامة</h2>
    <div class="mon"><label for="hmon" class="mut">الشهر</label>
    <select id="hmon">${months.map((k, i) => `<option value="${k}" ${k === ym ? "selected" : ""}>${ymLabel(k)}${i === 0 ? " (الشهر الحالي)" : ""}</option>`).join("")}</select></div></div>
  <div class="grid kpis">
    ${kpi("طلبات جديدة", nNew, "محتاجة تأكيد", nNew ? "hot" : "")}
    ${kpi("طلبات الشهر", M.orders, `${vs(P.orders > 0, cmpTxt(M.orders, P.orders, cntF, plbl))}<br>النهارده: ${oToday} • آخر 7 أيام: ${o7}`)}
    ${kpi(`الإيرادات (${lbl})`, money(M.revenue) + " <small>ج.م</small>", `${vs(P.orders > 0, cmpTxt(M.revenue, P.revenue, moneyF, plbl))}<br>النهارده: ${money(rToday)} ج.م`)}
    ${kpi(`صافي الربح بعد المصاريف (${lbl})`, profitV, profitS)}
    ${kpi("نسبة التحويل", conv, `${M.orders} طلب من ${M.visits} زيارة<br><span class="mut">${plbl}: ${pconv}</span>`, "hm")}
  </div>
  <div class="card" style="margin-bottom:14px">
    <div class="head" style="margin-bottom:10px"><h3 style="margin:0">من البداية</h3><span class="mut">${firstDay ? "أول طلب مسجّل: " + firstDay : "لسه مفيش طلبات"}</span></div>
    <div class="at">
      <div class="kpi"><div class="l">إجمالي المبيعات</div><div class="v">${money(at.rev)} <small>ج.م</small></div><div class="s">${c.length} طلب (من غير الملغي والتجارب)</div></div>
      <div class="kpi"><div class="l">إجمالي الربح بعد المصاريف</div><div class="v">${allProfitV}</div><div class="s">${allProfitS}</div></div>
      <div class="kpi"><div class="l">إجمالي المصاريف المسجّلة</div><div class="v">${money(aExp)} <small>ج.م</small></div><div class="s">${EXPENSES.length} بند${firstExp ? " • من " + firstExp : ""}</div></div>
    </div>
    ${allNotes ? `<div class="mut" style="margin-top:10px">${allNotes}</div>` : ""}
  </div>
  <div class="grid two">
    <div class="card"><div class="head" style="margin-bottom:8px"><h3 style="margin:0">${lbl}</h3><div class="seg" id="seg">${[["orders", "الطلبات"], ["revenue", "الإيرادات"], ["visits", "الزيارات"]].map(([k, t]) => `<button data-m="${k}" aria-pressed="${chartMode === k}">${t}</button>`).join("")}</div></div>
      ${barChart(curVals, M.days.map(k => String(+k.slice(8))), series[0], series[1], { prev: prevVals })}
      <div class="legend" style="margin-top:4px"><span><i class="dot" style="background:${series[0]}"></i>${lbl}</span><span><i class="lgl"></i>${ymLabel(pm)}</span></div>
      <div class="cmp">${vs(prevTotal > 0, cmpTxt(curTotal, prevTotal, series[1], plbl))}</div></div>
    <div class="card"><h3>حالة الطلبات</h3>
      <div class="stack">${sc.map(([k, n]) => `<i style="width:${100 * n / tot}%;background:${SCOL[k]}"></i>`).join("")}</div>
      <div class="legend">${sc.map(([k, n]) => `<span><i class="dot" style="background:${SCOL[k]}"></i>${ST[k]}: <b>${n}</b></span>`).join("") || '<span class="mut">لسه مفيش طلبات.</span>'}</div>
      <div class="sec"><div class="mut">قمع الزيارات — ${lbl}</div>
        <div class="bar"><span>زيارات</span><div class="t"><i style="width:100%;background:#3a74c0"></i></div><b>${M.visits}</b></div>
        <div class="bar"><span>إضافة للطلب</span><div class="t"><i style="width:${M.visits ? Math.min(100, 100 * M.adds / M.visits) : 0}%"></i></div><b>${M.adds}</b></div>
        <div class="bar"><span>طلبات</span><div class="t"><i style="width:${M.visits ? Math.min(100, 100 * M.orders / M.visits) : 0}%;background:#46583B"></i></div><b>${M.orders}</b></div>
        <div class="mut">استفسارات واتساب: ${M.wa} • الأرقام خاصة بيك بس</div></div></div>
  </div>
  <div class="grid even">
    <div class="card"><div class="head" style="margin-bottom:6px"><h3 style="margin:0">الأكتر مبيعًا (${lbl})</h3><span class="mut">مقارنة بـ${plbl}</span></div>${hbars(top, v => money(v) + " ج.م")}</div>
    <div class="card"><div class="head" style="margin-bottom:6px"><h3 style="margin:0">آخر الطلبات</h3><a href="#/orders" class="mut">عرض الكل</a></div>
      ${latest.length ? `<table><tbody>${latest.map(o => `<tr data-open="${o.id}"><td class="n">#${o.orderNo}</td><td>${esc(o.customer.name)}</td><td>${o.total != null ? money(o.total) + " ج.م" : "-"}</td><td><span class="tag ${o.status}">${ST[o.status]}</span></td></tr>`).join("")}</tbody></table>` : `<div class="empty">لسه مفيش طلبات.</div>`}</div>
  </div>`;
}
function filtered() {
  const q = F.q.trim().toLowerCase().replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
  const from = F.range === "all" ? 0 : (() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (+F.range - 1)); return d.getTime(); })();
  const l = pool().filter(o => (F.status === "all" || o.status === F.status) && new Date(o.createdAt).getTime() >= from && (!q || (o.orderNo + " " + o.customer.name + " " + o.customer.phone).toLowerCase().includes(q)));
  l.sort((a, b) => F.sort === "high" ? (b.total || 0) - (a.total || 0) : F.sort === "old" ? a.id - b.id : b.id - a.id);
  return l;
}
function pageOrders() {
  const base = pool(), cnt = k => k === "all" ? base.length : base.filter(o => o.status === k).length;
  return `<div class="head"><h2>الطلبات</h2><button class="ghost" id="csv">⬇ تصدير CSV</button></div>
  <div class="tabs" id="tabs">${[["all", "الكل"], ...Object.entries(ST)].map(([k, t]) => `<button data-f="${k}" aria-pressed="${F.status === k}">${t} (${cnt(k)})</button>`).join("")}</div>
  <div class="bar2"><input type="search" id="q" placeholder="دوّر بالاسم أو الموبايل أو رقم الطلب" value="${esc(F.q)}">
    <select id="range">${[["all", "كل الفترات"], ["1", "النهارده"], ["7", "آخر 7 أيام"], ["30", "آخر 30 يوم"]].map(([k, t]) => `<option value="${k}" ${F.range === k ? "selected" : ""}>${t}</option>`).join("")}</select>
    <select id="sort">${[["new", "الأحدث الأول"], ["old", "الأقدم الأول"], ["high", "الأعلى قيمة"]].map(([k, t]) => `<option value="${k}" ${F.sort === k ? "selected" : ""}>${t}</option>`).join("")}</select></div>
  <div class="card tbl" id="ot">${ordersTable()}</div>`;
}
function ordersTable() {
  const l = filtered();
  if (!l.length) return `<div class="empty">مفيش طلبات تطابق الفلتر.</div>`;
  return `<table class="resp"><thead><tr><th>#</th><th>التاريخ</th><th>العميل</th><th>الموبايل</th><th>المنتجات</th><th>الإجمالي</th><th>الربح</th><th>الحالة</th></tr></thead><tbody>${l.map(o => `<tr data-open="${o.id}">
    <td class="n" data-l="الطلب">#${o.orderNo}</td><td data-l="التاريخ">${esc(dt(o.createdAt))}</td><td data-l="العميل">${esc(o.customer.name)}${isTest(o) ? ' <span class="tag test">تجربة</span>' : ""}</td><td data-l="الموبايل" dir="ltr">${esc(o.customer.phone)}</td>
    <td data-l="المنتجات" class="items">${esc(itemsText(o))}</td><td data-l="الإجمالي"><b>${o.total != null ? money(o.total) + " ج.م" : "-"}</b>${o.needsPricing ? " <span class='mut'>+ تسعير</span>" : ""}</td><td data-l="الربح">${o.status === "cancelled" ? '<span class="mut">—</span>' : fmtP(orderProfit(o).profit)}</td><td data-l="الحالة"><span class="tag ${o.status}">${ST[o.status]}</span></td></tr>`).join("")}</tbody></table>`;
}
function customers() {
  const m = new Map();
  counted().concat(real().filter(o => o.status === "cancelled")).forEach(o => {
    const k = o.customer.phone, r = m.get(k) || { phone: k, name: o.customer.name, n: 0, spend: 0, last: 0, addr: "" };
    if (o.status !== "cancelled") { r.n++; r.spend += orderRev(o); }
    const t = new Date(o.createdAt).getTime(); if (t >= r.last) { r.last = t; r.name = o.customer.name; r.addr = o.customer.address || r.addr; } m.set(k, r);
  });
  return [...m.values()];
}
let cq = "";
function pageCustomers() {
  const q = cq.trim(), l = customers().filter(c => !q || (c.name + c.phone).includes(q)).sort((a, b) => b.last - a.last);
  const rep = l.filter(c => c.n > 1).length;
  return `<div class="head"><h2>العملاء</h2><span class="mut">${l.length} عميل • ${rep} بيكرروا الطلب</span></div>
  <div style="margin-bottom:10px"><input type="search" id="cq" placeholder="دوّر بالاسم أو الموبايل" value="${esc(cq)}"></div>
  <div class="card tbl">${l.length ? `<table class="resp"><thead><tr><th>العميل</th><th>الموبايل</th><th>العنوان</th><th>الطلبات</th><th>إجمالي الشراء</th><th>آخر طلب</th><th></th></tr></thead><tbody>${l.map(c => `<tr data-cust="${esc(c.phone)}"><td class="n" data-l="العميل">${esc(c.name)}</td><td data-l="الموبايل" dir="ltr">${esc(c.phone)}</td><td data-l="العنوان">${esc(c.addr || "-")}</td><td data-l="الطلبات">${c.n}</td><td data-l="الإجمالي"><b>${money(c.spend)} ج.م</b></td><td data-l="آخر طلب">${esc(dt(c.last))}</td><td><a class="mut" href="${esc(waLink(c.phone))}" target="_blank" rel="noopener">واتساب</a></td></tr>`).join("")}</tbody></table>` : `<div class="empty">لسه مفيش عملاء.</div>`}</div>`;
}
function pageProducts() {
  const l = profitAgg().sort((a, b) => b.rev - a.rev), tr = l.reduce((a, p) => a + p.rev, 0) || 1, inq = counted().reduce((a, o) => a + o.items.filter(i => i.inquiry).length, 0);
  const t = totals(counted()), fixed = sumKind("fixed");
  const rows = [].concat(...CATALOG.map(p => p.sizes.map(z => ({ p, z, c: (COSTS.find(c => c.productId === p.id && c.size === z.label) || {}).cost }))));
  return `<div class="head"><h2>المنتجات</h2><span class="mut">من الطلبات الفعلية (من غير الملغي والتجارب)</span></div>
  <div class="grid kpis">
    <div class="card kpi"><div class="l">إجمالي الإيراد</div><div class="v">${money(t.rev)} <small>ج.م</small></div><div class="s">${counted().length} طلب</div></div>
    <div class="card kpi"><div class="l">صافي الربح</div><div class="v">${t.known ? fmtP(t.profit - fixed) : "-"}</div><div class="s">${t.known ? `${t.known} طلب محسوب${t.unknown ? " • " + t.unknown + " ناقصه تكلفة" : ""}${fixed ? " • بعد المصاريف " + money(fixed) : ""}` : "ضيف التكاليف تحت"}</div></div>
  </div>
  <div class="card tbl"><h3 style="padding:4px 4px 0">الربح لكل منتج</h3>${l.length ? `<table class="resp"><thead><tr><th>المنتج</th><th>الكمية</th><th>الإيراد</th><th>التكلفة</th><th>الربح</th><th>النسبة من الإيراد</th></tr></thead><tbody>${l.map(p => `<tr style="cursor:default"><td class="n" data-l="المنتج">${esc(p.name)}</td><td data-l="الكمية">${p.qty}</td><td data-l="الإيراد">${money(p.rev)} ج.م</td><td data-l="التكلفة">${p.missing ? '<span class="mut">—</span>' : money(p.cogs + p.qty * sumKind("per_unit")) + " ج.م"}</td><td data-l="الربح">${fmtP(p.profit)}</td><td data-l="النسبة">${(100 * p.rev / tr).toFixed(0)}%</td></tr>`).join("")}</tbody></table>` : `<div class="empty">لسه مفيش مبيعات.</div>`}
  ${sumKind("per_order") ? `<div class="mut" style="margin-top:8px">مصاريف على كل طلب (${money(sumKind("per_order"))} ج.م) بتتخصم من ربح الطلب وإجمالي الربح، مش من المنتج.</div>` : ""}</div>
  <div class="card tbl" style="margin-top:14px"><h3 style="padding:4px 4px 0">الأسعار والتكلفة (بتتحفظ تلقائي)</h3>
  <table class="resp"><thead><tr><th>المنتج</th><th>الحجم</th><th>سعر البيع (على الموقع)</th><th>التكلفة</th><th>الهامش</th></tr></thead><tbody>${rows.map(r => { const pr = effPrice(r.p.id, r.z.label, r.z.price), ov = PRICES.some(x => x.productId === r.p.id && x.size === r.z.label); return `<tr style="cursor:default"><td class="n" data-l="المنتج">${esc(r.p.name)}</td><td data-l="الحجم">${esc(r.z.label)}</td><td data-l="سعر البيع"><input type="number" inputmode="numeric" min="1" step="1" class="cost-in" data-price="${esc(r.p.id)}" data-size="${esc(r.z.label)}" value="${pr == null ? "" : pr}" placeholder="قريبًا">${pr == null ? ' <span class="mut">السعر قريبًا على الموقع</span>' : ov ? ' <span class="mut">معدّل</span>' : ""}</td><td data-l="التكلفة"><input type="number" inputmode="decimal" min="0" step="0.5" class="cost-in" data-cost="${esc(r.p.id)}" data-size="${esc(r.z.label)}" value="${r.c == null ? "" : r.c}" placeholder="—"></td><td data-l="الهامش">${r.c == null || pr == null ? '<span class="mut">—</span>' : fmtP(pr - r.c - sumKind("per_unit"))}</td></tr>`; }).join("")}</tbody></table>
  <div class="mut" style="margin-top:8px">تعديل سعر البيع بيتغيّر على الموقع والطلبات الجديدة فورًا. الطلبات القديمة بتفضل بسعرها. سيب الخانة فاضية للرجوع للسعر الأصلي (وعسل بالمكسرات بيرجع "السعر قريبًا"). الطلبات المخصصة بتتحسب بالتناسب من سعر الكيلو.</div></div>
  <div class="mut" style="margin:10px 4px">استفسارات عن السعر: ${inq}. أسعار البيع بتتعدل من الكود (lib/catalog.js و PRODUCTS في app.js).</div>`;
}
function pageExpenses() {
  const tot = EXPENSES.reduce((a, e) => a + e.amount, 0), t = totals(counted());
  return `<div class="head"><h2>المصاريف</h2><span class="mut">حاجات اشتريتها (برطمانات، شوالات...) بتتخصم من الربح</span></div>
  <div class="grid kpis">
    <div class="card kpi"><div class="l">إجمالي المصاريف</div><div class="v">${money(tot)} <small>ج.م</small></div><div class="s">${EXPENSES.length} بند</div></div>
    <div class="card kpi"><div class="l">ربح الطلبات (قبل المصاريف)</div><div class="v">${t.known ? fmtP(t.profit) : "-"}</div><div class="s">${t.known} طلب محسوب${t.unknown ? " • " + t.unknown + " ناقصه تكلفة" : ""}</div></div>
    <div class="card kpi"><div class="l">صافي الربح الفعلي</div><div class="v">${t.known || tot ? fmtP(t.profit - tot) : "-"}</div><div class="s">ربح الطلبات − المصاريف</div></div>
  </div>
  <div class="card tbl"><h3 style="padding:4px 4px 0">إضافة مصروف</h3>
    <div class="xp" style="grid-template-columns:2fr 1fr 1fr auto"><input type="text" id="xn" placeholder="اسم الحاجة (مثلاً: 11 برطمان فاضي)" maxlength="60"><input type="number" id="xa" inputmode="decimal" min="0" step="0.5" placeholder="السعر"><input type="date" id="xd" value="${dkey(new Date())}"><button id="xadd">إضافة</button></div></div>
  <div class="card tbl" style="margin-top:14px">${EXPENSES.length ? `<table class="resp"><thead><tr><th>الاسم</th><th>السعر</th><th>التاريخ</th><th></th></tr></thead><tbody>${EXPENSES.map(e => `<tr style="cursor:default"><td class="n" data-l="الاسم">${esc(e.name)}</td><td data-l="السعر"><b>${money(e.amount)} ج.م</b></td><td data-l="التاريخ">${esc(e.day || "")}</td><td><button class="ghost" data-delx="${e.id}">حذف</button></td></tr>`).join("")}</tbody></table>` : '<div class="empty">لسه مفيش مصاريف.</div>'}</div>`;
}
function pageSettings() {
  return `<h2 class="page">الإعدادات</h2><div class="card">
  <div class="set"><div><b>إظهار طلبات التجربة</b><div class="mut">الطلبات اللي اسمها أو ملاحظاتها فيها "تجربة" أو "للحذف" بتتخفي وبتتشال من الأرقام.</div></div><input type="checkbox" id="pt" ${prefs.showTest ? "checked" : ""} style="width:22px;height:22px"></div>
  <div class="set"><div><b>تحديث تلقائي</b><div class="mut">بيجيب الطلبات الجديدة لوحده.</div></div><div class="w"><select id="pr">${[[30, "كل 30 ثانية"], [60, "كل دقيقة"], [300, "كل 5 دقايق"], [0, "إيقاف"]].map(([k, t]) => `<option value="${k}" ${prefs.refresh === k ? "selected" : ""}>${t}</option>`).join("")}</select></div></div>
  <div class="set"><div><b>البيانات المحمّلة</b><div class="mut">آخر ${ORDERS.length} طلب (الحد الأقصى ${ORDER_CAP}) • إحصائيات الزيارات آخر ${MONTHS} شهور.</div></div><button class="ghost" id="rl">تحديث دلوقتي</button></div>
  <div class="set"><div><b>الأمان</b><div class="mut">كلمة السر في ذاكرة الصفحة بس ومش بتتخزن. تغييرها من إعدادات Cloudflare (ADMIN_PASSWORD).</div></div></div></div>`;
}

/* ---------- drawer ---------- */
function drawer(id) {
  const o = ORDERS.find(x => x.id === id); if (!o) return closeDrawer();
  openId = id;
  const idx = FLOW.indexOf(o.status), cancelled = o.status === "cancelled";
  const next = idx >= 0 && idx < FLOW.length - 1 ? FLOW[idx + 1] : null;
  $("#drawer").innerHTML = `<div class="head"><h3>طلب #${o.orderNo} <span class="tag ${o.status}">${ST[o.status]}</span></h3><button class="ghost" id="dx" aria-label="إغلاق">✕</button></div>
  <div class="mut">${esc(dt(o.createdAt))}${isTest(o) ? ' • <span class="tag test">تجربة</span>' : ""}</div>
  <div class="steps ${cancelled ? "x" : ""}">${FLOW.map((k, i) => `<i class="${cancelled ? (i === 0 ? "on" : "") : i <= idx ? "on" : ""}" title="${ST[k]}"></i>`).join("")}</div>
  <div class="sec"><b>المنتجات</b><table style="margin-top:6px"><tbody>${o.items.map(i => `<tr style="cursor:default"><td>${i.custom ? "[مخصص] " : ""}${esc(i.name)}${i.size ? " <span class='mut'>" + esc(i.size) + "</span>" : ""}</td><td>${i.inquiry ? "<span class='mut'>استفسار</span>" : "×" + i.qty}</td><td>${i.linePrice != null ? money(i.linePrice) + " ج.م" : (i.custom ? "<span class='warn'>محتاج تسعير</span>" : "-")}</td></tr>`).join("")}</tbody></table>
    ${o.total != null ? `<div style="margin-top:8px;font-size:18px"><b>${o.needsPricing ? "إجمالي المسعّر" : "الإجمالي"}: ${money(o.total)} ج.م</b> <span class="mut">(من غير التوصيل)</span></div>` : ""}${o.needsPricing ? `<div class="warn">فيه منتج محتاج تسعير منك.</div>` : ""}</div>
  ${o.status !== "cancelled" && !o.needsPricing ? (() => { const p = orderProfit(o); return `<div class="sec"><b>الربح</b><div class="kv" style="margin-top:6px"><span>الإيراد</span><span>${money(p.rev)} ج.م</span><span>تكلفة المنتجات</span><span>${money(p.cogs)} ج.م</span><span>مصاريف (جرار/توصيل)</span><span>${money(p.overhead)} ج.م</span><span>صافي الربح</span><span>${fmtP(p.profit)}</span></div>${p.profit == null ? '<div class="mut">ضيف التكلفة في صفحة المنتجات عشان الربح يظهر.</div>' : ""}</div>`; })() : ""}
  <div class="sec"><b>سعر البيع الفعلي</b><div class="mut">لو بعت بسعر غير سعر الموقع، اكتبه هنا (سيبه فاضي لسعر الموقع).</div>
    ${o.items.map((i, k) => `<div class="set" style="padding:6px 0"><span>${esc(i.name)} ${esc(i.size || "")}${i.inquiry ? "" : " ×" + i.qty}</span><input type="number" inputmode="decimal" min="0" class="cost-in" data-pr="${k}" value="${o.salePrices && o.salePrices[k] != null ? o.salePrices[k] : ""}" placeholder="${i.linePrice != null ? i.linePrice : "—"}"></div>`).join("")}
    <div class="set" style="padding:6px 0"><span>المبلغ المستلم فعليًا</span><input type="number" inputmode="decimal" min="0" class="cost-in" id="pcol" value="${o.collected != null ? o.collected : ""}" placeholder="${money(o.total)}"></div>
    <button class="ghost" data-act="prices">حفظ الأسعار</button></div>
  <div class="sec"><b>العميل</b><div class="kv" style="margin-top:6px"><span>الاسم</span><span>${esc(o.customer.name)}</span><span>الموبايل</span><span dir="ltr" style="text-align:end">${esc(o.customer.phone)}</span><span>العنوان</span><span>${esc(o.customer.address || "لا يوجد")}</span><span>ملاحظات</span><span>${esc(o.customer.notes || "لا يوجد")}</span></div></div>
  <div class="sec"><b>الإشعار</b><div class="mut">${o.notifiedAt ? "وصل على تليجرام" : `<span class="warn">ما وصلش تليجرام ${o.notifyError ? "(" + esc(o.notifyError) + ")" : ""}</span>`}</div>${o.notifiedAt ? "" : `<button class="ghost" data-act="renotify" style="margin-top:6px">ابعته تاني</button>`}</div>
  <div class="sec"><b>إجراءات</b><div class="acts"><a class="wa" href="${esc(waLink(o.customer.phone))}" target="_blank" rel="noopener">كلّم العميل على واتساب</a>
    ${next ? `<button data-act="status" data-status="${next}" style="grid-column:1/-1">تحويل إلى: ${ST[next]}</button>` : ""}
    ${Object.keys(ST).filter(k => k !== o.status && k !== next && k !== "cancelled").map(k => `<button class="ghost" data-act="status" data-status="${k}">${ST[k]}</button>`).join("")}
    ${o.status !== "cancelled" ? `<button class="danger" data-act="status" data-status="cancelled">إلغاء الطلب</button>` : ""}
    <button class="ghost" id="cp">نسخ الموبايل</button></div></div>`;
  $("#drawer").classList.add("on"); $("#veil").classList.add("on");
}
function closeDrawer() { openId = null; $("#drawer").classList.remove("on"); $("#veil").classList.remove("on"); }

/* ---------- router ---------- */
const ROUTES = { home: ["الرئيسية", pageHome], orders: ["الطلبات", pageOrders], customers: ["العملاء", pageCustomers], products: ["المنتجات", pageProducts], expenses: ["المصاريف", pageExpenses], settings: ["الإعدادات", pageSettings] };
const cur = () => { const r = (location.hash.replace(/^#\/?/, "") || "home"); return ROUTES[r] ? r : "home"; };
function show() {
  const r = cur(); $("#view").innerHTML = ROUTES[r][1](); $("#ttl").textContent = ROUTES[r][0];
  document.querySelectorAll("aside a").forEach(a => a.classList.toggle("on", a.dataset.r === r));
  const n = real().filter(o => o.status === "new").length; $("#nb").hidden = !n; $("#nb").textContent = n;
  document.title = (n ? `(${n}) ` : "") + "لوحة تحكم رحيق الدار";
}
function csv() {
  const l = filtered(), c = v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  const rows = [["رقم الطلب", "التاريخ", "الاسم", "الموبايل", "العنوان", "المنتجات", "الإجمالي", "الحالة", "ملاحظات"]].concat(l.map(o => [o.orderNo, new Date(o.createdAt).toLocaleString("en-GB"), o.customer.name, o.customer.phone, o.customer.address, itemsText(o), o.total, ST[o.status], o.customer.notes]));
  const blob = new Blob(["\ufeff" + rows.map(r => r.map(c).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "raheeq-orders-" + dkey(new Date()) + ".csv"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast("اتصدّر " + l.length + " طلب");
}

/* ---------- data ---------- */
async function load(quiet) {
  const { status, j } = await api("GET");
  if (status === 503) { $("#loginErr").textContent = "الإدارة لسه ما اتظبطتش على السيرفر (إعدادات ناقصة)."; $("#loginErr").hidden = false; return false; }
  if (status !== 200) { if (!quiet) { pw = ""; $("#loginErr").textContent = status === 429 ? "محاولات كتير غلط. استنى 15 دقيقة وجرّب تاني." : "كلمة السر غلط."; $("#loginErr").hidden = false; } else if (status === 401) location.reload(); return false; }
  ORDERS = j.orders || []; STATS = j.stats || []; COSTS = j.costs || []; PRICES = j.prices || []; EXPENSES = j.expenses || []; CATALOG = j.catalog || []; GRAMS = j.grams || {};
  const top = ORDERS.reduce((m, o) => Math.max(m, o.id), 0);
  if (maxSeen && top > maxSeen) { const fresh = ORDERS.filter(o => o.id > maxSeen && !isTest(o)); if (fresh.length) toast("طلب جديد: #" + fresh[0].orderNo + " - " + fresh[0].customer.name); }
  maxSeen = top;
  $("#login").style.display = "none"; $("#app").classList.add("on");
  const keep = document.activeElement && document.activeElement.id; // ما نضيّعش الكتابة في خانة البحث
  if (!(keep === "q" || keep === "cq" || (document.activeElement && document.activeElement.matches && document.activeElement.matches("input,select") && cur() === "products"))) show(); else if (keep === "q") { $("#ot").innerHTML = ordersTable(); }
  if (openId) drawer(openId);
  schedule(); return true;
}
function schedule() { clearInterval(timer); if (prefs.refresh) timer = setInterval(() => load(true), prefs.refresh * 1000); }
async function act(b) {
  const id = openId; if (!id) return; b.disabled = true;
  if (b.dataset.act === "prices") {
    const prices = [...document.querySelectorAll("#drawer [data-pr]")].map(x => x.value === "" ? null : +x.value), col = $("#pcol").value;
    const { j } = await api("POST", { action: "setPrices", id, prices, collected: col === "" ? null : +col });
    await load(true); return toast(j.ok ? "اتحفظت الأسعار" : "رقم غير صحيح");
  }
  await api("POST", b.dataset.act === "status" ? { action: "status", id, status: b.dataset.status } : { action: "renotify", id });
  await load(true); toast(b.dataset.act === "status" ? "اتحدّثت الحالة" : "اتبعت تاني");
}

/* ---------- events ---------- */
$("#go").addEventListener("click", async () => { pw = $("#pw").value; $("#pw").value = ""; $("#loginErr").hidden = true; await load(); });
$("#pw").addEventListener("keydown", e => { if (e.key === "Enter") $("#go").click(); });
$("#logout").addEventListener("click", () => { pw = ""; location.reload(); });
$("#menu").addEventListener("click", () => $("#side").classList.toggle("on"));
$("#side").addEventListener("click", e => { if (e.target.closest("a")) $("#side").classList.remove("on"); });
$("#veil").addEventListener("click", closeDrawer);
document.addEventListener("keydown", e => { if (e.key === "Escape") closeDrawer(); });
window.addEventListener("hashchange", () => { closeDrawer(); if (ORDERS.length || $("#app").classList.contains("on")) show(); });
$("#drawer").addEventListener("click", e => {
  if (e.target.closest("#dx")) return closeDrawer();
  const b = e.target.closest("button[data-act]"); if (b) return act(b);
  if (e.target.closest("#cp")) { const o = ORDERS.find(x => x.id === openId); if (o && navigator.clipboard) navigator.clipboard.writeText(o.customer.phone).then(() => toast("اتنسخ الرقم")); }
});
$("#view").addEventListener("click", e => {
  const t = e.target;
  const m = t.closest("#seg button"); if (m) { chartMode = m.dataset.m; return show(); }
  const f = t.closest("#tabs button"); if (f) { F.status = f.dataset.f; return show(); }
  if (t.closest("#csv")) return csv();
  if (t.closest("#rl")) return load(true).then(() => toast("اتحدّث"));
  const c = t.closest("[data-cust]"); if (c && !t.closest("a")) { F.q = c.dataset.cust; F.status = "all"; F.range = "all"; location.hash = "#/orders"; return; }
  const dx = t.closest("[data-delx]"); if (dx) { return api("POST", { action: "deleteExpense", id: +dx.dataset.delx }).then(({ j }) => { if (j.ok) { EXPENSES = j.expenses; show(); toast("اتحذف"); } }); }
  if (t.closest("#xadd")) { const name = $("#xn").value.trim(), amount = $("#xa").value; if (!name || amount === "") return toast("اكتب الاسم والمبلغ"); return api("POST", { action: "addExpense", name, amount: +amount, kind: "fixed", day: $("#xd").value }).then(({ j }) => { if (j.ok) { EXPENSES = j.expenses; show(); toast("اتضاف"); } else toast("حصلت مشكلة"); }); }
  const r = t.closest("[data-open]"); if (r) drawer(+r.dataset.open);
});
$("#view").addEventListener("input", e => {
  if (e.target.id === "q") { F.q = e.target.value; $("#ot").innerHTML = ordersTable(); }
  if (e.target.id === "cq") { cq = e.target.value; const pos = cq.length; $("#view").innerHTML = pageCustomers(); const i = $("#cq"); i.focus(); i.setSelectionRange(pos, pos); }
});
$("#view").addEventListener("change", e => {
  const id = e.target.id;
  if (e.target.dataset && e.target.dataset.price) { const v = e.target.value; return api("POST", { action: "setPrice", productId: e.target.dataset.price, size: e.target.dataset.size, price: v === "" ? null : +v }).then(({ j }) => { if (j.ok) { PRICES = j.prices; show(); toast("اتحفظ السعر وظهر على الموقع"); } else toast("اكتب رقم صحيح (عدد صحيح أكبر من صفر)"); }); }
  if (e.target.dataset && e.target.dataset.cost) { const v = e.target.value; return api("POST", { action: "setCost", productId: e.target.dataset.cost, size: e.target.dataset.size, cost: v === "" ? null : +v }).then(({ j }) => { if (j.ok) { COSTS = j.costs; show(); toast("اتحفظت التكلفة"); } else toast("رقم غير صحيح"); }); }
  if (id === "hmon") { hMonth = e.target.value; show(); }
  else if (id === "range") { F.range = e.target.value; show(); } else if (id === "sort") { F.sort = e.target.value; show(); }
  else if (id === "pt") { prefs.showTest = e.target.checked; savePrefs(); show(); }
  else if (id === "pr") { prefs.refresh = +e.target.value; savePrefs(); schedule(); toast("اتحفظ"); }
});
