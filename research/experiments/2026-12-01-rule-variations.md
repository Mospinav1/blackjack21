# How much does each table-rule preset cost a basic-strategy player, and does the engine match published figures?

**Date:** 2026-12-01 · **Author:** quant-researcher agent · **Play money only.**

## Hypothesis
With flat betting and the built-in basic strategy, the measured edge for each preset in `public/src/rules.js`
matches the Wizard of Odds house-edge calculator ("basic strategy with cut card" figure) within 2 standard errors.
The two penetration presets (50%, 85%) should match the Vegas preset, because penetration does not change
basic-strategy EV in a 6-deck shoe (apart from a tiny cut-card effect).

## Setup
- **Code version:** `public/src` at commit `99bf657` (byte-identical at `3d75f82`). Run from a scratch copy
  (`/tmp/bjsim/src`), so the parallel agent's uncommitted edits are **not** included.
- **Presets:** all 7 in `PRESETS` (rules below). Basic strategy (`basic`), flat 1 unit (`flat`).
- **Hands:** 6 seeds (1–6) × 1,500,000 = **9,000,000 hands per preset**, pooled (sum of `net` and `wagered`).
  Target SE ≤ 0.05% needs (1.15 / 0.0005)² ≈ 5.3M hands; 9M gives SE ≈ 0.038%.
- **Common random numbers:** the same seeds 1–6 are used for every preset. Vegas, 6:5, Deep and Shallow use the
  same 6-deck shoe order. Vegas and 6:5 play **identical cards and decisions** because basic strategy ignores the
  blackjack payout, so their difference is measured almost exactly.
- **Reference:** Wizard of Odds Blackjack House Edge Calculator, https://wizardofodds.com/games/blackjack/calculator/
  (accessed 2026-12-01). Settings: dealer peeks (loses only original bet vs dealer BJ), split to 4 hands,
  no resplitting aces, no hitting split aces, double on any two cards. The calculator gives three figures. We compare to
  **"basic strategy with cut card"**: total-dependent basic strategy with a cut card, which is what this engine models.
  The "optimal" figure (composition-dependent strategy, shuffle after every hand) is shown for context. Rule-effect
  deltas are also on https://wizardofodds.com/games/blackjack/rule-variations/.
- **Command** (scratch runner `/tmp/bjsim/run.mjs`, 4 jobs in parallel with `xargs -P4`):
  ```js
  // node run.mjs '{"preset":"Vegas","play":"basic","bet":"flat","hands":1500000,"seed":1}'
  import { simulate } from './src/sim.js';
  import { PRESETS } from './src/rules.js';
  const job = JSON.parse(process.argv[2]);
  const name = Object.keys(PRESETS).find(k => k.startsWith(job.preset));
  const rules = { ...PRESETS[name], ...(job.override || {}) };
  const r = simulate({ rules, hands: job.hands, play: job.play, bet: job.bet, seed: job.seed });
  delete r.curve; console.log(JSON.stringify({ ...job, presetName: name, ...r }));
  ```
  Preset prefixes used: `Vegas`, `Downtown`, `6:5`, `Double deck`, `Single deck`, `Deep`, `Shallow`; seeds 1..6.
  Equivalent CLI for one cell: `npm run sim -- --play basic --bet flat --preset "Downtown" --hands 1500000 --seed 3`.
- Pooled SD: √(Σ nᵢ(sdᵢ² + meanᵢ²)/N − mean²). SE = SD / (avgBet·√N). Compute time: about 27 s wall on 4 cores
  (this run and the Hi-Lo runs together).

## Results (player edge; negative = house advantage)

