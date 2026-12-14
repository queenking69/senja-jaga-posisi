import { test } from "node:test";
import assert from "node:assert/strict";
import { sizePosition, suggestedStopPct, exposurePct } from "../lib/risk.mjs";

test("risk budget math: 1% of Rp10jt, 5% stop -> Rp2jt position", () => {
  const p = sizePosition({ capitalIdr: 10_000_000, riskPct: 1, priceIdr: 1_000_000, stopPct: 5, change24h: 1, change7d: 2 });
  assert.equal(p.riskBudgetIdr, 100_000);
  assert.equal(p.positionIdr, 2_000_000);
  assert.equal(p.lossAtStopIdr, 100_000);
  assert.equal(p.units, 2);
  assert.equal(p.verdict, "AMAN");
});

test("spot cap: position never exceeds capital", () => {
  const p = sizePosition({ capitalIdr: 1_000_000, riskPct: 5, priceIdr: 100, stopPct: 2, change24h: 0.5, change7d: 1 });
  assert.equal(p.capped, true);
  assert.equal(p.positionIdr, 1_000_000);
  assert.ok(p.lossAtStopIdr < p.riskBudgetIdr);
});

test("tight stop vs real volatility is flagged", () => {
  const p = sizePosition({ capitalIdr: 10_000_000, riskPct: 1, priceIdr: 100, stopPct: 3, change24h: 6, change7d: 10 });
  assert.equal(p.stopTooTight, true);
  assert.equal(p.verdict, "STOP TERLALU RAPAT");
});

test("wild token verdict", () => {
  const p = sizePosition({ capitalIdr: 10_000_000, riskPct: 1, priceIdr: 100, stopPct: 25, change24h: 18, change7d: 40 });
  assert.equal(p.verdict, "JANGAN DULU");
});

test("suggested stop floor and cap", () => {
  assert.equal(suggestedStopPct(0, 0), 2);
  assert.equal(suggestedStopPct(50, 90), 35);
});

test("ladder weights sum to ~100 and blended entry below spot", () => {
  const p = sizePosition({ capitalIdr: 10_000_000, riskPct: 2, priceIdr: 1000, stopPct: 10, change24h: 2, change7d: 3 });
  const sum = p.ladder.reduce((s, r) => s + r.weightPct, 0);
  assert.ok(Math.abs(sum - 100) <= 1);
  assert.ok(p.blendedEntryIdr < 1000);
  assert.equal(p.ladder.length, 3);
});

test("ladder rungs below stop are dropped", () => {
  const p = sizePosition({ capitalIdr: 10_000_000, riskPct: 1, priceIdr: 1000, stopPct: 4, change24h: 1, change7d: 1 });
  assert.equal(p.ladder.length, 2); // -6% rung is past the 4% stop
});

test("scenarios: stop loss equals risk budget when uncapped, +2R doubles it", () => {
  const p = sizePosition({ capitalIdr: 10_000_000, riskPct: 1, priceIdr: 100, stopPct: 5, change24h: 1, change7d: 1 });
  assert.equal(p.scenarios[0].pnlIdr, -100_000);
  assert.equal(p.scenarios[2].pnlIdr, 200_000);
});

test("invalid inputs throw", () => {
  assert.throws(() => sizePosition({ capitalIdr: 0, riskPct: 1, priceIdr: 1, stopPct: 5 }));
  assert.throws(() => sizePosition({ capitalIdr: 1, riskPct: 1, priceIdr: 1, stopPct: 100 }));
});

test("exposure pct from wallet holdings", () => {
  assert.equal(exposurePct([{ symbol: "SOL", valueIdr: 500_000 }], "SOL", 10_000_000), 5);
  assert.equal(exposurePct([], "SOL", 10_000_000), 0);
});
