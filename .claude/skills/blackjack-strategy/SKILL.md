---
name: blackjack-strategy
description: Basic strategy, card counting (Hi-Lo and others), index plays, bet ramps and betting systems, and how to add them as plug-ins in public/src/strategy.js. Use when creating, changing or verifying any playing or betting strategy.
---

# Strategies as plug-ins

Background and full charts: `research/03-strategy-and-techniques.md`.

## Interfaces (`public/src/strategy.js`)
```js
// Play strategy: (ctx) => 'hit' | 'stand' | 'double' | 'split' | 'surrender'
// ctx = { cards, up, legal, rules, trueCount, rng }. ALWAYS return an action that is in ctx.legal.
PLAY_STRATEGIES.myId = { label: 'Shown in the UI', fn: (ctx) => ... };

// Bet strategy: a factory, so it can keep state between hands
BET_STRATEGIES.myId = { label: '...', make: () => ({ bet: ({ trueCount }) => units, result(net, bet) {} }) };
```
Registered strategies appear automatically in the simulator UI and in `scripts/sim-cli.js`.

## Basic strategy encoding
Rows are strings indexed by dealer upcard `2 3 4 5 6 7 8 9 10 A`. Codes: `H S D d P R`
(`D` = double else hit, `d` = double else stand, `R` = surrender else hit, or stand on 17+).
`chartCode()` returns the raw code and `resolve()` applies legality. H17 changes are applied as overrides in `chartCode()`.
The chart is for 4–8 decks, S17, DAS, late surrender. **Single- and double-deck charts differ.** A per-rule-set
chart (or an exact EV calculator that generates one) is planned work.

## Card counting
- `HiLoCounter`: tags 2–6 = +1, 7–9 = 0, 10–A = −1. True count = running count ÷ decks remaining (minimum 0.5).
- The counter only sees face-up cards. The hole card is counted when revealed (`onCardSeen` in `Game`).
- To add KO, Omega II, Wong Halves and others, generalise to a `TagCounter(tags, { balanced, irc })`. Unbalanced
  counts (KO) use the running count directly with an initial running count (IRC) of `4 − 4×decks`.
- Index plays live in `I18_ABOVE`, `I18_BELOW` and `FAB4`. Fab 4 is checked first, then basic-strategy
  surrender, then the Illustrious 18.

## Verifying a strategy
1. Spot-check tests in `tests/strategy.test.js` for the cells you changed.
2. Simulate at least 2M hands: basic strategy under the Vegas preset should give about −0.36% ± 2SE.
   A deviation set should *improve* on basic strategy at the same bet ramp.
3. Betting progressions (Martingale, Paroli…) must show **no change in edge** beyond noise, only in variance
   and drawdown. That is a useful teaching result to show users.
