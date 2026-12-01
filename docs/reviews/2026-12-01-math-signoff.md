# Math sign-off: v0.2 engine (insurance, counters, simulator stats)

Reviewer: `blackjack-math-expert` · Date: 2026-12-01 · Base commit: 4f3f246 + uncommitted v0.2 engine diff
Scope: `public/src/{engine,rules,strategy,sim}.js`, `scripts/sim-cli.js`, `tests/`. UI files not reviewed or touched.

## Verdict: **APPROVED WITH CHANGES** (changes made in this review; `npm test` green, 43/43)

The insurance settlement, peek order, tag tables, KO IRC/key counts and N0 were correct as delivered. I fixed one
rules bug (even money at 6:5), one pre-existing strategy bug (I18 totals overriding pair splits), one chart omission
(H17 8-8 v A), replaced the SE formula with the exact ratio estimator, and set calibrated per-system counts/ramps (B8).

## Findings

| # | Severity | Finding | Action |
|---|---|---|---|
| F1 | Bug (rules) | Even money was modelled as insurance, so at 6:5 a taken even money paid +0.7× (no dealer BJ) instead of +1×. Spec A5 requires +1× whatever the hole card; casinos that offer even money at 6:5 pay 1:1 ([LVA](https://www.lasvegasadvisor.com/question/even-money-6-5-blackjack/)). | Fixed in `resolveInsurance`: new `insurance.evenMoney` flag; round nets exactly `initialBet`; `insurance.net = initialBet − hand.net` (identical numbers to before at 3:2, so the UI table in the API doc still holds). |
| F2 | Strategy | At 6:5, declining even money is a mistake: EV(keep BJ) = 1.2 × (1 − 0.307) ≈ 0.83 < 1.00. Measured gain +0.166 per even-money round. | `basic` and `hilo` now take even money iff `bjPayout·9/13 < 1` (6:5 yes, 3:2 no). This **overrides spec A8's "basic always declines even money" for 6:5 only**; product-owner please amend A8. |
| F3 | Bug (pre-existing, from simulation-analyst) | `hiLoStrategy` let hard-total I18 entries override a basic split: 8-8 v 10 stood at TC ≥ 0; 6-6 v 2 stood at TC ≥ 3, v 3 at TC ≥ 2; 6-6 v 4/5/6 hit at negative TC. Index tables list pair splits separately from totals (Schlesinger, *Blackjack Attack*, I18). | Fixed: when basic says split, total-based I18 entries are skipped (10-10 pair entries kept). Tests: 8-8 v 10 at +2 → split, 6-6 v 2 at +4 → split, and more. |
| F4 | Chart | H17 chart lacked "surrender 8-8 v A (else split)" (4–8D H17 LS basic strategy, Wizard of Odds). | Added to `chartCode()`; tests for H17/S17 and no-surrender fallback. |
| F5 | Stats | `seEdgePct = sd/(avgBet·√n)` is exact only at flat betting. With spread bets the edge is a ratio Σx/Σb. | Replaced by the delta-method ratio SE (C1 below). Differs < 5% from the old value at a 1–8 spread (tested). |
| F6 | Calibration | Level-2 systems were fed raw TCs into Hi-Lo indices/ramp (Omega II/Zen bet ≈ 1.6–1.7× too often); KO fed RC into "TC ≥ 3" logic. | Added `hiloScale`, `indexCount()`, `betCount()` (B8 below). `trueCount()` unchanged for display. |
| F7 | Doc only | `deck.draw()` emergency mid-round reshuffle does not reset the counter. Requires the shoe to run dry mid-round, which `needsShuffle()` (≥ 15 cards left) makes very rare. | Documented in the rules skill. Not fixed. |
| F8 | Spec mismatch | Spec B1 key `halves`; code uses `wongHalves`. Spec C2 says `n0 = null` for EV ≤ 0; code returns `Infinity`. | Left as is (UI already codes against the API doc). Product-owner to amend B1/C2, or UI uses `Number.isFinite(n0)`. |
| F9 | CLI | C7 requires N0 in CLI output; it was missing. | Added `N0` column to `scripts/sim-cli.js`. |

Verified correct, no change: insurance offered only with an Ace up and `rules.insurance`; decided before the peek;
stake = initialBet/2 regardless of later splits/doubles; pays 2:1; insurance net included in `round.net` but not in
hand results; hole card reaches `onCardSeen` only after insurance and peek; 3:2 even money nets +1× both ways.
Tag tables for Hi-Lo, KO, Omega II (A = 0, no ace side count), Zen, Wong Halves match the published systems.
KO IRC `4 − 4d` (1D 0, 2D −4, 6D −20, 8D −28), key counts 1D +2, 2D +1, 6D −4, 8D −6, pivot +4 match rookie KO
(Vancura & Fuchs, *Knock-Out Blackjack*). Interpolated keys for 3–5/7 decks are our own approximation.
N0 = (SD/EV)² in hands is the standard definition (Schlesinger, *Blackjack Attack*).

## Decisions

**A7 (insurance in the edge denominator): CONFIRMED.** Edge = Σ round net (main hands + insurance/even money) ÷ Σ
initial bets. This is the usual "per initial wager" convention: house-edge tables quote edge per initial bet even
though doubles and splits add money, and counting win rates are per round at the initial bet. Insurance is a decision
that comes with the hand, like a double, so its result belongs in the numerator and its stake does not belong in
the denominator. The simulator also reports `insuranceTaken` and `insuranceNet` so the side bet can be judged on
its own (per insurance unit = `insuranceNet / Σ stakes`).

**C1 (SE formula): DECIDED, implemented in `sim.js` with a code comment.** With x_i = round net including doubles,
splits, surrender and insurance, and b_i = the initial bet: R = Σx/Σb, and
`SE(R) = sqrt( (E[x²] − 2R·E[xb] + R²·E[b²]) / n ) / mean(b)`. At flat betting this reduces to sdPerHand/√n.
`ci95 = R ± 1.96·SE`. Rounds are treated as independent: a per-shoe batch-means check (68,956 shoes, Hi-Lo 1–8 spread)
gave a batch SE / iid SE ratio of **1.001**, so within-shoe correlation is negligible.

**B8 (default ramps for non-Hi-Lo counts): DECIDED.** One 1–8 ramp (`hiloSpread`: 1 unit below TC 2, then 2/4/6/8 at
TC 2/3/4/5+), driven by each system's **Hi-Lo-equivalent** count:
- Balanced systems: `betCount = trueCount ÷ hiloScale`, with hiloScale = Σ tag·HiLoTag ÷ Σ HiLoTag² (the least-squares
  slope of the system's count on Hi-Lo's): Hi-Lo 1, Wong Halves 1.0, Omega II 1.6, Zen 1.7.
- KO bets from the **running count**: `betCount = 2 + 3·(RC − key)/(pivot − key)`, so 1 unit below the key count,
  2 units at the key count, 8 units at the pivot (+4). Its `indexCount` = (RC − 4)/decksRemaining + 4 (equals RC at the pivot).
- Index plays and insurance use `indexCount` (same Hi-Lo scale). Spec B8 says "other systems play basic strategy plus
  their ramp": that is `play: 'basic'` with any counter. `play: 'hilo'` with another counter is allowed but must be
  labelled "Hi-Lo indices, approximate for this count".
- Caveat: the systems end up with different average bets (KO 1.8 vs 1.5), so their edges are **not** a fair ranking.
  A fair comparison needs equal risk (SCORE-style). That is future work.

## Simulation evidence

Vegas preset (6D S17 DAS LS 3:2, 75% pen.) unless stated. SE uses the C1 formula. Script:
`/tmp/claude-0/-home-user-blackjack21/84d512d8-fd60-5c27-a163-1c5140acb1cc/scratchpad/verify.mjs` (scratch).

| Check | Hands | Result | SE | 95% CI | Reference | Verdict |
|---|---|---|---|---|---|---|
| Basic, flat, seed 2026 | 4M | −0.338% | 0.057 | [−0.45, −0.23] | ≈ −0.36% (WoO house-edge calculator; repo skill) | z = +0.4 |
| Basic, flat, seed 2027 | 4M | −0.402% | 0.057 | [−0.51, −0.29] | ≈ −0.36% | z = −0.7 |
| Basic, flat, seed 7 | 4M | −0.329% | 0.057 | [−0.44, −0.22] | ≈ −0.36% | z = +0.5 |
| Basic, flat, pooled (3 seeds) | 12M | −0.356% | 0.033 | [−0.42, −0.29] | ≈ −0.36% | pass |
| Always insure, per insurance unit | 6M (462,206 ins.) | −7.05% | 0.20 | [−7.45, −6.65] | 3·96/311 − 1 = −7.40% (WoO insurance) | z = +1.7 |
| Same, pooled with developer's −7.78 ± 0.25 | 10M (768,982 ins.) | −7.34% | 0.16 | [−7.65, −7.03] | −7.40% | pass |
| P(dealer BJ \| Ace up), measured | 462,206 | 0.3098 | 0.0007 | — | 96/311 = 0.3087 | pass |
| Hi-Lo insure at TC ≥ +3, per insurance unit (flat) | 4M (24,443 ins.) | +4.3% | 0.9 | [+2.5, +6.1] | > 0 above the +3 index (I18 #1) | pass |
| Hi-Lo/spread, insurance off → on (exactly paired: insurance does not change the cards) | 4M | +0.487% → +0.552% (Δ +0.065%) | 0.080 each | on: [0.40, 0.71] | A9: on ≥ off | pass |
| 6:5 basic, declines even money | 4M | −1.697% | 0.056 | [−1.81, −1.59] | 3:2 − 1.39% ≈ −1.75% (WoO 6:5 cost) | pass |
| 6:5 basic, takes even money (after F1/F2) | 4M (14,248 EM rounds) | −1.638% | 0.056 | [−1.75, −1.53] | gain < 0.1% (LVA) | Δ +0.059%, paired SE 0.0016 |
| Even-money gain per round, 6:5 | 14,248 | +0.166 | — | — | 1 − 1.2·(1 − 0.307) = +0.168 | pass |
| Batch-means SE vs iid SE (Hi-Lo spread, own loop) | 3M | ratio 1.001 | — | — | 1 | pass |
| Hi-Lo/flat, old (split bug) vs new, insurance off, seed 7 | 4M | −0.325% → −0.311% | 0.057 | new: [−0.42, −0.20] | improvement expected | within noise (play changes desync the cards); fix justified analytically |
| Hi-Lo/spread, old vs new, insurance off | 4M | +0.490% → +0.487% | 0.080 | new: [0.33, 0.64] | — | within noise |

Per-counter defaults (B8), Hi-Lo ramp 1–8, seed 7, 3M hands each, insurance on:

| Counter | play hilo: edge ± SE | avg bet | N0 | play basic: edge ± SE | avg bet |
|---|---|---|---|---|---|
| Hi-Lo | +0.586 ± 0.092 | 1.47 | 73k | +0.509 ± 0.090 | 1.46 |
| KO (key/pivot ramp) | +0.724 ± 0.095 | 1.82 | 51k | +0.697 ± 0.093 | 1.81 |
| Omega II | +0.701 ± 0.094 | 1.56 | 54k | +0.565 ± 0.091 | 1.56 |
| Wong Halves | +0.637 ± 0.093 | 1.51 | 63k | +0.557 ± 0.091 | 1.50 |
| Zen | +0.632 ± 0.093 | 1.51 | 64k | +0.534 ± 0.091 | 1.51 |

After calibration, average bets are within 7% of Hi-Lo's for the balanced systems (before: Omega II/Zen ≈ 2.06 vs 1.46).
Differences between systems are within about 1.5 SE. Do not present them as a ranking.

## Tests added or changed
- `tests/engine.test.js`: `evenMoney` in insurance objects; 6:5 even money = +1× (both hole cards), decline = +1.2×,
  3:2 decomposition unchanged.
- `tests/strategy.test.js`: split-override fix (8-8 v 10 at +2/0, 6-6 v 2 at +4, v 3 at +3, v 4–6 at −5; totals
  still used when split is illegal; 10-10 indices kept); H17 8-8 v A; even-money decisions at 3:2/6:5; hiloScale
  values and KO betCount/indexCount; delta-method SE close to the naive SE under a spread.

## Follow-ups for other agents (not done here)
- `frontend-developer` (`ui.js`): `isEvenMoneyRound` only labels "Even money" at 3:2. It is now correct at any payout,
  so drop the `bjPayout === 1.5` condition. The insurance summary should use `insurance.evenMoney` ("Even money: +1×")
  rather than "insurance lost $2" at 6:5. The coach hint "basic strategy never takes it" is wrong for even money at 6:5;
  use `insuranceDecision('basic', ctx)`. The A11 bankroll check does not apply to even money (no extra money at risk).
  `n0` stays `Infinity` for EV ≤ 0: use `Number.isFinite`.
- `product-owner`: amend A8 (even money at 6:5), B1 (`wongHalves` key) and C2 (`Infinity` vs `null`).
- Future: per-rule-set charts (1–2 decks), SCORE-normalised system comparison, an Omega II ace side count.
