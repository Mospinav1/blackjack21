# Engine API v0.2: changes the UI must use

Status: implemented in `public/src/{rules,engine,strategy,sim}.js` and `scripts/sim-cli.js`. Tests are in `tests/`.
Everything from v0.1 still works. The one behaviour change the UI **must** handle is the new `'insurance'` phase,
which is on by default.

---

## 1. Rules: `insurance`

```js
import { BASE_RULES, PRESETS, describeRules } from './rules.js';
BASE_RULES.insurance            // true (every preset inherits it)
{ ...rules, insurance: false }  // turn it off
describeRules(rules)            // now includes "insurance" or "no insurance"
```
- A rules object **without** the field (for example a pre-v0.2 saved config) is treated as insurance **off**,
  because the engine checks `!!rules.insurance`.
- It is a rule toggle like `das` or `surrender`. Add a checkbox in the rules panel if you want one.

## 2. Round phases

`round.phase` is one of `'insurance' | 'player' | 'done'`.

```
startRound(bet)
  ├─ dealer upcard is an Ace AND rules.insurance → phase 'insurance'  (no peek yet, hole card hidden)
  │     game.resolveInsurance(true | false)
  │        └─ settles insurance, then peeks → 'done' (either side has blackjack) or 'player'
  └─ otherwise → peek as in v0.1 → 'done' or 'player'
act(...) while phase === 'player' → eventually 'done'
```

- During `'insurance'`, `legalActions()` returns `[]`, and `act()` throws `Illegal action`.
  `startRound()` also throws (`Round already in progress`).
- `resolveInsurance()` throws `No insurance decision pending` when the phase is not `'insurance'`.
- It returns the round, the same object as `game.round`.
- `game.context(extra)` works in every phase. It now also carries `phase`, so in `'insurance'` you get
  `{ cards, up, legal: [], rules, phase: 'insurance', ...extra }`.
- The hole card is reported to `onCardSeen` only after insurance is resolved and the dealer has peeked,
  or at the end of the round. This is the same counting behaviour as v0.1.

### UI example
```js
const r = game.startRound(bet);
if (r.phase === 'insurance') {
  // Show "Insurance?" with Yes/No (if the player has blackjack, label it "Even money?").
  // Insurance costs r.initialBet / 2.
  // Take the cost from the bankroll only after resolution, because r.net already includes the insurance result.
}
// on click:
game.resolveInsurance(userSaidYes);
if (game.round.phase === 'done') settle(game.round);     // the peek found a blackjack
else render();                                           // phase 'player', play continues
```
Player blackjack detection (for the "Even money?" label): `isBlackjack(game.hand.cards)` from `hand.js`.

## 3. `round.insurance`

It is always present, on every round:
```js
round.insurance = {
  offered: boolean,  // true if the round entered the 'insurance' phase
  taken:   boolean,
  evenMoney: boolean, // true if taken while the player had blackjack (math sign-off 2026-12-01)
  bet:     number,   // initialBet / 2 when taken, else 0
  net:     number,   // +2 × bet if dealer blackjack, −bet if not, 0 if not taken
}
round.net  // = insurance.net + sum of hand nets (insurance included)
```
Hand-level `h.net` / `h.result` **exclude** insurance. Show the insurance result as its own line.

| Case (bet 10, 3:2) | hand result | insurance.net | round.net |
|---|---|---|---|
| Insure, dealer blackjack, player 20 | dealer blackjack (−10) | +10 | 0 |
| Insure, no dealer blackjack, player wins | win (+10) | −5 | +5 |
| Decline, dealer blackjack | dealer blackjack (−10) | 0 | −10 |
| **Even money** (player blackjack, insure), dealer blackjack | push (0) | +10 | **+10** |
| **Even money**, no dealer blackjack | blackjack (+15) | −5 | **+10** |

**Changed in math sign-off (2026-12-01):** taking insurance with a player blackjack is **even money** and nets exactly
+1× the initial bet at **every** payout, 6:5 included (casinos pay even money 1:1). The hand still settles normally
(push or blackjack) and `insurance.net = initialBet − hand.net`, so at 3:2 the numbers are exactly the table above;
at 6:5 without a dealer blackjack it is hand +12, insurance −2, round +10. Always use `round.net` for the bankroll.
The "Even money" label is correct at any payout.

## 4. Strategies: insurance decisions

