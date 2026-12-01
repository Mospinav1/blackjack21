# Experiments index

Monte Carlo experiments run with the Blackjack Lab simulator (`public/src/sim.js`). Each report lists its hypothesis, setup
(commit, seeds, exact command), results with SE and 95% CI, and conclusions. Edges are player edges per unit of initial wager
(negative = house advantage). **Play money only.**

| Date | Report | One-line finding |
|---|---|---|
| 2026-12-01 | [Rule variations](2026-12-01-rule-variations.md) | Basic-strategy edges for all 7 presets match the Wizard of Odds calculator within 0.5 SE (Vegas −0.353% ± 0.038 vs published −0.354%). 6:5 costs 1.36%, H17 about 0.2%, and penetration has no effect on basic strategy. |
| 2026-12-01 | [Betting systems](2026-12-01-betting-systems.md) | Martingale and Paroli leave the edge unchanged (paired Δ −0.025 ± 0.088 and −0.022 ± 0.024), but Martingale has 12× the SD per hand and busts a 100u bankroll in 69% of 200-hand sessions (median session −49.5u). |
| 2026-12-01 | [Hi-Lo penetration](2026-12-01-hilo-penetration.md) | Hi-Lo with I18/Fab 4 and a 1–8 spread goes from break-even at 50% penetration (+0.06% ± 0.04) to +0.37% at 65%, +0.65% at 75% and +0.99% at 85%. N0 falls from about 166k to 27k hands. The report also documents a small pair-split bug in `hiLoStrategy`. |

Code version for all three: `public/src` at `99bf657` (unchanged at `3d75f82`), run from a scratch copy.
