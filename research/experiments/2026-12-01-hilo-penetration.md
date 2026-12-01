# How much does penetration matter for a Hi-Lo counter with a 1–8 spread?

**Date:** 2026-12-01 · **Author:** quant-researcher agent · **Play money only.**

## Hypothesis
With Hi-Lo play deviations (Illustrious 18 without insurance, plus the Fab 4) and the `hiloSpread` 1–8 ramp, the player's
edge rises steeply with penetration. At 50% the counter is roughly break-even, and at 75–85% the advantage is clearly
positive. (Rule of thumb: each +1 true count is worth about +0.5%, and deeper shoes reach high counts more often.)

## Setup
- **Code version:** `public/src` at commit `99bf657` (byte-identical at `3d75f82`), run from the scratch copy
  `/tmp/bjsim/src`. The parallel agent's uncommitted edits are not included.
- **Rules:** Vegas preset `6D S17 DAS LS 3:2`, with `penetration` overridden to 0.50 / 0.65 / 0.75 / 0.85.
  Reshuffle happens when dealt fraction ≥ penetration or fewer than 15 cards remain.
- **Strategy:** `play: 'hilo'` (basic + I18 + Fab 4, true count = running count ÷ decks remaining, minimum 0.5 deck), and
  `bet: 'hiloSpread'` (TC floored: <2 → 1u, 2 → 2u, 3 → 4u, 4 → 6u, ≥5 → 8u). No wonging, no insurance.
- **Hands:** 4 seeds (1–4) × 2,500,000 = **10,000,000 hands per penetration**, pooled. The same seeds are used for each arm.
  Card sequences diverge after the first reshuffle point, so the arms are treated as independent for difference SEs.
- **Command:** `/tmp/bjsim/run.mjs` (same runner as in `2026-12-01-rule-variations.md`), e.g.
  `node run.mjs '{"preset":"Vegas","override":{"penetration":0.85},"play":"hilo","bet":"hiloSpread","hands":2500000,"seed":1}'`.
  CLI equivalents: `npm run sim -- --play hilo --bet hiloSpread --preset "Deep" --hands 2500000 --seed 1` (85%) and
  `--preset "Shallow"` (50%). The 65% arm needs the override.
- **Definitions:** edge = net ÷ total initial wager (per initial unit). EV/hand in units (1 unit = minimum bet).
  SE(edge) = SD/(avgBet·√N); SE(EV) = SD/√N. N0 = (SD/EV)², the hands needed before EV equals one SD.
  RoR = exp(−2·EV·B/SD²), the infinite-horizon risk of ruin for a bankroll of B units (diffusion approximation; no
  resizing of bets).

## Results

| Penetration | Edge % (per initial unit) | SE % | 95% CI % | EV/hand (u) ± SE | EV per 100 hands (u) | Avg bet (u) | SD/hand (u) | N0 (hands) | RoR, 1,000u bank | RoR, 500u bank | Max DD per 2.5M-hand run, median / max (u) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 50% | **+0.057** | 0.043 | [−0.028, +0.142] | 0.00068 ± 0.00052 | 0.07 | 1.191 | 1.629 | ~5.8M (not meaningful: EV within 1.3 SE of 0) | 60% | 77% | 2,285 / 2,714 |
| 65% | **+0.371** | 0.048 | [+0.277, +0.464] | 0.00498 ± 0.00064 | 0.50 | 1.343 | 2.027 | 166,000 (±26%) | 8.9% | 30% | 1,647 / 2,029 |
| 75% | **+0.652** | 0.050 | [+0.553, +0.750] | 0.00954 ± 0.00073 | 0.95 | 1.464 | 2.321 | 59,000 (±15%) | 2.9% | 17% | 1,438 / 1,766 |
| 85% | **+0.992** | 0.052 | [+0.891, +1.094] | 0.01601 ± 0.00084 | 1.60 | 1.613 | 2.650 | 27,400 (±10%) | 1.05% | 10% | 1,287 / 1,450 |

Per-seed edges (%), seeds 1–4: 50% +0.078 +0.017 +0.101 +0.032 · 65% +0.290 +0.353 +0.358 +0.482 ·
75% +0.575 +0.580 +0.686 +0.764 · 85% +0.942 +0.876 +1.059 +1.093.
For reference, flat-betting basic strategy at the same rules gives −0.35% ± 0.04% (see `2026-12-01-rule-variations.md`).

Step differences (SE of each difference ≈ 0.07%): 50→65%: +0.31 (4.4 SE) · 65→75%: +0.28 (4.0 SE) · 75→85%: +0.34 (4.7 SE).

## Conclusion
- **Penetration is the dominant variable for this counter.** Every 10-point step in penetration adds about 0.3% of
  edge, and each step is more than 4 SE, so the differences are real. Going from 75% to 85% raises EV per hand by 68% (0.0095 → 0.0160 u)
  and cuts N0 by more than half (59k → 27k hands).
- **At 50% penetration, a 1–8 Hi-Lo spread only breaks even.** +0.06% ± 0.04% is not distinguishable from zero. Risk
  of ruin is about 60% even with a 1,000-unit bank. At 65% the edge is real but small (N0 about 166k hands, roughly 1,700 hours at
  100 hands/hour).
- Deeper penetration also *raises* SD and average bet (more hands are played at high counts). Max drawdown still falls,
  because the drift grows faster than the volatility.
- These numbers are optimistic in practice because they assume perfect counting, no back-counting penalties or bet-spread
  heat, and a ramp applied to every hand.
- **Engine bug that affects this strategy (small effect):** `hiLoStrategy` lets hard-total indices override a basic-strategy
  pair split. With TC ≥ 0 it **stands on 8-8 vs 10** instead of splitting. It also stands on 6-6 vs 2 (TC ≥ 3) and vs 3 (TC ≥ 2),
  and hits 6-6 vs 4/5/6 at negative counts. In the published I18, those indices apply to non-pair hard totals. A scratch-only fix
  (skip the total-based I18 entries when basic strategy says split; not applied to the repo) gave **+0.661% ± 0.050** at
  75% penetration versus +0.652% ± 0.050 for the current code. The +0.009% difference is not significant (< 2 SE ≈ 0.14), so the
  figures above stand. The bug should still be fixed and tested.

## Next questions
- Effect of the spread (1–4, 1–12, 1–16) and of wonging out below TC −1, at 75% penetration.
- Separate the gain from play deviations and from the bet spread: `hilo`+`flat` vs `basic`+`hiloSpread`.
- Optimal (Kelly-proportional) ramp and the corresponding risk of ruin. Measure RoR directly with a session loop instead of the
  diffusion formula.
- After the pair-split fix lands, rerun the 75% and 85% arms with 4× the hands to measure the fix's effect (expected
  about 0.01%).
