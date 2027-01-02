import assert from "node:assert/strict";
import { test } from "node:test";
import { plan } from "../src/calculator.js";

const example = {
  typical: { input: 1500, output: 600 },
  longest: { input: 8000, output: 4000 },
  priceIn: 2, priceOut: 10, extra: 0,
  packs: [{ price: 9, credits: 500 }, { price: 29, credits: 2000 }, { price: 129, credits: 10000 }],
  keep: 70, feePercent: 2.9, feeFixed: 0.3,
};
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`);

test("the example on the page", () => {
  const result = plan(example);
  near(result.typicalCost, 0.009);
  near(result.longestCost, 0.056);
  assert.equal(result.charge, 3);
  assert.equal(result.reserve, 17);
  const [starter] = result.packs;
  assert.equal(starter.requests, 166);
  near(starter.afterStripe, 8.439);
  near(starter.profit, 8.439 - 166 * 0.009);
});

test("every pack leaves at least the share you asked for, whatever the numbers", () => {
  const random = (min, max) => min + Math.random() * (max - min);
  let checked = 0;
  for (let i = 0; i < 5000; i++) {
    const keep = Math.round(random(0, 90));
    const result = plan({
      typical: { input: random(0, 20000), output: random(1, 8000) },
      longest: { input: random(0, 100000), output: random(1, 64000) },
      priceIn: random(0.05, 15), priceOut: random(0.2, 75), extra: random(0, 0.1),
      packs: Array.from({ length: 3 }, () => ({ price: random(3, 200), credits: Math.ceil(random(10, 20000)) })),
      keep, feePercent: random(0, 7), feeFixed: random(0, 0.5),
    });
    if (result.problem) continue;
    checked++;
    assert.ok(result.reserve >= result.charge);
    for (const pack of result.packs) assert.ok(pack.share >= keep - 1e-6, `${pack.share} is below ${keep}`);
  }
  assert.ok(checked > 1000, `only ${checked} plans were possible`);
});

test("says what is wrong instead of showing a wrong number", () => {
  assert.match(plan({ ...example, packs: [] }).problem, /Add a pack/);
  assert.match(plan({ ...example, packs: [{ price: 0, credits: 10 }, { price: 5, credits: 0 }] }).problem, /Add a pack/);
  assert.match(plan({ ...example, priceIn: 0, priceOut: 0 }).problem, /one request/);
  assert.match(plan({ ...example, packs: [{ price: 1, credits: 100 }] }).problem, /\$1 pack/);
});

test("tells you when a credit is too big", () => {
  assert.equal(plan(example).coarse, false);
  assert.equal(plan({ ...example, packs: [{ price: 9, credits: 50 }] }).coarse, true);
});
