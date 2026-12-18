"use strict";
// تخزين الطلبات في Postgres. db = أي كائن عنده query(text, params) => { rows } (pg.Pool أو PGlite).
const SCHEMA = `
CREATE SEQUENCE IF NOT EXISTS order_no_seq START 1001;
CREATE TABLE IF NOT EXISTS orders (
  id BIGSERIAL PRIMARY KEY,
  order_no BIGINT NOT NULL UNIQUE DEFAULT nextval('order_no_seq'),
  request_id TEXT NOT NULL UNIQUE,
  payload_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_address TEXT NOT NULL DEFAULT '',
  customer_notes TEXT NOT NULL DEFAULT '',
  items JSONB NOT NULL,
  total INTEGER,
  needs_pricing BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'new',
  notified_at TIMESTAMPTZ,
  notify_attempts INTEGER NOT NULL DEFAULT 0,
  notify_error TEXT,
  last_notify_at TIMESTAMPTZ
);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS sale_prices JSONB;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS collected NUMERIC(12,2);
CREATE TABLE IF NOT EXISTS admin_auth_failures (
  id BIGSERIAL PRIMARY KEY,
  key TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS events (
  day DATE NOT NULL DEFAULT CURRENT_DATE,
  name TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, name)
);
CREATE TABLE IF NOT EXISTS product_costs (
  product_id TEXT NOT NULL,
  size TEXT NOT NULL,
  cost NUMERIC(12,2) NOT NULL CHECK (cost >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (product_id, size)
);
CREATE TABLE IF NOT EXISTS product_prices (
  product_id TEXT NOT NULL,
  size TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (product_id, size)
);
CREATE TABLE IF NOT EXISTS expenses (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  kind TEXT NOT NULL CHECK (kind IN ('per_unit','per_order','fixed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_auth_failures_key_at ON admin_auth_failures (key, at);
CREATE INDEX IF NOT EXISTS orders_phone_created ON orders (customer_phone, created_at);
CREATE INDEX IF NOT EXISTS orders_pending ON orders (id) WHERE notified_at IS NULL;
`;
const EXPENSE_KINDS = ["per_unit", "per_order", "fixed"];
const STATUSES = ["new", "confirmed", "delivered", "cancelled"];

function rowToOrder(r) {
  if (!r) return null;
  return {
    id: Number(r.id), orderNo: Number(r.order_no), requestId: r.request_id, payloadHash: r.payload_hash, createdAt: new Date(r.created_at).toISOString(),
    customer: { name: r.customer_name, phone: r.customer_phone, address: r.customer_address, notes: r.customer_notes },
    items: typeof r.items === "string" ? JSON.parse(r.items) : r.items,
    total: r.total == null ? null : Number(r.total), needsPricing: !!r.needs_pricing, status: r.status,
    notifiedAt: r.notified_at ? new Date(r.notified_at).toISOString() : null,
    salePrices: r.sale_prices == null ? null : (typeof r.sale_prices === "string" ? JSON.parse(r.sale_prices) : r.sale_prices), collected: r.collected == null ? null : Number(r.collected),
    notifyAttempts: Number(r.notify_attempts), notifyError: r.notify_error || null
  };
}

