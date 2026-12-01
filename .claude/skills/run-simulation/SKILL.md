---
name: run-simulation
description: Run and report blackjack Monte Carlo experiments with this repo's simulator, with correct statistics (standard error, confidence intervals, enough hands). Use for any question about EV, house edge, variance, bet systems, counting or rule effects.
---

# Running experiments

## Commands
```bash
npm run sim                                    # comparison suite, Vegas preset, 500k hands each
npm run sim -- --play hilo --bet hiloSpread --hands 2000000 --preset "Deep" --seed 7
```
`--preset` matches the start of a preset name in `public/src/rules.js`. Or script it directly:
```js
import { simulate } from './public/src/sim.js';
import { PRESETS } from './public/src/rules.js';
const r = simulate({ rules: PRESETS['Vegas Strip — 6D S17 DAS LS 3:2'], hands: 1e6, play: 'basic', bet: 'flat', seed: 1 });
// r: { edgePct, evPerHand, sdPerHand, avgBet, maxDrawdown, winPct, lossPct, curve[], ms }
```
Speed is about 1M hands/sec. For more than ~10M hands, run several seeds and pool the results
(sum `net` and `wagered`).

## Statistics you must report
- Edge in % = net ÷ total initial wagers.
- **SE(edge) ≈ sdPerHand ÷ (avgBet × √hands)**. The 95% CI is edge ± 1.96·SE.
  At flat betting, SD ≈ 1.15, so 1M hands gives SE ≈ 0.115% and 10M hands gives SE ≈ 0.036%.
- Hands needed for a target SE: `(1.15 / SE)²` at flat betting.
- When comparing two strategies, use **the same seed** (common random numbers), which reduces noise,
  and still report each one's SE.
- Bet-spread results: also report average bet, SD and max drawdown. Optionally include N0 = (SD/EV)² and risk of ruin.

## Reference values (sanity checks)
| Setup | Expected |
|---|---|
| Vegas preset, basic, flat | ≈ −0.36% (this repo measured −0.372% over 8M hands) |
| Same with 6:5 blackjack | ≈ 1.4% worse |
| Mimic the dealer | ≈ −5.5% to −6% |
| Martingale / Paroli vs flat | same edge within noise, much bigger SD and drawdown |

## Report template: `research/experiments/YYYY-MM-DD-<slug>.md`
```
# <Question>
Hypothesis · Setup (preset, rules line, strategies, hands, seeds, commit hash, exact command)
Results table (edge, SE, 95% CI, avg bet, SD, max DD)
Conclusion (plain English, and whether the difference exceeds 2×SE) · Next questions
```
