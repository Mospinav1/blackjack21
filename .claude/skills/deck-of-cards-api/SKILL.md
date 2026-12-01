---
name: deck-of-cards-api
description: How this project uses deckofcardsapi.com (shuffling, drawing, card images) and the verified gotchas. Use when touching ApiDeck, card images, or anything that calls the API.
---

# Deck of Cards API

Full reference: `research/01-deck-of-cards-api.md`. Base URL: `https://deckofcardsapi.com/api/deck`. Free, no key, CORS `*`.

## How we use it (`public/src/deck.js` → `ApiDeck`)
1. `GET /new/shuffle/?deck_count=N` gives `deck_id` and `remaining`
2. `GET /<deck_id>/draw/?count=<remaining>` fetches the **whole shoe in one request**
3. After that, `draw()` is synchronous and local, so the engine doesn't care where cards came from.

The UI falls back to `LocalDeck` if either call fails (`shuffleInto()` in `ui.js`).

## Gotchas (verified live)
- **Piles silently do nothing with multi-deck shoes** (`success: true`, but the pile stays empty). Don't use piles.
  Hands are tracked in `Game`.
- Over-drawing returns `success: false` *plus* the remaining cards.
- An unknown deck id returns `{"success": false, "error": "Deck ID does not exist."}`. Decks expire after 2 weeks idle.
- Card `value` strings are `"2".."10"`, `"JACK"`, `"QUEEN"`, `"KING"` and `"ACE"`. In `code`, ten is `0` (`"0H"`).
- Each request takes about 0.2 s. **Never use the API in simulations or tests.**
- `?cards=AS,KD,...` builds a partial deck, which is handy for manual demos of specific situations.

## Images
`https://deckofcardsapi.com/static/img/<code>.png` (or `.svg`); card back: `/static/img/back.png`.
Use `imageUrl(card)` and `BACK_IMAGE` from `cards.js`. Images and API calls are allowed by the CSP in
`netlify.toml` (`img-src` / `connect-src`). Update the CSP if the host ever changes.

## Resilience ideas (not built yet)
Self-host the open-source API (github.com/crobertsbmw/deckofcards), or bundle card SVGs locally to drop
the runtime dependency.
