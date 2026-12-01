// Monte Carlo simulator — runs the real engine with a seeded local deck.

import { Game } from './engine.js';
import { LocalDeck, mulberry32 } from './deck.js';
import { COUNTERS, PLAY_STRATEGIES, BET_STRATEGIES } from './strategy.js';

/**
 * @param opts.rules    rule object (rules.js)
 * @param opts.hands    rounds to play
 * @param opts.play     PLAY_STRATEGIES id
 * @param opts.bet      BET_STRATEGIES id
 * @param opts.counter  COUNTERS id (default 'hilo'). Bet ramps get counter.betCount() and index plays /
 *                      insurance get counter.indexCount(): both on the Hi-Lo true-count scale (identical to
 *                      trueCount() for Hi-Lo). Indices are Hi-Lo's, so for other systems they are approximate.
 * @param opts.seed     deck + rng seed
 */
export function simulate({ rules, hands = 100000, play = 'basic', bet = 'flat', counter: counterId = 'hilo', seed = 1, onProgress } = {}) {
  const started = Date.now();
  if (!PLAY_STRATEGIES[play]) throw new Error(`Unknown play strategy: ${play}`);
  if (!BET_STRATEGIES[bet]) throw new Error(`Unknown bet strategy: ${bet}`);
  if (!COUNTERS[counterId]) throw new Error(`Unknown counter: ${counterId}`);
  const deck = new LocalDeck(rules.decks, seed);
  const counter = COUNTERS[counterId].make(rules.decks);
  const game = new Game(rules, deck, { onCardSeen: (c) => counter.seen(c) });
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const playFn = PLAY_STRATEGIES[play].fn;
  const insFn = PLAY_STRATEGIES[play].insurance ?? null;
  const better = BET_STRATEGIES[bet].make();

  let net = 0, wagered = 0, sumSq = 0, sumBetSq = 0, sumNetBet = 0, peak = 0, maxDrawdown = 0, wins = 0, losses = 0;
  let insuranceOffered = 0, insuranceTaken = 0, insuranceNet = 0;
  const curveEvery = Math.max(1, Math.floor(hands / 200));
  // [hand, profit] pairs: one point per interval plus that interval's lowest point (so the true low and the
  // final result are always on the chart). At most ~400 points.
  const curve = [[0, 0]];
  let lowI = 0, lowNet = Infinity;

  for (let i = 1; i <= hands; i++) {
    if (game.needsShuffle()) { deck.shuffle(); counter.reset(rules.decks); }
    const units = better.bet({ trueCount: counter.betCount(deck), running: counter.running });
    const round = game.startRound(units);
    if (round.phase === 'insurance') {
      insuranceOffered++;
      const take = insFn !== null && !!insFn(game.context({ trueCount: counter.indexCount(deck), rng }));
      game.resolveInsurance(take);
      if (take) { insuranceTaken++; insuranceNet += round.insurance.net; }
    }
    while (round.phase === 'player') {
      game.act(playFn(game.context({ trueCount: counter.indexCount(deck), rng })));
    }
    const rn = round.net;
    net += rn;
    wagered += units;
    sumSq += rn * rn;
    sumBetSq += units * units;
    sumNetBet += rn * units;
    if (rn > 0) wins++; else if (rn < 0) losses++;
    better.result(rn, units);
    if (net > peak) peak = net;
    if (peak - net > maxDrawdown) maxDrawdown = peak - net;
    if (net < lowNet) { lowNet = net; lowI = i; }
    if (i % curveEvery === 0 || i === hands) {
      if (lowNet < net && lowI < i) curve.push([lowI, lowNet]);
      curve.push([i, net]);
      lowNet = Infinity;
    }
    if (onProgress && i % 20000 === 0) onProgress(i / hands);
  }

  const mean = net / hands;
  const sd = Math.sqrt(Math.max(0, sumSq / hands - mean * mean));
  const avgBet = wagered / hands;
  const edgePct = (net / wagered) * 100;
  /* Statistics (approved, docs/reviews/2026-12-01-math-signoff.md, spec C1):
     x_i = round net in units (main hand(s) incl. doubles, splits, surrender, PLUS insurance/even money);
     b_i = INITIAL bet of round i (doubles, splits and insurance stakes are not in the denominator).
     edge R = Σx / Σb (ratio estimator). Its standard error by the delta method is
       SE(R) = sqrt( Var(x_i − R·b_i) / n ) / mean(b),  Var(x − Rb) = E[x²] − 2R·E[xb] + R²·E[b²] − (E[x] − R·E[b])²
     (the last term is exactly 0 by definition of R). At flat betting this is sdPerHand / √n.
     Rounds within a shoe are treated as independent; batch-means checks showed no measurable inflation. */
  const R = net / wagered;
  const varResid = Math.max(0, sumSq / hands - 2 * R * (sumNetBet / hands) + R * R * (sumBetSq / hands));
  const seEdgePct = (Math.sqrt(varResid / hands) / avgBet) * 100;
  return {
    hands,
    play,
    bet,
    counter: counterId,
    net,
    wagered,                              // initial bets only (insurance side bets excluded)
    avgBet,
    edgePct,                              // player edge per unit initially wagered (insurance net included)
    seEdgePct,                            // standard error of edgePct
    ci95: [edgePct - 1.96 * seEdgePct, edgePct + 1.96 * seEdgePct],
    evPerHand: mean,                      // in units
    sdPerHand: sd,
    n0: mean > 0 ? (sd / mean) ** 2 : Infinity, // hands to overcome 1 SD; Infinity when EV <= 0
    maxDrawdown,
    winPct: (wins / hands) * 100,
    lossPct: (losses / hands) * 100,
    insuranceOffered,
    insuranceTaken,
    insuranceNet,                         // units won/lost on insurance side bets (already in net)
    curve,
    ms: Date.now() - started,
  };
}
