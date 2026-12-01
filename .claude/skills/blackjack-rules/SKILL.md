---
name: blackjack-rules
description: Blackjack rules, casino procedure and how they map onto this codebase's engine (rules.js, engine.js). Use when adding or changing a rule, payout or dealer behaviour, or when testing game-flow edge cases.
---

# Blackjack rules → engine

Full background: `research/02-blackjack-rules.md`.

## Round flow (`public/src/engine.js`, class `Game`)
`round.phase`: `'insurance' | 'player' | 'done'`.
`startRound(bet)` deals player, dealer up, player, dealer hole (the hole card is *not* "seen" by the counter yet)
→ Ace up and `rules.insurance` → phase `'insurance'`: `resolveInsurance(take)` settles it **before** the peek
  (`legalActions()` is `[]`, `act()` throws)
→ `_peek()`: if either side has blackjack the round ends at once (US peek)
→ `act(action)` for each hand in order (`legalActions()` tells you what's allowed)
→ `_finish()` reveals the hole card, the dealer draws (`total < 17`, or soft 17 when `h17`), then each hand is settled.

`round.net` is the profit for the round in bet units (doubles, splits **and insurance** included). Hand results
(`h.net`, `h.result`) exclude insurance: `win | lose | push | bust | blackjack | dealer bust | dealer blackjack | surrender`.

## Insurance and even money
- Stake = `initialBet / 2` (always the initial bet, even if the player later splits/doubles). Pays 2:1 on a dealer
  blackjack, else the stake is lost and play continues. `round.insurance = { offered, taken, evenMoney, bet, net }`.
- Even money = insurance taken with a player blackjack: round nets exactly **+1× bet at any payout** (6:5 included;
  `insurance.net = initialBet − hand.net`). At 3:2 this equals insuring; at 6:5 it is better than both insuring
  (+0.7/+1) and declining (EV ≈ 0.83), so basic strategy takes it there.
- Insurance off the top, 6 decks: EV = 3·96/311 − 1 = −7.4% of the stake (2·P(ten) − (1 − P(ten))).
- Edge convention: insurance net is in `net`; the edge denominator is initial bets only.

## Rule fields (`public/src/rules.js`)
| Field | Meaning |
|---|---|
| `decks` | shoe size |
| `h17` | dealer hits soft 17 |
| `bjPayout` | 1.5 = 3:2, 1.2 = 6:5 |
| `das` | double after split |
| `surrender` | late surrender (first two cards, before splitting) |
| `maxHands` | maximum hands after splits |
| `penetration` | fraction dealt before reshuffle (`needsShuffle()` also forces one when fewer than 15 cards remain) |

## Current simplifications (candidates for future work)
- No partial insurance. No early surrender. No European no-hole-card (ENHC) mode.
- If the shoe runs dry mid-round, `deck.draw()` reshuffles the shoe silently and the counter is **not** reset (rare at
  sane penetration; `needsShuffle()` keeps ≥ 15 cards). Counts in that round are slightly off.
- Split aces get one card each and cannot be resplit. Other pairs resplit up to `maxHands`.
- Any two 10-value cards can be split (for example K+Q).

## Adding a rule: checklist
1. Add the field to `BASE_RULES` with a default that keeps current behaviour. Add presets if useful.
2. Implement it in `Game` (legality in `legalActions()`, effect in `act()` / `_finish()`).
3. Show it in `describeRules()`.
4. Tests in `tests/engine.test.js` using `StackedDeck` with exact card orders, covering both rule values.
5. If it changes EV: check with simulation against a published figure (`run-simulation` skill), and
   check whether basic strategy changes for it (`blackjack-strategy` skill).

## Edge cases that must always hold
- A+10 after a split is 21, not blackjack (paid 1:1).
- Player blackjack vs dealer blackjack is a push.
- If every hand busts or surrenders, the dealer does not draw.
- A hand reaching 21 stands automatically.
- Doubling takes exactly one card and doubles that hand's bet only.
