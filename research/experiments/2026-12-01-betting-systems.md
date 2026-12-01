# Do Martingale or Paroli change the edge compared with flat betting? What do they do to variance and sessions?

**Date:** 2026-12-01 · **Author:** quant-researcher agent · **Play money only.**

## Hypothesis
Bet-sizing systems cannot change the expected return per unit wagered, because every hand is an independent negative-EV bet with
basic strategy. Martingale and Paroli should therefore show the same edge as flat betting within noise. They change
*how* money is lost: Martingale produces many small wins and rare catastrophic losses, and Paroli produces higher variance.

## Setup
- **Code version:** `public/src` at commit `99bf657` (byte-identical at `3d75f82`), run from the scratch copy
  `/tmp/bjsim/src`. The parallel agent's uncommitted edits are not included.
- **Rules:** Vegas preset `6D S17 DAS LS 3:2, 75% penetration`. **Play:** `basicStrategy` for every arm.
- **Bet systems** (from `BET_STRATEGIES`): `flat` (1u); `martingale` (double after a loss, reset after a win, push keeps the bet,
  table max 64u); `paroli` (double after a win, at most 3 wins in a row, so bets are 1/2/4u, reset after a loss).
- **Common random numbers (exact pairing):** basic strategy ignores bet size and every payout scales linearly with the bet,
  so each round is played once at 1 unit (result xᵢ), and each system's result is bᵢ·xᵢ. All three systems therefore see
  *identical* cards and decisions. Checked: `simulate()` with seed 1 reproduces the same max drawdowns
  (7,020 / 75,445 / 11,414 u) as the paired loop.
- **Part A (long run):** seeds 1–4 × 2,000,000 hands = **8,000,000 hands per system**.
  Command: `node /tmp/bjsim/betting.mjs 2000000` (script below, about 13 s).
  The paired SE of (edge_system − edge_flat) uses the linearised per-hand ratio estimator
  zᵢ = (bᵢxᵢ − E·bᵢ)/b̄ − (xᵢ − E_flat).
- **Part B (sessions):** 10,000 sessions × 200 hands, 100-unit bankroll, for each system. Session *s* uses a fresh
  `LocalDeck(6, 100000 + s)`, the same for every system. A session is **busted** when the bankroll cannot cover the bet the
  system demands. Doubles and splits are only taken if the bankroll covers the extra stake; otherwise basic strategy's
  fallback play is used. Command: `node /tmp/bjsim/sessions.mjs` (script below, about 4 s).

## Results: Part A, long run (8M hands per system, identical cards)

| System | Edge % | SE % | 95% CI % | Δ vs flat (paired) | Avg bet (u) | Max bet | SD/hand (u) | SD per unit bet | EV/hand (u) | Max drawdown per 2M-hand run (u), 4 seeds |
|---|---|---|---|---|---|---|---|---|---|---|
| Flat | **−0.295** | 0.040 | [−0.374, −0.215] | — | 1.000 | 1 | 1.141 | 1.141 | −0.0030 | 6,279 – 7,020 |
| Martingale | **−0.319** | 0.097 | [−0.510, −0.129] | −0.025 ± 0.088 | 4.864 | 64 | **13.35** | 2.745 | −0.0155 | **22,210 – 75,445** |
| Paroli | **−0.317** | 0.047 | [−0.409, −0.224] | −0.022 ± 0.024 | 1.661 | 4 | 2.21 | 1.331 | −0.0053 | 10,232 – 13,155 |

(The flat result is 1.5 SE better than the published −0.354%. It is consistent with the 9M-hand figure of −0.353% ± 0.038 in
`2026-12-01-rule-variations.md`, and the two runs share their first 1.5M hands on seeds 1–4.)

## Results: Part B, 10,000 sessions of 200 hands, 100-unit bankroll

| System | % sessions up | % even | % down | % busted | Median result (u) | Mean result (u) ± SE | SD of result | 5th / 95th pct | Worst / best | Avg hands played | Avg bet | Median / p95 in-session max DD |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Flat | 47.5 | 1.4 | 51.1 | 0.0 | −0.5 | −0.54 ± 0.16 | 16.2 | −27.5 / +26.5 | −67.5 / +60 | 200.0 | 1.00 | 17.5 / 35.5 |
| Martingale | 31.1 | 0.0 | 68.9 | **68.7** | **−49.5** | −0.71 ± 0.96 | 95.7 | −93 / +172 | −100 / +357 | 106.4 | 3.91 | 71 / 187 |
| Paroli | 47.4 | 0.6 | 52.0 | 0.0 | −2.0 | −1.06 ± 0.31 | 31.2 | −50.5 / +51 | −100 / +130 | 200.0 | 1.66 | 33.5 / 64.5 |

## Conclusion
- **The edge is unchanged.** Martingale (−0.025% ± 0.088) and Paroli (−0.022% ± 0.024) differ from flat by less than 1 SE
  of the paired difference. There is no evidence that either system changes the return per unit wagered. All three CIs overlap
  the published −0.35%.
