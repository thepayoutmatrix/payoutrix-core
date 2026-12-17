import {
  distanceToBreach,
  dailyLossRemaining,
  bindingBuffer,
  consistencyCheck,
  payoutReadiness,
  payoutToBank,
  futuresPositionSize,
  FUTURES_POINT_VALUES,
} from "../src/index.js";

// A $50k futures evaluation: $2k EOD-trailing drawdown, $1k daily loss.
const dd = distanceToBreach({
  initialBalance: 50000,
  currentEquity: 50400,
  maxDrawdown: 2000,
  mode: "trailing-eod",
  highestEodBalance: 51000,
});
console.log(`Drawdown floor ${dd.floor}, buffer left ${dd.buffer}`);

const day = dailyLossRemaining({
  dayStartBalance: 50500,
  currentEquity: 50400,
  dailyLossLimit: 1000,
});
console.log(`Daily-loss room left today: ${day.remaining}`);

const budget = bindingBuffer([dd.buffer, day.remaining]) * 0.1;
const size = futuresPositionSize({
  riskBudget: budget,
  stopPoints: 12,
  pointValue: FUTURES_POINT_VALUES.MNQ,
});
console.log(
  `Risk budget ${budget} -> ${size.contracts} MNQ contracts (actual risk ${size.actualRisk})`,
);

const consistency = consistencyCheck({
  bestDayProfit: 35,
  totalProfit: 175,
  capPct: 15,
});
console.log(
  `Best day is ${consistency.bestDaySharePct}% of profit; ` +
    `${consistency.additionalProfitNeeded.toFixed(2)} more profit needed for a 15% cap`,
);

const payout = payoutReadiness({
  totalProfit: 2000,
  bestDayProfit: 300,
  tradingDays: 10,
  minTradingDays: 5,
  minProfit: 100,
  consistencyCapPct: 35,
  payoutCap: 1000,
  profitSplitPct: 90,
});
console.log(`Payout ready: ${payout.ready}, trader share $${payout.traderShare}`);

const bank = payoutToBank({
  grossPayout: payout.traderShare,
  platformFeePct: 0,
  fxRate: 88,
  fxSpreadPct: 1,
});
console.log(
  `At ₹88/$ with 1% spread, bank receives about ₹${Math.round(bank.localAmount)}`,
);
