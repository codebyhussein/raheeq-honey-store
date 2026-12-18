"use strict";
const test = require("node:test"); const assert = require("node:assert"); const fs = require("fs"); const vm = require("vm");
const { CATALOG } = require("../lib/catalog");
test("كتالوج السيرفر = PRODUCTS في app.js (أسعار وأحجام)", () => {
  const src = fs.readFileSync(__dirname + "/../public/app.js", "utf8");
  const m = src.match(/const PRODUCTS = (\[[\s\S]*?\n\]);/);
  const products = JSON.parse(JSON.stringify(vm.runInNewContext(m[1])));
  assert.strictEqual(products.length, CATALOG.length);
  for (const p of products) {
    const c = CATALOG.find(x => x.id === p.id); assert.ok(c, p.id);
    assert.deepStrictEqual(c.sizes.map(s => [s.label, s.price]), p.sizes.map(s => [s.label, s.price]), p.id);
  }
});