Each `PLAY_STRATEGIES` entry may have `insurance(ctx) => boolean`. If it is missing, the strategy never insures.
```js
import { PLAY_STRATEGIES, insuranceDecision, hiLoInsurance } from './strategy.js';
PLAY_STRATEGIES.basic.insurance   // never insures; takes EVEN MONEY only when bjPayout < 13/9 (i.e. at 6:5, not 3:2)
PLAY_STRATEGIES.mimic / neverBust // () => false
PLAY_STRATEGIES.hilo.insurance    // ctx => ctx.trueCount >= 3 || basic even-money rule   (Illustrious 18 #1)
PLAY_STRATEGIES.random.insurance  // ctx => ctx.rng() < 0.5
insuranceDecision('hilo', game.context({ trueCount }))  // safe helper: false if the id is unknown or has no insurance()
```
For the coach hint during the insurance phase, use `insuranceDecision('basic', ctx)`: "No", except "Yes" to even money
on 6:5 tables (EV 1.00 vs ≈ 0.83 for keeping the blackjack). When
the count is shown, use `insuranceDecision('hilo', { ...ctx, trueCount })`.

## 5. Counting systems: `TagCounter` + `COUNTERS`

```js
import { COUNTERS, TagCounter, HiLoCounter, KOCounter, TAGS } from './strategy.js';

COUNTERS = {
  hilo:       { label: 'Hi-Lo',                      level: 1, balanced: true,  tags, make(decks) },
  ko:         { label: 'KO (Knock-Out, unbalanced)', level: 1, balanced: false, tags, make(decks) },
  omega2:     { label: 'Omega II',                   level: 2, balanced: true,  tags, make(decks) },
  wongHalves: { label: 'Wong Halves',                level: 3, balanced: true,  tags, make(decks) },
  zen:        { label: 'Zen Count',                  level: 2, balanced: true,  tags, make(decks) },
};
const counter = COUNTERS[id].make(rules.decks);   // already reset for that shoe size
```
Counter instance API (all systems):
| member | meaning |
|---|---|
| `reset(decks?)` | new shoe. Sets `running` to the IRC (0 if balanced). With no argument it reuses the last `decks`. |
| `seen(card)` | add the card's tag |
| `running` | running count (Wong Halves can be fractional, for example `1.5`) |
| `trueCount(deck)` | balanced: `running / max(deck.remaining/52, 0.5)`. KO: returns `running` unchanged. |
| `balanced` | boolean |
| `tag(card)` | tag value of one card (for a trainer or tooltips) |
| `decksRemaining(deck)` | `deck.remaining / 52` |
| KO only: `keyCount`, `pivot` | rookie-KO key count for `decks` (1D +2, 2D +1, 6D −4, 8D −6, interpolated otherwise). Pivot is +4. |

`tags` are keyed `'2'..'9'`, `'T'` (any 10-value card) and `'A'`:

| | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | T | A | IRC |
|---|---|---|---|---|---|---|---|---|---|---|---|
| hilo | +1 | +1 | +1 | +1 | +1 | 0 | 0 | 0 | −1 | −1 | 0 |
| ko | +1 | +1 | +1 | +1 | +1 | +1 | 0 | 0 | −1 | −1 | 4 − 4×decks |
| omega2 | +1 | +1 | +2 | +2 | +2 | +1 | 0 | −1 | −2 | 0 | 0 |
| wongHalves | +½ | +1 | +1 | +1½ | +1 | +½ | 0 | −½ | −1 | −1 | 0 |
| zen | +1 | +1 | +2 | +2 | +2 | +1 | 0 | 0 | −2 | −1 | 0 |

Switching systems in the UI (same pattern as v0.1):
```js
state.counter = COUNTERS[id].make(state.rules.decks);
state.game = new Game(state.rules, state.deck, { onCardSeen: (c) => state.counter.seen(c) });
// on reshuffle:
state.counter.reset(state.rules.decks);
```
`new HiLoCounter()` still works, and `reset()` with no argument still works. It is now a `TagCounter` subclass.
For display: `running` can be fractional for Wong Halves (format it with `toFixed(1)`). For KO, label the second number
"key/pivot" rather than "true count", because `trueCount()` is just the running count.

### Tag-value check against `research/03-strategy-and-techniques.md`
All five tag rows in the research table match the published systems. I found no discrepancies. Notes:
- Omega II tags the Ace 0. Players normally keep an Ace side count, which is **not** implemented.
- The research note says the KO "key count ≈ +1 or +2". That is only right for 1–2 decks. With the standard IRC,
  rookie-KO key counts are 6D −4 and 8D −6, and the pivot is +4. `keyCount` uses those values.

