# payoutrix-core

**Prop-firm risk math as pure functions** — distance to breach, daily-loss
room, consistency rules, payout readiness, payout-to-bank conversion and
position sizing capped by the buffer you actually have left.

Funded accounts rarely die from one bad trade. They die from sizing against
the wrong limit: the daily loss that is almost gone, the trailing floor that
ratcheted up after a green run, or the consistency rule that quietly blocks
the payout. This library does that arithmetic exactly, from numbers you read
off your own dashboard.

- Zero dependencies, plain ES modules — runs in Node 18+ and the browser.
- No broker login, no order placement, no market data, no tracking.
- Every calculation is pinned by hand-computed test cases.
- Phone-first demo in English/Hindi (`docs/index.html`), data never leaves
  the device.

> Planning aid, not financial advice. Prop firms change rules without
> notice — always verify a preset against your own account terms.

## Quick start

```bash
git clone https://github.com/thepayoutmatrix/payoutrix-core.git
cd payoutrix-core
npm test
npm run example
```

```js
import {
  distanceToBreach,
  dailyLossRemaining,
  bindingBuffer,
  futuresPositionSize,
  FUTURES_POINT_VALUES,
} from "payoutrix-core";

// $50k account, $2k EOD-trailing drawdown, highest closed balance $51k
const dd = distanceToBreach({
  initialBalance: 50000,
  currentEquity: 50400,
  maxDrawdown: 2000,
  mode: "trailing-eod",
  highestEodBalance: 51000,
});
// dd.floor = 49000, dd.buffer = 1400

const day = dailyLossRemaining({
  dayStartBalance: 50500,
  currentEquity: 50400,
  dailyLossLimit: 1000,
});
// day.remaining = 900

// Size against whichever limit binds first, risking at most 10% of it
const budget = bindingBuffer([dd.buffer, day.remaining]) * 0.1; // 90
const size = futuresPositionSize({
  riskBudget: budget,
  stopPoints: 12,
  pointValue: FUTURES_POINT_VALUES.MNQ,
});
// size.contracts = 3, size.actualRisk = 72
```

## API

| Function | Answers |
| --- | --- |
| `distanceToBreach` | Where is the max-drawdown floor (static / trailing-intraday / trailing-EOD, optional lock at initial balance) and how much room is left? |
| `dailyLossRemaining` | How much can still be lost today before the daily limit trips? |
| `consistencyCheck` | Is the best day within the cap, and how much more profit on other days dilutes it into compliance? |
| `payoutReadiness` | Can a payout be requested now? Lists every blocker (days, minimum profit, consistency) plus the trader share after split and cap. |
| `payoutToBank` | After platform fees and FX spread, how much local currency actually reaches the bank? |
| `bindingBuffer` | The smallest room across your limits — the one that binds first. |
| `futuresPositionSize` | Whole contracts (NQ/MNQ/ES/MES/GC/MGC point values included) whose stop risk fits the budget. Rounds down, never up. |
| `forexLotSize` | Lot size rounded down to the broker lot step. |

## Rule presets dataset

`data/` holds a machine-readable preset schema. The rule of the dataset:
**every figure carries its official source URL and the date it was last
verified.** Anything that cannot be pinned to a source is `null` and listed
as unverified — never guessed. Other tools are welcome to consume the
dataset; see `docs/RULE_PRESETS.md` and `CONTRIBUTING.md` for how presets
are added and reviewed.

## Roadmap

- Verified presets for major futures and CFD programmes
- Discord bot (`/risk`, `/consistency`, `/payout`) for trading communities
- Local CSV journal import (browser-only, nothing uploaded)
- Seeded Monte Carlo pass/payout simulation with assumptions shown

## Maintainer

Built and maintained by **Prabhat Kumar**, a funded trader who runs a
prop-firm trader community. Issues and preset contributions are welcome —
see `CONTRIBUTING.md`.

## License

MIT — see `LICENSE`. The Payoutrix name and brand are not covered by the
code license.