function createStore(db) {
  let ready = null;
  const ensure = () => ready || (ready = db.query ? (async () => { for (const stmt of SCHEMA.split(";").map(s => s.trim()).filter(Boolean)) await db.query(stmt); })() : Promise.resolve());
  return {
    async init() { await ensure(); },
    // بيرجع { order, duplicate }. نفس requestId مرتين = نفس الطلب، مفيش طلب تاني.
    async createOrder(o) {
      await ensure();
      const ins = await db.query(
        `INSERT INTO orders (request_id, payload_hash, customer_name, customer_phone, customer_address, customer_notes, items, total, needs_pricing)
         VALUES ($1,$9,$2,$3,$4,$5,$6::jsonb,$7,$8) ON CONFLICT (request_id) DO NOTHING RETURNING *`,
        [o.requestId, o.customer.name, o.customer.phone, o.customer.address, o.customer.notes, JSON.stringify(o.items), o.total, o.needsPricing, o.payloadHash]);
      if (ins.rows.length) return { order: rowToOrder(ins.rows[0]), duplicate: false };
      const ex = await db.query(`SELECT * FROM orders WHERE request_id=$1`, [o.requestId]);
      return { order: rowToOrder(ex.rows[0]), duplicate: true };
    },
    async findByRequestId(requestId) { await ensure(); const r = await db.query(`SELECT * FROM orders WHERE request_id=$1`, [requestId]); return rowToOrder(r.rows[0]); },
    async recentCountByPhone(phone, minutes) {
      await ensure();
      const r = await db.query(`SELECT count(*)::int AS n FROM orders WHERE customer_phone=$1 AND created_at > now() - ($2::int * interval '1 minute')`, [phone, minutes]);
      return r.rows[0].n;
    },
    // بنحجز الطلب قبل الإرسال عشان محاولتين متوازيتين ما يبعتوش نفس الإشعار.
    async claimForNotify(id, minGapSeconds) {
      await ensure();
      const r = await db.query(
        `UPDATE orders SET notify_attempts = notify_attempts + 1, last_notify_at = now()
         WHERE id=$1 AND notified_at IS NULL AND (last_notify_at IS NULL OR last_notify_at < now() - ($2::int * interval '1 second')) RETURNING *`,
        [id, minGapSeconds]);
      return rowToOrder(r.rows[0]);
    },
    async markNotified(id) { await ensure(); await db.query(`UPDATE orders SET notified_at=now(), notify_error=NULL WHERE id=$1`, [id]); },
    async markNotifyFailed(id, err) { await ensure(); await db.query(`UPDATE orders SET notify_error=$2 WHERE id=$1`, [id, String(err).slice(0, 300)]); },
    async pendingNotifications(limit) {
      await ensure();
      const r = await db.query(`SELECT * FROM orders WHERE notified_at IS NULL AND notify_attempts < 50 ORDER BY id LIMIT $1`, [limit]);
      return r.rows.map(rowToOrder);
    },
    async listOrders(limit) {
      await ensure();
      const r = await db.query(`SELECT * FROM orders ORDER BY id DESC LIMIT $1`, [limit]);
      return r.rows.map(rowToOrder);
    },
    async recordAuthFailure(key) {
      await ensure();
      await db.query(`INSERT INTO admin_auth_failures (key) VALUES ($1)`, [key]);
      await db.query(`DELETE FROM admin_auth_failures WHERE at < now() - interval '1 day'`);
    },
    async countAuthFailures(key, minutes) {
      await ensure();
      const r = key == null
        ? await db.query(`SELECT count(*)::int AS n FROM admin_auth_failures WHERE at > now() - ($1::int * interval '1 minute')`, [minutes])
        : await db.query(`SELECT count(*)::int AS n FROM admin_auth_failures WHERE key=$1 AND at > now() - ($2::int * interval '1 minute')`, [key, minutes]);
      return r.rows[0].n;
    },
    // إحصائيات خاصة: عدّاد يومي لكل نوع حدث. مفيش IP ولا كوكيز ولا بيانات شخصية.
    async recordEvent(name) {
      await ensure();
      await db.query(`INSERT INTO events (day, name, n) VALUES (CURRENT_DATE, $1, 1) ON CONFLICT (day, name) DO UPDATE SET n = events.n + 1`, [name]);
    },
    async eventStats(days) {
      await ensure();
      const r = await db.query(`SELECT to_char(day,'YYYY-MM-DD') AS day, name, n FROM events WHERE day > CURRENT_DATE - $1::int ORDER BY day DESC`, [days]);
      return r.rows.map(x => ({ day: x.day, name: x.name, n: Number(x.n) }));
    },
    // تكلفة المنتجات والمصاريف: للأدمن بس، مش بتظهر في أي endpoint عام.
    async listCosts() { await ensure(); const r = await db.query(`SELECT product_id, size, cost FROM product_costs ORDER BY product_id, size`); return r.rows.map(x => ({ productId: x.product_id, size: x.size, cost: Number(x.cost) })); },
    async setCost(productId, size, cost) {
      await ensure();
      if (cost == null) await db.query(`DELETE FROM product_costs WHERE product_id=$1 AND size=$2`, [productId, size]);
      else await db.query(`INSERT INTO product_costs (product_id, size, cost) VALUES ($1,$2,$3) ON CONFLICT (product_id, size) DO UPDATE SET cost=$3, updated_at=now()`, [productId, size, cost]);
    },
    async listPrices() { await ensure(); const r = await db.query(`SELECT product_id, size, price FROM product_prices`); return r.rows.map(x => ({ productId: x.product_id, size: x.size, price: Number(x.price) })); },
    async setPrice(productId, size, price) {
      await ensure();
      if (price == null) await db.query(`DELETE FROM product_prices WHERE product_id=$1 AND size=$2`, [productId, size]);
      else await db.query(`INSERT INTO product_prices (product_id, size, price) VALUES ($1,$2,$3) ON CONFLICT (product_id, size) DO UPDATE SET price=$3, updated_at=now()`, [productId, size, price]);
    },
    async listExpenses() { await ensure(); const r = await db.query(`SELECT id, name, amount, kind, to_char(created_at AT TIME ZONE 'Africa/Cairo','YYYY-MM-DD') AS day FROM expenses ORDER BY created_at DESC, id DESC`); return r.rows.map(x => ({ id: Number(x.id), name: x.name, amount: Number(x.amount), kind: x.kind, day: x.day })); },
    async addExpense(name, amount, kind, day) {
      if (!EXPENSE_KINDS.includes(kind)) throw new Error("bad kind");
      await ensure();
      if (day) await db.query(`INSERT INTO expenses (name, amount, kind, created_at) VALUES ($1,$2,$3,($4::date + time '12:00') AT TIME ZONE 'Africa/Cairo')`, [String(name).slice(0, 60), amount, kind, day]);
      else await db.query(`INSERT INTO expenses (name, amount, kind) VALUES ($1,$2,$3)`, [String(name).slice(0, 60), amount, kind]);
    },
    async deleteExpense(id) { await ensure(); await db.query(`DELETE FROM expenses WHERE id=$1`, [id]); },
    // سعر البيع الفعلي لكل بند (لو اتفق عليه سعر غير سعر الموقع) والمبلغ المستلم. للأدمن بس.
    async setOrderPrices(id, prices, collected) {
      await ensure();
      const r = await db.query(`UPDATE orders SET sale_prices=$2::jsonb, collected=$3 WHERE id=$1 RETURNING *`, [id, prices ? JSON.stringify(prices) : null, collected]);
      return rowToOrder(r.rows[0]);
    },
    // طلب يدوي (اتباع برا الموقع، زي واتساب): مفيش إشعار، وبيتحسب مسلَّم ومدفوع.
    async createManualOrder(o) {
      await ensure();
      const rid = "manual-" + require("crypto").randomBytes(20).toString("hex");
      const r = await db.query(
        `INSERT INTO orders (request_id, payload_hash, customer_name, customer_phone, customer_address, customer_notes, items, total, needs_pricing, status, notified_at, collected)
         VALUES ($1,'manual',$2,$3,$4,$5,$6::jsonb,$7,FALSE,$8,now(),$9) RETURNING *`,
        [rid, o.name, o.phone, o.address || "", o.notes || "", JSON.stringify(o.items), o.total, o.status, o.collected]);
      return rowToOrder(r.rows[0]);
    },
    async getOrder(id) { await ensure(); const r = await db.query(`SELECT * FROM orders WHERE id=$1`, [id]); return rowToOrder(r.rows[0]); },
    async setStatus(id, status) {
      if (!STATUSES.includes(status)) throw new Error("bad status");
      await ensure();
      const r = await db.query(`UPDATE orders SET status=$2 WHERE id=$1 RETURNING *`, [id, status]);
      return rowToOrder(r.rows[0]);
    }
  };
}
const EVENT_NAMES = ["visit", "add_to_order", "wa_footer"];
module.exports = { createStore, EXPENSE_KINDS, STATUSES, SCHEMA, EVENT_NAMES };
