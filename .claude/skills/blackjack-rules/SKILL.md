---
name: blackjack-rules
description: Blackjack rules, casino procedure and how they map onto this codebase's engine (rules.js, engine.js). Use when adding or changing a rule, payout or dealer behaviour, or when testing game-flow edge cases.
---

# Blackjack rules → engine

Full background: `research/02-blackjack-rules.md`.

## Round flow (`public/src/engine.js`, class `Game`)
`startRound(bet)` deals player, dealer up, player, dealer hole (the hole card is *not* "seen" by the counter yet)
→ if either side has blackjack the round ends at once (US peek)
→ `act(action)` for each hand in order (`legalActions()` tells you what's allowed)
→ `_finish()` reveals the hole card, the dealer draws (`total < 17`, or soft 17 when `h17`), then each hand is settled.

`round.net` is the profit for the round in bet units (doubles and splits included). Results are
`win | lose | push | bust | blackjack | dealer bust | dealer blackjack | surrender`.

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
- No insurance or even money. No early surrender. No European no-hole-card (ENHC) mode.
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
