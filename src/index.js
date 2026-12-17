/**
 * payoutrix-core — prop-firm risk math as pure functions.
 *
 * No broker login, no order placement, no market data. Every function takes
 * plain numbers the trader reads from their own dashboard and returns the
 * rule arithmetic: distance to breach, daily-loss room, consistency,
 * payout readiness, payout-to-bank conversion and position sizing capped
 * by the remaining buffer.
 *
 * This is a planning aid, not financial advice. Prop firms change rules;
 * always verify against your own account terms before trading.
 */

function assertFinite(name, value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number, got ${value}`);
  }
}

function assertPositive(name, value) {
  assertFinite(name, value);
  if (value <= 0) throw new RangeError(`${name} must be > 0, got ${value}`);
}

function assertNonNegative(name, value) {
  assertFinite(name, value);
  if (value < 0) throw new RangeError(`${name} must be >= 0, got ${value}`);
}

/** USD value of a 1-point move per contract for common CME contracts. */
export const FUTURES_POINT_VALUES = Object.freeze({
  NQ: 20,
  MNQ: 2,
  ES: 50,
  MES: 5,
  GC: 100,
  MGC: 10,
});

/**
 * Distance to the max-drawdown floor.
 *
 * mode:
 *  - "static": floor fixed at initialBalance - maxDrawdown.
 *  - "trailing-intraday": floor follows peak unrealized equity.
 *  - "trailing-eod": floor follows the highest end-of-day balance.
 * locksAtInitial freezes a trailing floor at the initial balance once the
 * trail would move it above that level (a common futures-prop rule).
 */
export function distanceToBreach({
  initialBalance,
  currentEquity,
  maxDrawdown,
  mode = "static",
  peakEquity,
  highestEodBalance,
  locksAtInitial = false,
}) {
  assertPositive("initialBalance", initialBalance);
  assertFinite("currentEquity", currentEquity);
  assertPositive("maxDrawdown", maxDrawdown);

  let floor;
  if (mode === "static") {
    floor = initialBalance - maxDrawdown;
  } else if (mode === "trailing-intraday") {
    assertFinite("peakEquity", peakEquity);
    floor = peakEquity - maxDrawdown;
  } else if (mode === "trailing-eod") {
    assertFinite("highestEodBalance", highestEodBalance);
    floor = highestEodBalance - maxDrawdown;
  } else {
    throw new RangeError(
      `mode must be "static", "trailing-intraday" or "trailing-eod", got ${mode}`,
    );
  }

  if (locksAtInitial && mode !== "static") {
    floor = Math.min(floor, initialBalance);
  }

  const buffer = currentEquity - floor;
  return { floor, buffer, breached: buffer <= 0 };
}

/** Room left before today's daily-loss limit trips. */
export function dailyLossRemaining({
  dayStartBalance,
  currentEquity,
  dailyLossLimit,
}) {
  assertFinite("dayStartBalance", dayStartBalance);
  assertFinite("currentEquity", currentEquity);
  assertPositive("dailyLossLimit", dailyLossLimit);

  const floor = dayStartBalance - dailyLossLimit;
  const remaining = currentEquity - floor;
  return { floor, remaining, breached: remaining <= 0 };
}

/**
 * Consistency rule: the best day may not exceed capPct% of total profit.
 * A violation usually blocks the payout, not the account — the cure is
 * more profit on other days, which this function quantifies.
 */
export function consistencyCheck({ bestDayProfit, totalProfit, capPct }) {
  assertFinite("bestDayProfit", bestDayProfit);
  assertFinite("totalProfit", totalProfit);
  assertPositive("capPct", capPct);
  if (capPct >= 100) throw new RangeError(`capPct must be < 100, got ${capPct}`);

  if (bestDayProfit <= 0) {
    return {
      bestDaySharePct: 0,
      compliant: true,
      totalProfitNeeded: 0,
      additionalProfitNeeded: 0,
    };
  }

  const totalProfitNeeded = bestDayProfit / (capPct / 100);
  const bestDaySharePct =
    totalProfit > 0 ? (bestDayProfit / totalProfit) * 100 : null;

  return {
    bestDaySharePct,
    compliant: totalProfit >= totalProfitNeeded,
    totalProfitNeeded,
    additionalProfitNeeded: Math.max(0, totalProfitNeeded - totalProfit),
  };
}

/**
 * Whether a payout can be requested now, and what blocks it.
 * payoutCap caps the gross profit eligible for this payout (null = no cap).
 * The trader share applies profitSplitPct to the eligible profit.
 */
export function payoutReadiness({
  totalProfit,
  bestDayProfit,
  tradingDays,
  minTradingDays = 0,
  minProfit = 0,
  consistencyCapPct = null,
  payoutCap = null,
  profitSplitPct = 100,
}) {
  assertFinite("totalProfit", totalProfit);
  assertFinite("bestDayProfit", bestDayProfit);
  assertNonNegative("tradingDays", tradingDays);
  assertNonNegative("minTradingDays", minTradingDays);
  assertNonNegative("minProfit", minProfit);
  assertPositive("profitSplitPct", profitSplitPct);
  if (profitSplitPct > 100) {
    throw new RangeError(`profitSplitPct must be <= 100, got ${profitSplitPct}`);
  }
  if (payoutCap !== null) assertPositive("payoutCap", payoutCap);

  const blockers = [];
  if (tradingDays < minTradingDays) {
    blockers.push(
      `needs ${minTradingDays - tradingDays} more trading day(s) (${tradingDays}/${minTradingDays})`,
    );
  }
  if (totalProfit < minProfit) {
    blockers.push(`profit ${totalProfit} is below the ${minProfit} minimum`);
  }

  let consistency = null;
  if (consistencyCapPct !== null) {
    consistency = consistencyCheck({
      bestDayProfit,
      totalProfit,
      capPct: consistencyCapPct,
    });
    if (!consistency.compliant) {
      blockers.push(
        `consistency: best day is above ${consistencyCapPct}% of total profit; ` +
          `${consistency.additionalProfitNeeded.toFixed(2)} more profit on other days needed`,
      );
    }
  }

  const eligibleProfit =
    payoutCap === null ? Math.max(0, totalProfit) : Math.min(Math.max(0, totalProfit), payoutCap);
  const traderShare = eligibleProfit * (profitSplitPct / 100);

  return {
    ready: blockers.length === 0 && totalProfit > 0,
    blockers,
    consistency,
    eligibleProfit,
    traderShare,
  };
}

/**
 * What actually reaches the bank: payout minus platform fees, converted at
 * the effective FX rate after spread. fxRate is local currency per 1 unit
 * of payout currency (e.g. INR per USD).
 */
export function payoutToBank({
  grossPayout,
  platformFeePct = 0,
  platformFeeFixed = 0,
  fxRate,
  fxSpreadPct = 0,
}) {
  assertNonNegative("grossPayout", grossPayout);
  assertNonNegative("platformFeePct", platformFeePct);
  assertNonNegative("platformFeeFixed", platformFeeFixed);
  assertPositive("fxRate", fxRate);
  assertNonNegative("fxSpreadPct", fxSpreadPct);
  if (platformFeePct >= 100) {
    throw new RangeError(`platformFeePct must be < 100, got ${platformFeePct}`);
  }
  if (fxSpreadPct >= 100) {
    throw new RangeError(`fxSpreadPct must be < 100, got ${fxSpreadPct}`);
  }

  const afterFees = Math.max(
    0,
    grossPayout * (1 - platformFeePct / 100) - platformFeeFixed,
  );
  const effectiveFxRate = fxRate * (1 - fxSpreadPct / 100);
  return {
    afterFees,
    effectiveFxRate,
    localAmount: afterFees * effectiveFxRate,
  };
}

/** The binding (smallest) buffer across daily-loss and drawdown room. */
export function bindingBuffer(buffers) {
  if (!Array.isArray(buffers) || buffers.length === 0) {
    throw new TypeError("buffers must be a non-empty array of numbers");
  }
  buffers.forEach((b, i) => assertFinite(`buffers[${i}]`, b));
  return Math.min(...buffers);
}

/**
 * Whole futures contracts whose stop-loss risk fits the budget.
 * Rounds down — never up — and reports when even one contract is too big.
 */
export function futuresPositionSize({ riskBudget, stopPoints, pointValue }) {
  assertNonNegative("riskBudget", riskBudget);
  assertPositive("stopPoints", stopPoints);
  assertPositive("pointValue", pointValue);

  const riskPerContract = stopPoints * pointValue;
  const contracts = Math.floor(riskBudget / riskPerContract);
  return {
    contracts,
    riskPerContract,
    actualRisk: contracts * riskPerContract,
    tooSmall: contracts === 0,
  };
}

/**
 * Forex/gold lot size whose stop-loss risk fits the budget, rounded down
 * to the broker's lot step. pipValuePerLot is the value of 1 pip for a
 * 1.00 lot in account currency (10 for most USD-quoted pairs and XAUUSD
 * on standard contracts — verify with your broker).
 */
export function forexLotSize({
  riskBudget,
  stopPips,
  pipValuePerLot = 10,
  lotStep = 0.01,
}) {
  assertNonNegative("riskBudget", riskBudget);
  assertPositive("stopPips", stopPips);
  assertPositive("pipValuePerLot", pipValuePerLot);
  assertPositive("lotStep", lotStep);

  const rawLots = riskBudget / (stopPips * pipValuePerLot);
  const lots = Math.floor(rawLots / lotStep) * lotStep;
  const roundedLots = Math.round(lots * 1e8) / 1e8;
  return {
    lots: roundedLots,
    actualRisk: roundedLots * stopPips * pipValuePerLot,
    tooSmall: roundedLots === 0,
  };
}
