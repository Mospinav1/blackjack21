# Player Techniques to Experiment With

Ordered roughly from "no edge" to "real edge". Each one is a candidate *strategy plug-in* for the game/simulator.

---

## 1. Naive / heuristic baselines (for comparison)

| Strategy | Description | Expected result |
|---|---|---|
| Mimic the dealer | Hit until 17, never double/split | ≈ 5.5% house edge (player busts first) |
| Never bust | Stand on 12+ | ≈ 4–6% house edge |
| Random | Random legal action | Very bad — good sanity check |

## 2. Basic strategy (mathematically optimal play without counting)

Computed by exhaustive EV analysis. Brings house edge down to ~0.5%. Table below is for
**4–8 decks, dealer stands on soft 17, double after split allowed, late surrender**.

Legend: H = hit, S = stand, D = double (else hit), Ds = double (else stand), P = split, R = surrender (else hit).

### Hard totals

| Player \ Dealer | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | A |
|---|---|---|---|---|---|---|---|---|---|---|
| 5–8 | H | H | H | H | H | H | H | H | H | H |
| 9 | H | D | D | D | D | H | H | H | H | H |
| 10 | D | D | D | D | D | D | D | D | H | H |
| 11 | D | D | D | D | D | D | D | D | D | H* |
| 12 | H | H | S | S | S | H | H | H | H | H |
| 13 | S | S | S | S | S | H | H | H | H | H |
| 14 | S | S | S | S | S | H | H | H | H | H |
| 15 | S | S | S | S | S | H | H | H | R | H |
| 16 | S | S | S | S | S | H | H | R | R | R |
| 17+ | S | S | S | S | S | S | S | S | S | S |

\* 11 vs A: Double if dealer hits soft 17.

### Soft totals

| Player \ Dealer | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | A |
|---|---|---|---|---|---|---|---|---|---|---|
| A,2 | H | H | H | D | D | H | H | H | H | H |
| A,3 | H | H | H | D | D | H | H | H | H | H |
| A,4 | H | H | D | D | D | H | H | H | H | H |
| A,5 | H | H | D | D | D | H | H | H | H | H |
| A,6 | H | D | D | D | D | H | H | H | H | H |
| A,7 | S | Ds | Ds | Ds | Ds | S | S | H | H | H |
| A,8 | S | S | S | S | S | S | S | S | S | S |
| A,9 | S | S | S | S | S | S | S | S | S | S |

### Pairs

| Pair \ Dealer | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | A |
|---|---|---|---|---|---|---|---|---|---|---|
| A,A | P | P | P | P | P | P | P | P | P | P |
| 10,10 | S | S | S | S | S | S | S | S | S | S |
| 9,9 | P | P | P | P | P | S | P | P | S | S |
| 8,8 | P | P | P | P | P | P | P | P | P | P |
| 7,7 | P | P | P | P | P | P | H | H | H | H |
| 6,6 | P | P | P | P | P | H | H | H | H | H |
| 5,5 | D | D | D | D | D | D | D | D | H | H |
| 4,4 | H | H | H | P | P | H | H | H | H | H |
| 3,3 | P | P | P | P | P | P | H | H | H | H |
| 2,2 | P | P | P | P | P | P | H | H | H | H |

Implementation idea: encode these as lookup tables (JSON) keyed by `(handType, total, dealerUpcard)` so
different rule sets can load different tables. Better yet, **generate** them with an EV calculator (see §6).

---

## 3. Betting systems (progressions) — change variance, NOT edge

Good experiment: simulate them and show the long-run expectation is still negative.

| System | Rule | Character |
|---|---|---|
| Flat betting | Same bet every hand | Baseline |
| Martingale | Double after a loss, reset after win | Many small wins, rare catastrophic loss / table-limit hit |
| Reverse Martingale / Paroli | Double after a win (cap at ~3 wins) | Small losses, occasional streak profits |
| D'Alembert | +1 unit after loss, −1 after win | Gentler Martingale |
| Fibonacci | Move forward in 1,1,2,3,5,8… after loss, back two after win | Martingale-like, slower growth |
| Labouchère | Cancellation list; bet first+last | Complex, still negative EV |
| 1-3-2-6 | Fixed 4-step sequence on wins | Paroli variant |

Metrics to compare: mean return, std. dev., max drawdown, risk of ruin, % of sessions ending in profit.

---

## 4. Card counting — the real edge

Idea: high cards (10s, Aces) left in the shoe favour the player (more blackjacks paid 3:2, dealer busts more).
Track a running count, convert to a **true count** (TC = running count ÷ decks remaining) and bet more when TC is high.

### Counting systems

| Card | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10/J/Q/K | A | Type | Level |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Hi-Lo** | +1 | +1 | +1 | +1 | +1 | 0 | 0 | 0 | −1 | −1 | Balanced | 1 |
| **KO** (Knock-Out) | +1 | +1 | +1 | +1 | +1 | +1 | 0 | 0 | −1 | −1 | Unbalanced (no TC conversion) | 1 |
| Red 7 | +1 | +1 | +1 | +1 | +1 | +1 red / 0 black | 0 | 0 | −1 | −1 | Unbalanced | 1 |
| Hi-Opt I | 0 | +1 | +1 | +1 | +1 | 0 | 0 | 0 | −1 | 0 | Balanced (ace side count) | 1 |
| Hi-Opt II | +1 | +1 | +2 | +2 | +1 | +1 | 0 | 0 | −2 | 0 | Balanced | 2 |
| Omega II | +1 | +1 | +2 | +2 | +2 | +1 | 0 | −1 | −2 | 0 | Balanced | 2 |
| Zen | +1 | +1 | +2 | +2 | +2 | +1 | 0 | 0 | −2 | −1 | Balanced | 2 |
| Wong Halves | +0.5 | +1 | +1 | +1.5 | +1 | +0.5 | 0 | −0.5 | −1 | −1 | Balanced | 3 |

