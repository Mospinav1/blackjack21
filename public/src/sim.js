// Monte Carlo simulator — runs the real engine with a seeded local deck.

import { Game } from './engine.js';
import { LocalDeck, mulberry32 } from './deck.js';
import { HiLoCounter, PLAY_STRATEGIES, BET_STRATEGIES } from './strategy.js';

export function simulate({ rules, hands = 100000, play = 'basic', bet = 'flat', seed = 1, onProgress } = {}) {
  const started = Date.now();
  const deck = new LocalDeck(rules.decks, seed);
  const counter = new HiLoCounter();
  const game = new Game(rules, deck, { onCardSeen: (c) => counter.seen(c) });
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const playFn = PLAY_STRATEGIES[play].fn;
  const better = BET_STRATEGIES[bet].make();

  let net = 0, wagered = 0, sumSq = 0, peak = 0, maxDrawdown = 0, wins = 0, losses = 0;
  const curveEvery = Math.max(1, Math.floor(hands / 200));
  const curve = [0];

  for (let i = 1; i <= hands; i++) {
    if (game.needsShuffle()) { deck.shuffle(); counter.reset(); }
    const units = better.bet({ trueCount: counter.trueCount(deck) });
    const round = game.startRound(units);
    while (round.phase === 'player') {
      game.act(playFn(game.context({ trueCount: counter.trueCount(deck), rng })));
    }
    const rn = round.net;
    net += rn;
    wagered += units;
    sumSq += rn * rn;
    if (rn > 0) wins++; else if (rn < 0) losses++;
    better.result(rn, units);
    if (net > peak) peak = net;
    if (peak - net > maxDrawdown) maxDrawdown = peak - net;
    if (i % curveEvery === 0) curve.push(net);
    if (onProgress && i % 20000 === 0) onProgress(i / hands);
  }

  const mean = net / hands;
  return {
    hands,
    play,
    bet,
    net,
    wagered,
    avgBet: wagered / hands,
    edgePct: (net / wagered) * 100,       // player edge per unit initially wagered
    evPerHand: mean,                      // in units
    sdPerHand: Math.sqrt(sumSq / hands - mean * mean),
    maxDrawdown,
    winPct: (wins / hands) * 100,
    lossPct: (losses / hands) * 100,
    curve,
    ms: Date.now() - started,
  };
}