- **Expected loss per hand rises in proportion to the money wagered.** Martingale wagers 4.9× as much per hand, so it loses
  about 5× as many units per hand (−0.0155 vs −0.0030 u). Paroli wagers 1.66× as much and loses about 1.8× as much.
- **Variance and drawdown explode under Martingale:** SD per hand 13.4u vs 1.14u, and drawdowns of 22k–75k units over 2M
  hands vs about 6–7k for flat. A run of 7 losses costs 127u (1+2+…+64). After that the 64u table cap stops the doubling, so each further loss costs another 64u and the progression can no longer recover the losses.
- **The session view shows the trap.** With 100 units, Martingale busts in **69%** of 200-hand sessions. It
  only finishes ahead 31% of the time, and the median session loses about half the bankroll (−49.5u). Its mean (−0.71 ± 0.96u)
  matches flat (−0.54 ± 0.16u) within noise, because the rare big winners offset the frequent busts. This is the same edge spread
  over a much wider distribution. Paroli leaves the win rate unchanged (47.4% vs 47.5% of sessions up) and doubles the session spread
  (SD 31u vs 16u).
- None of the differences between systems in mean session result exceed 2×SE. The differences in bust rate, median and SD
  are large and obvious.

## Next questions
- Bust probability as a function of bankroll (50/100/500u) and table cap. Also stop-win / stop-loss rules, which change the
  *shape* of the distribution but not EV.
- The same comparison with a counting spread (`hiloSpread`), where bet size *is* correlated with edge.

## Scripts (scratch copies in `/tmp/bjsim`, not in the repo)

<details><summary><code>betting.mjs</code> (Part A)</summary>

```js
// Paired betting-system analysis. Cards and play (basic strategy) don't depend on bet size and all payouts scale
// linearly with the bet, so each round is played once at 1 unit (x_i) and system k's net is b_k,i * x_i.
// Part A: long run (seeds 1..4 x HANDS).  Part B: sessions (200 hands, 100-unit bankroll), own deck seed per session.
import { Game } from './src/engine.js';
import { LocalDeck } from './src/deck.js';
import { BET_STRATEGIES, basicStrategy } from './src/strategy.js';
import { PRESETS } from './src/rules.js';
import { simulate } from './src/sim.js';
const rules = PRESETS['Vegas Strip — 6D S17 DAS LS 3:2'];
const SYS = ['flat', 'martingale', 'paroli'];
const HANDS = Number(process.argv[2] ?? 2e6), SEEDS = [1, 2, 3, 4];

function playRound(game, deck) {
  if (game.needsShuffle()) deck.shuffle();
  const r = game.startRound(1);
  while (r.phase === 'player') game.act(basicStrategy(game.context()));
  return r.net;
}

// ---- Part A
const A = Object.fromEntries(SYS.map((s) => [s, { net: 0, w: 0, sq: 0, dd: [], maxBet: 0 }]));
let n = 0, X = 0;
const lin = Object.fromEntries(SYS.map((s) => [s, []])); // per-seed arrays for paired SE
const xs = new Float64Array(HANDS * SEEDS.length);
const bs = Object.fromEntries(SYS.map((s) => [s, new Float64Array(HANDS * SEEDS.length)]));
for (const seed of SEEDS) {
  const deck = new LocalDeck(rules.decks, seed), game = new Game(rules, deck);
  const st = Object.fromEntries(SYS.map((s) => [s, { b: BET_STRATEGIES[s].make(), net: 0, peak: 0, dd: 0 }]));
  for (let i = 0; i < HANDS; i++) {
    const x = playRound(game, deck); xs[n] = x; X += x;
    for (const s of SYS) {
      const o = st[s], b = o.b.bet({ trueCount: 0 }), rn = b * x;
      bs[s][n] = b; o.b.result(rn, b); o.net += rn; A[s].net += rn; A[s].w += b; A[s].sq += rn * rn;
      if (b > A[s].maxBet) A[s].maxBet = b;
      if (o.net > o.peak) o.peak = o.net; if (o.peak - o.net > o.dd) o.dd = o.peak - o.net;
    }
    n++;
  }
  for (const s of SYS) A[s].dd.push(st[s].dd);
}
const flatEdge = X / n;
console.log(`PART A: Vegas preset, basic strategy, ${SEEDS.length} seeds x ${HANDS} hands = ${n}`);
for (const s of SYS) {
  const a = A[s], m = a.net / n, sd = Math.sqrt(a.sq / n - m * m), avg = a.w / n, E = a.net / a.w;
  // linearised paired SE of (E_s - E_flat)
  let z1 = 0, z2 = 0; const b = bs[s];
  for (let i = 0; i < n; i++) { const z = (b[i] * xs[i] - E * b[i]) / avg - (xs[i] - flatEdge); z1 += z; z2 += z * z; }
  const seDiff = Math.sqrt(z2 / n - (z1 / n) ** 2) / Math.sqrt(n);
  const se = sd / (avg * Math.sqrt(n));
  const ddS = [...a.dd].sort((p, q) => p - q);
  console.log(JSON.stringify({ sys: s, edgePct: +(E * 100).toFixed(3), sePct: +(se * 100).toFixed(3),
    ci: [+((E - 1.96 * se) * 100).toFixed(3), +((E + 1.96 * se) * 100).toFixed(3)], avgBet: +avg.toFixed(3), sdPerHand: +sd.toFixed(3),
    sdPerUnitBet: +(sd / avg).toFixed(3), evPerHand: +m.toFixed(5), maxBet: a.maxBet,
    diffVsFlatPct: +((E - flatEdge) * 100).toFixed(3), pairedSEdiffPct: +(seDiff * 100).toFixed(3), maxDDperSeed: ddS.map((d) => Math.round(d)) }));
}
// cross-check: sim.js gives the same numbers for seed 1
for (const s of SYS) { const r = simulate({ rules, hands: HANDS, play: 'basic', bet: s, seed: 1 }); console.log('sim.js check seed1', s, r.edgePct.toFixed(4), r.avgBet.toFixed(4), Math.round(r.maxDrawdown)); }
```
</details>

