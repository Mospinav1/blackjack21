# Deck of Cards API — Reference & Findings

- Docs: https://deckofcardsapi.com/
- Source (self-hostable, Django/Python): https://github.com/crobertsbmw/deckofcards
- Cost / auth: **free, no API key**
- CORS: `access-control-allow-origin: *` (verified) → callable straight from browser JS.
- Latency observed: ~0.2 s per request (verified 2026-12-01).

## Endpoints

Base: `https://deckofcardsapi.com/api/deck`

| Action | URL | Notes |
|---|---|---|
| New shuffled shoe | `/new/shuffle/?deck_count=6` | Blackjack typically uses 6 decks. Default 1. |
| New unshuffled deck | `/new/` | Order: A♠…K♠, then ♦, ♣, ♥. `jokers_enabled=true` adds 2 jokers. |
| Draw | `/<deck_id>/draw/?count=2` | Use `new` as deck_id to create + draw in one call. |
| Reshuffle | `/<deck_id>/shuffle/` | Returns all cards to deck. `?remaining=true` shuffles only the undrawn stack. |
| Partial deck | `/new/shuffle/?cards=AS,2S,KS,...` | Great for **forcing specific scenarios** (testing splits, blackjacks, etc.). |
| Add to pile | `/<deck_id>/pile/<name>/add/?cards=AS,2S` | Piles = hands / discard. ⚠ single deck only. |
| Shuffle pile | `/<deck_id>/pile/<name>/shuffle/` | ⚠ single deck only. |
| List pile | `/<deck_id>/pile/<name>/list/` | ⚠ single deck only. |
| Draw from pile | `/<deck_id>/pile/<name>/draw/?count=2` (also `?cards=`, `/bottom/`, `/random/`) | ⚠ single deck only. |
| Return cards | `/<deck_id>/return/` or `/<deck_id>/pile/<name>/return/` (opt. `?cards=`) | Puts drawn/pile cards back in the deck. |
| Card back image | `https://deckofcardsapi.com/static/img/back.png` | |

## Card object

```json
{
  "code": "6H",
  "image": "https://deckofcardsapi.com/static/img/6H.png",
  "images": { "svg": ".../6H.svg", "png": ".../6H.png" },
  "value": "6",
  "suit": "HEARTS"
}
```

- `code`: value char + suit char. Values `A 2-9 0 J Q K` (**`0` = ten**), suits `S D C H`.
- `value` strings (verified): `"2"`…`"10"`, `"JACK"`, `"QUEEN"`, `"KING"`, `"ACE"`.
- `suit`: `SPADES | DIAMONDS | CLUBS | HEARTS`.
- Images come in PNG and SVG — no need to make card art.

Blackjack value mapping:

```
"2".."10" -> int ; "JACK"/"QUEEN"/"KING" -> 10 ; "ACE" -> 1 or 11 (soft)
```

## Behaviours verified by hand (important gotchas)

1. **Piles silently fail with multi-deck shoes.** Adding a card to a pile on a 6-deck shoe returned
   `success: true` but `piles.p1.remaining: 0`. → Track player/dealer hands **in your own state**, not in API piles,
   if you use >1 deck.
2. **Over-drawing**: requesting more cards than remain → `success: false`,
   `error: "Not enough cards remaining to draw N additional"`, and **it still returns the cards that were left**.
   Handle the cut card / reshuffle yourself before the shoe runs out.
3. **Bad deck id** → `{"success": false, "error": "Deck ID does not exist."}`.
4. **Decks expire after 2 weeks of inactivity** — don't persist a deck_id long-term.
5. `remaining` is a number for most endpoints but a **string** in the pile `list` response (per docs) — coerce it.
6. Partial decks accept any card codes; useful for unit tests of edge cases (e.g. `cards=AS,0H` → instant blackjack).

## Practical design implications

- One HTTP round-trip per draw is fine for an interactive UI, but **far too slow for simulations**
  (millions of hands). Plan a `DeckProvider` interface with two implementations:
  - `ApiDeck` — uses deckofcardsapi.com (for the playable UI, card images)
  - `LocalDeck` — in-memory Fisher–Yates shuffle with optional seed (for sims, tests, offline play)
- Card counting needs to see every card dealt — easy either way since we draw explicitly.
- Penetration (where the cut card sits) is not an API feature: implement as
  `if remaining < totalCards * (1 - penetration) → reshuffle` before each round.
- Card images can still be used with `LocalDeck`: build the URL from the code
  (`https://deckofcardsapi.com/static/img/${code}.png`).
- The API is open source, so it can be self-hosted (Docker/Django) if rate limits or uptime become a problem.
