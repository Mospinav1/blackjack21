---
name: blackjack-strategy
description: Basic strategy, card counting (Hi-Lo and others), index plays, bet ramps and betting systems, and how to add them as plug-ins in public/src/strategy.js. Use when creating, changing or verifying any playing or betting strategy.
---

# Strategies as plug-ins

Background and full charts: `research/03-strategy-and-techniques.md`.

## Interfaces (`public/src/strategy.js`)
```js
// Play strategy: (ctx) => 'hit' | 'stand' | 'double' | 'split' | 'surrender'
// ctx = { cards, up, legal, rules, phase, trueCount, rng }. ALWAYS return an action that is in ctx.legal.
// insurance(ctx) => boolean is called in phase 'insurance' (legal = []); missing = never insure.
PLAY_STRATEGIES.myId = { label: 'Shown in the UI', fn: (ctx) => ..., insurance: (ctx) => false };

// Bet strategy: a factory, so it can keep state between hands
BET_STRATEGIES.myId = { label: '...', make: () => ({ bet: ({ trueCount }) => units, result(net, bet) {} }) };
```
Registered strategies appear automatically in the simulator UI and in `scripts/sim-cli.js`.

## Basic strategy encoding
Rows are strings indexed by dealer upcard `2 3 4 5 6 7 8 9 10 A`. Codes: `H S D d P R`
(`D` = double else hit, `d` = double else stand, `R` = surrender else hit, or stand on 17+).
`chartCode()` returns the raw code and `resolve()` applies legality. H17 changes are applied as overrides in `chartCode()`
(A,7 v 2 and A,8 v 6 double; 11 v A double; surrender 15/17 v A and 8-8 v A).
The chart is for 4–8 decks, S17, DAS, late surrender. **Single- and double-deck charts differ.** A per-rule-set
chart (or an exact EV calculator that generates one) is planned work.

## Insurance decisions
- `basic`: never insure; take even money only if `bjPayout · 9/13 < 1` (6:5 yes, 3:2 no) — `evenMoneyBetter()`.
- `hilo`: insure at TC ≥ +3 (I18 #1), plus the even-money rule. `insuranceDecision(id, ctx)` is the safe helper.

## Card counting
- `COUNTERS` registry: `hilo, ko, omega2, wongHalves, zen` → `{ label, level, balanced, tags, make(decks) }`.
  All are `TagCounter(tags, { balanced, irc, decks })`; tags keyed `'2'..'9','T','A'`. `HiLoCounter` is a subclass.
- Balanced: `trueCount` = running ÷ decks remaining (min 0.5). KO: IRC `4 − 4×decks`, `trueCount()` returns the
  running count, `keyCount` (1D +2, 2D +1, 6D −4, 8D −6) and `pivot` +4.
- The counter only sees face-up cards. The hole card is counted when revealed (after insurance and the peek).
- **Calibration**: the simulator feeds `indexCount()` to index plays/insurance and `betCount()` to bet ramps, both
  on the Hi-Lo TC scale (`trueCount ÷ hiloScale`; Omega II 1.6, Zen 1.7, Halves 1.0). KO: `indexCount = (RC−4)/dr + 4`,
  `betCount` maps key → 2, pivot → 5 (1-unit below key, 8 units at pivot). Index *values* are Hi-Lo's, so other
  systems' results are approximate, and comparing systems needs equal average bet / risk (not done yet).
- Index plays live in `I18_ABOVE`, `I18_BELOW` and `FAB4`. Fab 4 is checked first, then basic-strategy
  surrender, then the Illustrious 18. Hard-total indices never override a basic-strategy **split**
  (8-8 v 10 is not "16 v 10"); only the 10-10 pair entries apply to pairs.

## Verifying a strategy
1. Spot-check tests in `tests/strategy.test.js` for the cells you changed.
2. Simulate at least 2M hands: basic strategy under the Vegas preset should give about −0.36% ± 2SE.
   A deviation set should *improve* on basic strategy at the same bet ramp.
3. Betting progressions (Martingale, Paroli…) must show **no change in edge** beyond noise, only in variance
   and drawdown. That is a useful teaching result to show users.
