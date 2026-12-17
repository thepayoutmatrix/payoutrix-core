import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FUTURES_POINT_VALUES,
  distanceToBreach,
  dailyLossRemaining,
  consistencyCheck,
  payoutReadiness,
  payoutToBank,
  bindingBuffer,
  futuresPositionSize,
  forexLotSize,
} from "../src/index.js";

// Every expected value below is hand-computed, not copied from the code.

test("static drawdown floor and buffer", () => {
  // 50,000 account, 2,000 max DD -> floor 48,000. Equity 49,500 -> buffer 1,500.
  const r = distanceToBreach({
    initialBalance: 50000,
    currentEquity: 49500,
    maxDrawdown: 2000,
    mode: "static",
  });
  assert.equal(r.floor, 48000);
  assert.equal(r.buffer, 1500);
  assert.equal(r.breached, false);
});

test("trailing intraday floor follows peak equity", () => {
  // Peak 52,000, DD 2,000 -> floor 50,000. Equity 50,400 -> buffer 400.
  const r = distanceToBreach({
    initialBalance: 50000,
    currentEquity: 50400,
    maxDrawdown: 2000,
    mode: "trailing-intraday",
    peakEquity: 52000,
  });
  assert.equal(r.floor, 50000);
  assert.equal(r.buffer, 400);
});

test("trailing floor locks at initial balance", () => {
  // Peak 53,000 would put floor at 51,000, but lock caps it at 50,000.
  const r = distanceToBreach({
    initialBalance: 50000,
    currentEquity: 52500,
    maxDrawdown: 2000,
    mode: "trailing-intraday",
    peakEquity: 53000,
    locksAtInitial: true,
  });
  assert.equal(r.floor, 50000);
  assert.equal(r.buffer, 2500);
});

test("EOD trailing uses highest closed balance, breach flagged", () => {
  // Highest EOD 51,000, DD 2,000 -> floor 49,000. Equity 48,900 -> breached.
  const r = distanceToBreach({
    initialBalance: 50000,
    currentEquity: 48900,
    maxDrawdown: 2000,
    mode: "trailing-eod",
    highestEodBalance: 51000,
  });
  assert.equal(r.floor, 49000);
  assert.equal(r.buffer, -100);
  assert.equal(r.breached, true);
});

test("daily loss remaining", () => {
  // Day start 50,000, limit 1,000 -> floor 49,000. Equity 49,650 -> 650 left.
  const r = dailyLossRemaining({
    dayStartBalance: 50000,
    currentEquity: 49650,
    dailyLossLimit: 1000,
  });
  assert.equal(r.floor, 49000);
  assert.equal(r.remaining, 650);
  assert.equal(r.breached, false);
});

test("consistency: 15% cap needs total = best day / 0.15", () => {
  // Best day 35, cap 15% -> total needed 233.33. At total 175, share is 20%.
  const r = consistencyCheck({ bestDayProfit: 35, totalProfit: 175, capPct: 15 });
  assert.equal(r.bestDaySharePct, 20);
  assert.equal(r.compliant, false);
  assert.ok(Math.abs(r.totalProfitNeeded - 233.3333) < 0.001);
  assert.ok(Math.abs(r.additionalProfitNeeded - 58.3333) < 0.001);
});

test("consistency compliant at exactly the cap", () => {
  // Best day 30 of 200 total = 15% exactly.
  const r = consistencyCheck({ bestDayProfit: 30, totalProfit: 200, capPct: 15 });
  assert.equal(r.bestDaySharePct, 15);
  assert.equal(r.compliant, true);
  assert.equal(r.additionalProfitNeeded, 0);
});

test("payout readiness lists every blocker", () => {
  const r = payoutReadiness({
    totalProfit: 175,
    bestDayProfit: 35,
    tradingDays: 4,
    minTradingDays: 5,
    minProfit: 100,
    consistencyCapPct: 15,
    payoutCap: 250,
    profitSplitPct: 80,
  });
  assert.equal(r.ready, false);
  assert.equal(r.blockers.length, 2); // one more day + consistency
  assert.equal(r.eligibleProfit, 175);
  assert.equal(r.traderShare, 140); // 80% of 175
});

test("payout readiness passes and caps eligible profit", () => {
  const r = payoutReadiness({
    totalProfit: 2000,
    bestDayProfit: 300,
    tradingDays: 10,
    minTradingDays: 5,
    minProfit: 100,
    consistencyCapPct: 35,
    payoutCap: 1000,
    profitSplitPct: 90,
  });
  assert.equal(r.ready, true);
  assert.deepEqual(r.blockers, []);
  assert.equal(r.eligibleProfit, 1000);
  assert.equal(r.traderShare, 900);
});

test("payout to bank applies fee then FX spread", () => {
  // 1,000 gross, 5% fee -> 950. Rate 88 with 1% spread -> 87.12.
  // 950 * 87.12 = 82,764.
  const r = payoutToBank({
    grossPayout: 1000,
    platformFeePct: 5,
    fxRate: 88,
    fxSpreadPct: 1,
  });
  assert.equal(r.afterFees, 950);
  assert.ok(Math.abs(r.effectiveFxRate - 87.12) < 1e-9);
  assert.ok(Math.abs(r.localAmount - 82764) < 1e-6);
});

test("binding buffer is the smallest room", () => {
  assert.equal(bindingBuffer([1500, 650, 2000]), 650);
});

test("futures sizing rounds down, MNQ point value", () => {
  assert.equal(FUTURES_POINT_VALUES.MNQ, 2);
  assert.equal(FUTURES_POINT_VALUES.GC, 100);
  // Risk 100, stop 12 points on MNQ ($2/pt) -> $24/contract -> 4 contracts, $96.
  const r = futuresPositionSize({
    riskBudget: 100,
    stopPoints: 12,
    pointValue: FUTURES_POINT_VALUES.MNQ,
  });
  assert.equal(r.contracts, 4);
  assert.equal(r.actualRisk, 96);
  assert.equal(r.tooSmall, false);
});

test("futures sizing reports too-small budget", () => {
  // One GC contract with a 5-point stop risks $500; budget is $100.
  const r = futuresPositionSize({
    riskBudget: 100,
    stopPoints: 5,
    pointValue: FUTURES_POINT_VALUES.GC,
  });
  assert.equal(r.contracts, 0);
  assert.equal(r.tooSmall, true);
});

test("forex lot sizing rounds down to lot step", () => {
  // Risk 50, stop 30 pips, $10/pip/lot -> 0.1666 lots -> 0.16, risk $48.
  const r = forexLotSize({ riskBudget: 50, stopPips: 30 });
  assert.equal(r.lots, 0.16);
  assert.equal(r.actualRisk, 48);
});

test("invalid inputs throw instead of returning silent nonsense", () => {
  assert.throws(
    () =>
      distanceToBreach({
        initialBalance: 50000,
        currentEquity: 50000,
        maxDrawdown: 0,
      }),
    RangeError,
  );
  assert.throws(
    () => consistencyCheck({ bestDayProfit: 10, totalProfit: 100, capPct: 100 }),
    RangeError,
  );
  assert.throws(
    () => futuresPositionSize({ riskBudget: 100, stopPoints: -5, pointValue: 2 }),
    RangeError,
  );
});
