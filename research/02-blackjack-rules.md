# Blackjack Rules & Rule Variations

## Core rules (standard casino game)

- Goal: beat the dealer by getting closer to 21 without going over ("bust").
- Card values: 2–10 face value; J/Q/K = 10; Ace = 1 or 11.
  - **Soft hand**: contains an Ace counted as 11 (e.g. A+6 = soft 17). **Hard hand**: no Ace, or Ace must be 1.
- Deal: each player gets 2 cards face up, dealer gets 1 up ("upcard") + 1 down ("hole card").
- **Blackjack / natural** = Ace + 10-value card on the first two cards. Pays 3:2 (traditional) unless the dealer also has one (push).
- Dealer peek (US "hole card" game): if upcard is A or 10, dealer checks for blackjack before players act.
  (European "no hole card" / ENHC: dealer takes second card after players act — players lose doubles/splits to a dealer BJ.)
- Insurance: offered when dealer shows an Ace; side bet of up to ½ the wager, pays 2:1 if dealer has blackjack.
- Player actions:
  - **Hit** — take a card.
  - **Stand** — take no more cards.
  - **Double down** — double the bet, receive exactly one more card.
  - **Split** — a pair can be split into two hands, each with a new bet equal to the original.
  - **Surrender** — forfeit half the bet and end the hand (late surrender = after dealer peeks).
- Dealer plays a fixed algorithm: hit until 17+. Rule variation: stand on soft 17 (**S17**) or hit soft 17 (**H17**).
- Payouts: win 1:1, blackjack 3:2, push returns bet, insurance 2:1.

## Rule variations (configurable knobs for the game)

Approximate effect on house edge vs. a baseline of 6 decks, S17, DAS, no surrender, 3:2 BJ (≈0.4–0.5% edge
with perfect basic strategy). Positive = worse for the player. Figures are commonly cited approximations
(Wizard of Odds / Griffin) — use the simulator to verify them as an experiment.

| Rule | ≈ Effect on house edge |
|---|---|
| Blackjack pays 6:5 instead of 3:2 | **+1.4%** (by far the worst) |
| Blackjack pays even money (1:1) | +2.3% |
| Dealer hits soft 17 (H17) | +0.2% |
| Double after split NOT allowed | +0.14% |
| Double only on 10–11 | +0.2% |
| Late surrender allowed | −0.08% |
| Early surrender (vs 10) | ≈ −0.24% |
| Resplit aces allowed | −0.08% |
| No hole card (ENHC) | +0.11% |
| 1 deck instead of 6 | ≈ −0.5% |
| 2 decks instead of 6 | ≈ −0.2% |
| 8 decks instead of 6 | +0.02% |
| Continuous shuffling machine | ~0 edge change, but kills card counting |

## Suggested config object for the game

```ts
type Rules = {
  decks: number;              // 1, 2, 6, 8
  dealerHitsSoft17: boolean;  // H17 vs S17
  blackjackPayout: number;    // 1.5 (3:2) or 1.2 (6:5)
  doubleAfterSplit: boolean;
  doubleOn: 'any' | '9-11' | '10-11';
  maxSplitHands: number;      // usually 4
  resplitAces: boolean;
  hitSplitAces: boolean;
  surrender: 'none' | 'late' | 'early';
  dealerPeek: boolean;        // false = European no-hole-card
  penetration: number;        // 0.5–0.85, fraction of shoe dealt before reshuffle
  insurance: boolean;
};
```

## Edge cases to remember when building

- Split aces usually receive only one card each; A+10 after a split is 21, **not** blackjack.
- 10-value cards of different rank (e.g. K+Q) can usually be split.
- Dealer BJ check ordering with insurance / even money.
- Player blackjack vs dealer blackjack → push.
- Multiple hands after splits each resolve independently vs the dealer.
- A soft total may become hard after hitting (A+6+9 = hard 16).