| Preset | Rules | Edge % | SE % | 95% CI % | Wizard (BS, cut card) | Wizard optimal | Measured − Wizard | SD/hand | Median max DD per 1.5M-hand run (u) |
|---|---|---|---|---|---|---|---|---|---|
| Vegas Strip | 6D S17 DAS LS 3:2, 75% | **−0.353** | 0.038 | [−0.427, −0.278] | −0.354 | −0.331 | +0.001 (0.0 SE) | 1.141 | 5,832 |
| Downtown | 6D **H17** DAS LS 3:2, 75% | **−0.548** | 0.038 | [−0.623, −0.473] | −0.551 | −0.527 | +0.003 (0.1 SE) | 1.146 | 8,870 |
| 6:5 trap | 6D S17 DAS LS **6:5**, 75% | **−1.712** | 0.037 | [−1.785, −1.638] | −1.713 | −1.690 | +0.001 (0.0 SE) | 1.125 | 25,703 |
| Double deck | **2D** S17 DAS **no LS**, 65% | **−0.238** | 0.038 | [−0.313, −0.162] | −0.255 | −0.178 | +0.017 (0.4 SE) | 1.150 | 4,480 |
| Single deck | **1D H17 no DAS no LS**, 60% | **−0.318** | 0.038 | [−0.392, −0.243] | −0.303 | −0.152 | −0.015 (0.4 SE) | 1.139 | 5,186 |
| Deep penetration | 6D S17 DAS LS, **85%** | **−0.346** | 0.038 | [−0.421, −0.272] | −0.354 | −0.331 | +0.008 (0.2 SE) | 1.141 | 5,618 |
| Shallow penetration | 6D S17 DAS LS, **50%** | **−0.346** | 0.038 | [−0.421, −0.272] | −0.354 | −0.331 | +0.008 (0.2 SE) | 1.141 | 5,302 |

Per-seed edges (%), seeds 1–6:
Vegas −0.365 −0.347 −0.343 −0.269 −0.486 −0.304 · Downtown −0.581 −0.498 −0.573 −0.488 −0.678 −0.469 ·
6:5 −1.728 −1.708 −1.703 −1.628 −1.837 −1.666 · 2D −0.205 −0.243 −0.278 −0.285 −0.226 −0.188 ·
1D −0.257 −0.168 −0.484 −0.328 −0.244 −0.424 · Deep −0.363 −0.314 −0.359 −0.298 −0.424 −0.320 ·
Shallow −0.322 −0.318 −0.316 −0.311 −0.520 −0.291.
(Deep and Shallow pooled to the same 3 decimals by coincidence: nets −31,168.5 vs −31,166.5 units.)

### Rule effects relative to Vegas

| Change vs Vegas | Measured Δ edge | SE of Δ | Wizard Δ (calculator) |
|---|---|---|---|
| H17 (Downtown) | −0.195 | ≈0.054 (independent arms, conservative) | −0.197 |
| 6:5 blackjack | **−1.359** | ≈0.002 (identical cards, only BJ payouts differ) | −1.360 |
| 2D, no surrender, 65% pen. | +0.115 | ≈0.054 | +0.099 |
| 1D H17 no DAS no LS, 60% pen. | +0.035 | ≈0.054 | +0.051 |
| 85% penetration | +0.007 | ≈0.054 | ≈0 |
| 50% penetration | +0.007 | ≈0.054 | ≈0 |

## Conclusion
- **The engine reproduces the published house edges.** Every preset is within 0.5 SE of the Wizard of Odds
  "basic strategy with cut card" figure, and every 95% CI contains the published value. No differences exceed 2×SE.
- The 6:5 payout costs **1.36%**: the 6:5 preset has about 4.8 times the house edge of the 3:2 game (1.71% vs 0.35%). This is
  the biggest rule effect by far. Because the two arms use identical cards, this delta is measured to about ±0.002%.
- H17 costs about 0.2%. The 2-deck and 1-deck games are *better* for the player than the 6-deck Vegas game, even though
  they lose late surrender (and, for 1D, DAS and S17).
- Penetration does not change basic-strategy EV (both penetration presets are within 0.01% of Vegas, far inside noise).
  Penetration only matters for counters (see `2026-12-01-hilo-penetration.md`).
- Caveat for the single-deck preset: the engine uses one multi-deck (4–8D, DAS) chart for every preset. Pair splits
  like 2-2/3-3 vs 2–3, 4-4 vs 5–6 and 6-6 vs 2 assume DAS, and 1D-specific doubles (e.g. 11 vs A, 8 vs 5–6) are missing.
  This should cost a few hundredths of a percent compared with the true 1D basic strategy, but the measured gap (−0.015 ± 0.038) is too
  small to resolve with 9M hands.

## Next questions
- Resolve the single-deck strategy-mismatch cost to ±0.02%. That needs about 3 × (1.15/0.0002)² ≈ 30M+ hands, or a
  paired comparison once a deck-specific chart exists (propose this to `game-engine-developer`).
- The H17 chart omits 8-8 vs A surrender (Wizard H17 basic strategy). It is a minor effect and should be checked once the chart is updated.
- Turn the Vegas/Downtown/6:5 figures into `npm test` sanity checks with ±3 SE tolerance, per CLAUDE.md rule 3.
