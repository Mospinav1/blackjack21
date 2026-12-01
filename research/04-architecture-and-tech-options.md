# Architecture & Tech Options (proposal — nothing built yet)

## Suggested module layout

```
core/
  cards.ts        // Card type, value mapping from API "value" strings
  hand.ts         // totals, soft/hard, blackjack, bust, splittable
  rules.ts        // Rules config + presets (Vegas Strip, Atlantic City, 6:5 trap, single deck…)
  engine.ts       // round state machine: bet → deal → peek → player actions → dealer → settle
deck/
  DeckProvider.ts // interface { shuffle(), draw(n), remaining, totalCards }
  ApiDeck.ts      // deckofcardsapi.com
  LocalDeck.ts    // Fisher–Yates + seeded PRNG (e.g. mulberry32 / xoshiro)
strategies/
  play/           // dealerMimic, basic, hiLoIndices, rlAgent, gaAgent...
  bet/            // flat, martingale, paroli, hiLoSpread, kelly...
  count/          // hiLo, ko, omegaII, wongHalves...
sim/
  simulate.ts     // run N hands → stats (EV, SD, drawdown, RoR, N0)
ui/               // playable table, count trainer, strategy hints
```

Round state machine:

```
BETTING → DEALING → (INSURANCE?) → PEEK → PLAYER_TURN(hand i) → DEALER_TURN → SETTLE → (RESHUFFLE?) → BETTING
```

## Stack options

| Option | Pros | Cons |
|---|---|---|
| **TypeScript + Vite + React** (web) | Same language for engine, sim and UI; API is CORS-enabled; easy to deploy (Netlify/GitHub Pages) | Big sims slower than native (use Web Workers) |
| **Python** (engine + sim) + simple web/CLI UI | NumPy, Gymnasium, PyTorch for RL experiments; fast prototyping | Two languages if you want a web UI |
| Hybrid | Python for research/sims, TS for playable UI, shared JSON strategy tables | More moving parts |

Recommendation: **TypeScript** for the game + simulator if the focus is a playable game with experiments;
**Python** if the focus is ML/RL experiments. Strategy tables as JSON can be shared either way.

## Testing ideas

- Use the API's **partial deck** (`?cards=`) or a scripted `LocalDeck` to force exact scenarios.
- Seeded `LocalDeck` → deterministic, reproducible simulations.
- Sanity checks from known results: basic strategy under baseline rules should land near −0.4% to −0.6%;
  6:5 payout should cost ≈ 1.4%; dealer bust rate showing 6 ≈ 42%, showing A ≈ 17% (S17, peek).
- Verify shoe composition: Hi-Lo running count must return to 0 after the full shoe is dealt.

## Performance notes

- Do NOT use the HTTP API inside simulations (≈0.2 s/request → ~5 draws/s). Local deck does millions/s.
- Use Web Workers (TS) or multiprocessing / NumPy (Python) for large runs.
- Prefer integer/cents money math to avoid float drift.