- KO starting running count (IRC) = 4 − 4 × decks; "key count" ≈ +1 or +2 for raising bets.
- Rule of thumb (Hi-Lo): each +1 true count shifts ≈ **+0.5%** toward the player. With a 0.5% base edge,
  the player has the advantage from roughly TC ≥ +1 to +2.
- Fun experiment: compare systems by **betting correlation (BC)**, **playing efficiency (PE)**, and
  **insurance correlation (IC)** — measured empirically in the simulator.

### Index plays (strategy deviations by count)

**Illustrious 18** (Hi-Lo, multi-deck S17; deviate when TC ≥ index unless noted):

| # | Hand | Play | Index |
|---|---|---|---|
| 1 | Insurance | Take | +3 |
| 2 | 16 v 10 | Stand | 0 (i.e. any positive RC) |
| 3 | 15 v 10 | Stand | +4 |
| 4 | 10,10 v 5 | Split | +5 |
| 5 | 10,10 v 6 | Split | +4 |
| 6 | 10 v 10 | Double | +4 |
| 7 | 12 v 3 | Stand | +2 |
| 8 | 12 v 2 | Stand | +3 |
| 9 | 11 v A | Double | +1 |
| 10 | 9 v 2 | Double | +1 |
| 11 | 10 v A | Double | +4 |
| 12 | 9 v 7 | Double | +3 |
| 13 | 16 v 9 | Stand | +5 |
| 14 | 13 v 2 | Hit if below | −1 |
| 15 | 12 v 4 | Hit if below | 0 |
| 16 | 12 v 5 | Hit if below | −2 |
| 17 | 12 v 6 | Hit if below | −1 |
| 18 | 13 v 3 | Hit if below | −2 |

**Fab 4 surrenders**: 14 v 10 (+3), 15 v 10 (0), 15 v 9 (+2), 15 v A (+1).

### Bet sizing

- **Bet spread / ramp**: e.g. 1 unit at TC ≤ 1, then (TC − 1) × 2 units, capped at 8–12 units.
- **Wonging**: only play (back-count) when the count is favourable.
- **Kelly criterion**: optimal bet ≈ bankroll × edge ÷ variance (blackjack variance ≈ 1.3 per hand).
  Fractional Kelly (½ or ¼) lowers risk of ruin.
- Key simulation outputs: EV/hour, standard deviation, **N0** (hands to overcome 1 SD), risk of ruin (RoR).
- **Penetration matters a lot**: counting with 50% penetration is nearly useless; 75–85% is where it shines.
  Great parameter to sweep.

### Other advantage techniques (advanced / optional)

- **Shuffle tracking** — following clumps of high cards through an imperfect shuffle. Simulate with a realistic riffle/strip shuffle model instead of a perfect one.
- **Ace sequencing** — predicting aces from the card before them after a weak shuffle.
- **Hole carding** — exploiting a dealer who flashes the hole card (perfect information → huge edge; nice upper-bound experiment).
- **Composition-dependent strategy** — decisions based on the exact cards in the hand, not just the total (e.g. 16 made of 3 cards vs 2 cards).

---

## 5. Computational / AI techniques (the "experiment" playground)

| Technique | What it does | Notes |
|---|---|---|
| **Monte Carlo simulation** | Play millions of hands to estimate EV of any strategy/rule set | Core tool; needs the fast `LocalDeck` |
| **Exact EV calculator (combinatorial analysis)** | Recursive/dynamic-programming over remaining shoe composition to compute exact EV for hit/stand/double/split | Can *generate* the basic strategy tables above and verify them |
| **Monte Carlo control (RL)** | Learn a policy from episodes; state = (player sum, dealer upcard, usable ace) | Classic textbook example: Sutton & Barto, *Reinforcement Learning*, Example 5.1/5.3 |
| **Q-learning / SARSA** | Tabular TD learning on same state space | Compare convergence vs MC; add true count to state to learn counting |
| **Deep Q-Network (DQN)** | Neural net approximator | Overkill for state space but good learning exercise |
| **Genetic algorithm** | Evolve a strategy table (genome = 290-ish cell decisions), fitness = simulated EV | Visualizing the table converging to basic strategy is very satisfying |
| **Expectimax search** | Game-tree search with chance nodes for live decisions | Related to the exact EV calculator |
| **LLM player** | Ask an LLM for the move each hand | Fun benchmark: does it follow basic strategy? |
| **Gym environment** | Wrap game in Gymnasium API (`Blackjack-v1` already exists in Gymnasium for reference) | Lets standard RL libraries plug in |

## 6. Recommended experiment plan

1. Build a rules engine (pure functions, configurable `Rules`).
2. `LocalDeck` (seeded) + `ApiDeck` behind one interface.
3. Strategy plug-in interface: `decide(state) -> action` and `bet(state) -> amount`.
4. Simulator that runs N hands and outputs EV, SD, drawdown, RoR.
5. Experiments: naive → basic strategy → rule variations → betting systems → Hi-Lo/KO/Omega II with spreads
   & index plays → RL/GA agents that rediscover basic strategy.
6. UI (web) for playing manually with live count trainer, strategy hints, and mistake feedback.
