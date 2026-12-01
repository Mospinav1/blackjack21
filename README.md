# blackjack21

A blackjack game for experimenting with different playing, betting and card-counting techniques,
using the free [Deck of Cards API](https://deckofcardsapi.com/) (no key required).

**Status: research phase — nothing built yet.**

## Research

| Doc | Contents |
|---|---|
| [01 — Deck of Cards API](research/01-deck-of-cards-api.md) | Endpoints, card format, verified gotchas (piles don't work with multi-deck shoes, etc.) |
| [02 — Blackjack rules](research/02-blackjack-rules.md) | Core rules, rule variations & their house-edge impact, config model |
| [03 — Strategies & techniques](research/03-strategy-and-techniques.md) | Basic strategy charts, betting systems, counting systems, Illustrious 18, RL/GA/Monte Carlo ideas |
| [04 — Architecture & tech options](research/04-architecture-and-tech-options.md) | Proposed modules, stack trade-offs, testing & performance notes |
| [05 — Sources](research/05-sources.md) | Books, sites, references |

## Key takeaways

1. The API is great for a **playable UI** (free card images, CORS-enabled) but too slow (~0.2 s/request)
   for **simulations** → use a pluggable deck: `ApiDeck` + seeded `LocalDeck`.
2. API piles **don't work with multi-deck shoes** → keep hand state locally.
3. Make rules, play strategy, bet strategy and counting system all **plug-ins** so experiments are just configs.
4. Experiments to run: naive vs basic strategy, rule variations (6:5 vs 3:2…), betting progressions
   (no edge change), counting systems + index plays + penetration sweeps, RL / genetic agents rediscovering basic strategy.