### Calibration (changed in math sign-off 2026-12-01)
Counters now also expose `indexCount(deck)` and `betCount(deck)`, both on the **Hi-Lo true-count scale**, and
`hiloScale` (Σ tag·HiLoTag ÷ Σ HiLoTag²: Hi-Lo 1, Wong Halves 1.0, Omega II 1.6, Zen 1.7). The simulator feeds
`betCount` to bet ramps and `indexCount` to index plays and insurance. For balanced systems both are `trueCount ÷ hiloScale`.
For KO, `indexCount = (RC − 4) ÷ decksRemaining + 4` and `betCount` maps key count → 2 and pivot → 5, so the 1–8 ramp
bets 1 below the key count, 2 at it and 8 at the pivot (bet from the running count, as KO players do).
`trueCount()` is unchanged: use it for display. The caveats below are superseded for the simulator; the index
numbers themselves are still Hi-Lo's, so non-Hi-Lo results remain approximate.

### Original calibration caveats (pre-sign-off; kept for history)
- The index plays (`hilo` strategy: I18, Fab 4 and insurance at +3) and the `hiloSpread` bet ramp are
  **Hi-Lo calibrated**. With another counter, the simulator passes that counter's `trueCount()` into them unchanged.
  - Level-2/3 systems (Omega II, Zen, Wong Halves) produce roughly 1.5–2× larger true counts. The same ramp then
    bets more often (avg bet ≈ 2.06 versus 1.46 for Hi-Lo at 1M hands), so their results are **not** comparable as-is.
  - KO passes its running count, so "TC ≥ 3" means "RC ≥ 3", which is near the KO pivot. That is rough but sensible.
  - Suggested UI note: "Index plays and the spread are tuned for Hi-Lo; other counts are approximate."

## 6. Simulator

```js
import { simulate } from './sim.js';
const r = simulate({ rules, hands: 1e6, play: 'hilo', bet: 'hiloSpread', counter: 'omega2', seed: 1, onProgress });
```
New option: `counter` (a `COUNTERS` id, default `'hilo'`). An unknown id throws `Unknown counter: …`. Unknown `play` / `bet`
ids also throw now. The worker (`sim-worker.js`) passes `config` through unchanged, so just add `counter` to it.

The result keeps all v0.1 fields (`hands, play, bet, net, wagered, avgBet, edgePct, evPerHand, sdPerHand,
maxDrawdown, winPct, lossPct, curve, ms`) and adds:

| field | meaning |
|---|---|
| `counter` | counter id used |
| `seEdgePct` | standard error of `edgePct` (ratio/delta-method estimator, see the comment in `sim.js`; equals `sdPerHand / √hands · 100` at flat betting) |
| `ci95` | `[edgePct − 1.96·SE, edgePct + 1.96·SE]` (in %) |
| `n0` | `(sdPerHand / evPerHand)²`, or `Infinity` when EV ≤ 0 (show "n/a (negative edge)", spec C2; test with `Number.isFinite`). Structured clone keeps `Infinity`; `JSON.stringify` turns it into `null`. |
| `insuranceOffered` | rounds that entered the insurance phase |
| `insuranceTaken` | rounds where the strategy insured |
| `insuranceNet` | units won or lost on insurance (already included in `net`) |

`wagered` and `avgBet` count **initial bets only** (no insurance, doubles or splits), so `edgePct` stays "per initial unit".
Insurance results are included in `net`, `edgePct` and `sdPerHand`.

Display example:
```js
`${r.edgePct.toFixed(3)}% ± ${r.seEdgePct.toFixed(3)} (95% CI ${r.ci95[0].toFixed(2)} … ${r.ci95[1].toFixed(2)})`
```

CLI: `npm run sim -- --play hilo --bet hiloSpread --counter zen`. It prints SE, the 95% CI and insurance taken.

## 7. Measured effects (Vegas preset, seed 7, 4M hands, common random numbers)

| play / bet | insurance off | insurance on | Δ |
|---|---|---|---|
| hilo / flat | −0.325% (SE 0.057) | −0.313% | +0.012% |
| hilo / hiloSpread | +0.490% (SE 0.079) | +0.551% | +0.061% |
| basic / flat | identical (basic never insures) | | 0 |

Insurance taken at Hi-Lo TC ≥ +3 returned +3.9% per insurance unit, from 24,445 bets. Always insuring measured
−7.78% ± 0.25% (SE) per insurance unit over 306,776 bets (4M hands). The published 6-deck figure is 3·(96/311) − 1 = −7.4%,
so the measurement is within 1.5 SE. A 300k-hand version of this check is a unit test.
