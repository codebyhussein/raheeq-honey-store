"use strict";
// بيربط الإعدادات الحقيقية (متغيرات البيئة) بالخدمة. كل دالة API بتناديه.
const { createStore } = require("./store");
const { configStatus, makeService } = require("./service");
let cached;
function getRuntime(env = process.env, overrides = {}) {
  const cfg = configStatus(env);
  if (!cfg.ok) return { cfg };
  if (overrides.store) return { cfg, store: overrides.store, service: makeService({ store: overrides.store, env, fetchImpl: overrides.fetchImpl, waitUntil: overrides.waitUntil }) };
  if (!cached) {
    const { Pool } = require("pg");
    const pool = new Pool({ connectionString: env.DATABASE_URL, max: 1, idleTimeoutMillis: 10000, connectionTimeoutMillis: 8000 });
    const store = createStore(pool);
    cached = { cfg, store, service: makeService({ store, env }) };
  }
  return cached;
}
module.exports = { getRuntime };