<details><summary><code>sessions.mjs</code> (Part B)</summary>

```js
// 10,000 sessions x 200 hands, 100-unit bankroll, Vegas preset, basic strategy.
// Session s uses its own LocalDeck(seed = BASE + s), same for every system (common random numbers).
// Bust = bankroll can no longer cover the bet the system demands. Doubles/splits only when the bankroll covers
// the extra stake (otherwise basic strategy's fallback play), so the bankroll never goes below 0.
import { Game } from './src/engine.js';
import { LocalDeck } from './src/deck.js';
import { BET_STRATEGIES, basicStrategy } from './src/strategy.js';
import { PRESETS } from './src/rules.js';
const rules = PRESETS['Vegas Strip — 6D S17 DAS LS 3:2'];
const SESSIONS = 10000, HANDS = 200, BANK = 100, BASE = 100000;
const q = (a, p) => a[Math.min(a.length - 1, Math.floor(p * a.length))];
for (const sys of ['flat', 'martingale', 'paroli']) {
  const res = []; let busts = 0, handsPlayed = 0, wag = 0, up = 0, even = 0, maxDDs = [];
  for (let s = 0; s < SESSIONS; s++) {
    const deck = new LocalDeck(rules.decks, BASE + s), game = new Game(rules, deck), b = BET_STRATEGIES[sys].make();
    let bank = BANK, peak = BANK, dd = 0, busted = false;
    for (let h = 0; h < HANDS; h++) {
      const bet = b.bet({ trueCount: 0 });
      if (bank < bet || bank <= 0) { busted = true; break; }
      if (game.needsShuffle()) deck.shuffle();
      const r = game.startRound(bet);
      while (r.phase === 'player') {
        // Only double/split if the bankroll covers the extra stake; otherwise basic strategy's fallback is used.
        const ctx = game.context(), committed = r.hands.reduce((a, x) => a + x.bet, 0);
        if (bank - committed < game.hand.bet) ctx.legal = ctx.legal.filter((a) => a !== 'double' && a !== 'split');
        game.act(basicStrategy(ctx));
      }
      b.result(r.net, bet); bank += r.net; wag += bet; handsPlayed++;
      if (bank > peak) peak = bank; if (peak - bank > dd) dd = peak - bank;
    }
    if (busted) busts++;
    const net = bank - BANK; res.push(net); maxDDs.push(dd);
    if (net > 0) up++; else if (net === 0) even++;
  }
  res.sort((a, b) => a - b); maxDDs.sort((a, b) => a - b);
  const mean = res.reduce((a, b) => a + b, 0) / SESSIONS, sd = Math.sqrt(res.reduce((a, b) => a + (b - mean) ** 2, 0) / (SESSIONS - 1));
  console.log(JSON.stringify({ sys, pctUp: (100 * up / SESSIONS).toFixed(1), pctEven: (100 * even / SESSIONS).toFixed(1),
    pctDown: (100 * (SESSIONS - up - even) / SESSIONS).toFixed(1), pctBusted: (100 * busts / SESSIONS).toFixed(1),
    median: q(res, 0.5), mean: mean.toFixed(2), seMean: (sd / Math.sqrt(SESSIONS)).toFixed(2), sdSession: sd.toFixed(1),
    p5: q(res, 0.05), p95: q(res, 0.95), worst: res[0], best: res[res.length - 1], avgHands: (handsPlayed / SESSIONS).toFixed(1),
    avgBet: (wag / handsPlayed).toFixed(3), edgePct: (100 * res.reduce((a, b) => a + b, 0) / wag).toFixed(2), medianMaxDD: q(maxDDs, 0.5), p95MaxDD: q(maxDDs, 0.95) }));
}
```
</details>
