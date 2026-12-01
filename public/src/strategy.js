// Playing strategies, betting strategies and counting systems — all plug-ins.
// A play strategy is (ctx) => action, where ctx = { cards, up, legal, rules, trueCount, rng }.

import { cardValue } from './cards.js';
import { handTotal, isBlackjack } from './hand.js';

/* ---------------- Card counting ----------------
   A counting system is a tag table over ranks 2..9, T (all 10-value cards) and A.
   Balanced systems sum to 0 over a deck and use a true count (running ÷ decks remaining, min 0.5).
   Unbalanced systems (KO) start at an initial running count (IRC) and are used directly: their
   trueCount() returns the running count. */

const RANK_KEY = { A: 'A', '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9', '10': 'T', J: 'T', Q: 'T', K: 'T' };

/** Tag tables keyed by '2'..'9', 'T', 'A' (values per research/03-strategy-and-techniques.md). */
export const TAGS = {
  hilo:       { 2: 1,   3: 1, 4: 1, 5: 1,   6: 1, 7: 0,   8: 0, 9: 0,    T: -1, A: -1 },
  ko:         { 2: 1,   3: 1, 4: 1, 5: 1,   6: 1, 7: 1,   8: 0, 9: 0,    T: -1, A: -1 },
  omega2:     { 2: 1,   3: 1, 4: 2, 5: 2,   6: 2, 7: 1,   8: 0, 9: -1,   T: -2, A: 0 },
  wongHalves: { 2: 0.5, 3: 1, 4: 1, 5: 1.5, 6: 1, 7: 0.5, 8: 0, 9: -0.5, T: -1, A: -1 },
  zen:        { 2: 1,   3: 1, 4: 2, 5: 2,   6: 2, 7: 1,   8: 0, 9: 0,    T: -2, A: -1 },
};

// KO ("rookie" KO, Vancura & Fuchs): key count by number of decks with the standard IRC; pivot is +4.
const KO_KEY = { 1: 2, 2: 1, 6: -4, 8: -6 };
function koKeyCount(decks) {
  if (KO_KEY[decks] != null) return KO_KEY[decks];
  if (decks < 1) return KO_KEY[1];
  if (decks > 8) return KO_KEY[8];
  const [lo, hi] = decks < 6 ? [2, 6] : [6, 8]; // linear interpolation between published points
  return Math.round(KO_KEY[lo] + ((KO_KEY[hi] - KO_KEY[lo]) * (decks - lo)) / (hi - lo)) + 0; // + 0 drops -0
}

export class TagCounter {
  /**
   * @param tags      tag table keyed by '2'..'9', 'T', 'A'
   * @param opts.balanced  default true
   * @param opts.irc       initial running count: number or (decks) => number (default 0)
   * @param opts.decks     deck count used when reset() is called without one (default 6)
   */
  constructor(tags, { balanced = true, irc = 0, decks = 6 } = {}) {
    this.tags = tags;
    // Per-rank lookup so seen() is a single property read in the hot loop.
    this.byRank = {};
    for (const rank of Object.keys(RANK_KEY)) this.byRank[rank] = tags[RANK_KEY[rank]];
    this.balanced = balanced;
    this.irc = irc;
    this.decks = decks;
    this.running = 0;
    this.reset(decks);
  }
  initialRunning(decks = this.decks) { return typeof this.irc === 'function' ? this.irc(decks) : this.irc; }
  /** New shoe. Remembers `decks` so later reset() calls without arguments keep the same IRC. */
  reset(decks = this.decks) { this.decks = decks; this.running = this.initialRunning(decks); }
  seen(card) { this.running += this.byRank[card.rank]; }
  tag(card) { return this.byRank[card.rank]; }
  decksRemaining(deck) { return deck.remaining / 52; }
  /** Balanced: running ÷ decks remaining (min 0.5). Unbalanced: the running count itself. */
  trueCount(deck) { return this.balanced ? this.running / Math.max(deck.remaining / 52, 0.5) : this.running; }
  /**
   * Hi-Lo-equivalent true count, used by the simulator for Hi-Lo-calibrated index plays and insurance.
   * Balanced: trueCount ÷ hiloScale, where hiloScale = Σ tag·hiloTag ÷ Σ hiloTag² over a deck (the least-squares
   * slope of this system's count on Hi-Lo's): Hi-Lo 1, Wong Halves 1.0, Omega II 1.6, Zen 1.7.
   */
  indexCount(deck) { return this.trueCount(deck) / this.hiloScale; }
  /** Count fed to bet ramps (Hi-Lo-equivalent TC scale). KOCounter overrides it with a key-count/pivot ramp. */
  betCount(deck) { return this.indexCount(deck); }
  get hiloScale() {
    if (this._scale == null) {
      let sh = 0, hh = 0;
      for (const [rank, k] of Object.entries(RANK_KEY)) { sh += this.tags[k] * TAGS.hilo[RANK_KEY[rank]]; hh += TAGS.hilo[k] ** 2; }
      this._scale = sh / hh;
    }
    return this._scale;
  }
}

export class KOCounter extends TagCounter {
  constructor(decks = 6) { super(TAGS.ko, { balanced: false, irc: (d) => 4 - 4 * d, decks }); }
  /** Bet-raising key count for the current deck count (rookie KO; interpolated for 3–5 and 7 decks). */
  get keyCount() { return koKeyCount(this.decks); }
  get pivot() { return 4; }
  /**
   * Hi-Lo-equivalent TC for index plays/insurance: KO tags minus their +4/deck drift, per deck remaining:
   * (RC − 4) ÷ decksRemaining + 4 (equals RC at the pivot; KO tags have hiloScale 1).
   */
  indexCount(deck) { return (this.running - this.pivot) / Math.max(deck.remaining / 52, 0.5) + this.pivot; }
  /**
   * Bet ramp signal from the RUNNING count, as KO players bet: maps key count → 2 and pivot → 5 on the
   * Hi-Lo TC scale, so the standard 1–8 ramp bets 1 below the key count, 2 at it and 8 at the pivot.
   */
  betCount() { return 2 + (3 * (this.running - this.keyCount)) / (this.pivot - this.keyCount); }
}

export const hiLoTag = (card) => {
  const v = cardValue(card);
  return v <= 6 ? 1 : v >= 10 ? -1 : 0;
};

/** Backwards-compatible Hi-Lo counter (same API as v0.1, now a TagCounter). */
export class HiLoCounter extends TagCounter {
  constructor(decks = 6) { super(TAGS.hilo, { decks }); }
}

/** Counting-system registry. make(decks) returns a fresh counter already reset for that shoe. */
export const COUNTERS = {
  hilo: { label: 'Hi-Lo', level: 1, balanced: true, tags: TAGS.hilo, make: (decks = 6) => new HiLoCounter(decks) },
  ko: { label: 'KO (Knock-Out, unbalanced)', level: 1, balanced: false, tags: TAGS.ko, make: (decks = 6) => new KOCounter(decks) },
  omega2: { label: 'Omega II', level: 2, balanced: true, tags: TAGS.omega2, make: (decks = 6) => new TagCounter(TAGS.omega2, { decks }) },
  wongHalves: { label: 'Wong Halves', level: 3, balanced: true, tags: TAGS.wongHalves, make: (decks = 6) => new TagCounter(TAGS.wongHalves, { decks }) },
  zen: { label: 'Zen Count', level: 2, balanced: true, tags: TAGS.zen, make: (decks = 6) => new TagCounter(TAGS.zen, { decks }) },
};

/* ---------------- Basic strategy (4–8 decks, S17, DAS, late surrender) ----------------
   Columns: dealer 2 3 4 5 6 7 8 9 10 A
   H hit · S stand · D double/else hit · d double/else stand · P split · R surrender/else hit */

const HARD = {
  9: 'HDDDDHHHHH',
  10: 'DDDDDDDDHH',
  11: 'DDDDDDDDDH',
  12: 'HHSSSHHHHH',
  13: 'SSSSSHHHHH',
  14: 'SSSSSHHHHH',
  15: 'SSSSSHHHRH',
  16: 'SSSSSHHRRR',
};
const SOFT = {
  12: 'HHHHHHHHHH', // A,A when split is not allowed
  13: 'HHHDDHHHHH',
  14: 'HHHDDHHHHH',
  15: 'HHDDDHHHHH',
  16: 'HHDDDHHHHH',
  17: 'HDDDDHHHHH',
  18: 'SddddSSHHH',
};
const PAIRS = {
  11: 'PPPPPPPPPP',
  9: 'PPPPPSPPSS',
  8: 'PPPPPPPPPP',
  7: 'PPPPPPHHHH',
  6: 'PPPPPHHHHH',
  4: 'HHHPPHHHHH',
  3: 'PPPPPPHHHH',
  2: 'PPPPPPHHHH',
};

const col = (up) => cardValue(up) - 2; // 2..11 -> 0..9

/** Raw chart code for the hand (before checking legality). */
export function chartCode({ cards, up, legal, rules }) {
  const i = col(up);
  const upV = cardValue(up);
  if (cards.length === 2 && legal.includes('split') && cardValue(cards[0]) === cardValue(cards[1])) {
    // H17, 4–8 decks, late surrender: surrender 8-8 vs A (else split).
    if (rules.h17 && upV === 11 && cardValue(cards[0]) === 8 && legal.includes('surrender')) return 'R';
    const row = PAIRS[cardValue(cards[0])];
    if (row && row[i] === 'P') return 'P';
  }
  const { total, soft } = handTotal(cards);
  if (soft) {
    if (rules.h17 && total === 19 && upV === 6) return 'd';
    if (rules.h17 && total === 18 && upV === 2) return 'd';
    return total >= 19 ? 'S' : SOFT[total][i];
  }
  if (rules.h17 && upV === 11 && (total === 15 || total === 17)) return 'R';
  if (rules.h17 && upV === 11 && total === 11) return 'D';
  if (total >= 17) return 'S';
  if (total <= 8) return 'H';
  return HARD[total][i];
}

function resolve(code, ctx) {
  const can = (a) => ctx.legal.includes(a);
  switch (code) {
    case 'P': return 'split';
    case 'D': return can('double') ? 'double' : 'hit';
    case 'd': return can('double') ? 'double' : 'stand';
    case 'R': return can('surrender') ? 'surrender' : handTotal(ctx.cards).total >= 17 ? 'stand' : 'hit';
    case 'S': return 'stand';
    default: return 'hit';
  }
}

export function basicStrategy(ctx) {
  return resolve(chartCode(ctx), ctx);
}

/* ---------------- Hi-Lo index plays: Illustrious 18 + Fab 4 (insurance: see hiLoInsurance) ----------------
   Indices are Hi-Lo true counts. With another counter the sim passes that counter's trueCount, so these
   indices are only approximately right for other systems (and not meaningful for KO's running count). */

// {total, up, index, play}: play when TC >= index
const I18_ABOVE = [
  { pair: 10, up: 5, index: 5, play: 'split' },
  { pair: 10, up: 6, index: 4, play: 'split' },
  { total: 16, up: 10, index: 0, play: 'stand' },
  { total: 15, up: 10, index: 4, play: 'stand' },
  { total: 10, up: 10, index: 4, play: 'double' },
  { total: 12, up: 3, index: 2, play: 'stand' },
  { total: 12, up: 2, index: 3, play: 'stand' },
  { total: 11, up: 11, index: 1, play: 'double' },
  { total: 9, up: 2, index: 1, play: 'double' },
  { total: 10, up: 11, index: 4, play: 'double' },
  { total: 9, up: 7, index: 3, play: 'double' },
  { total: 16, up: 9, index: 5, play: 'stand' },
];
// hit when TC < index (basic strategy says stand)
const I18_BELOW = [
  { total: 13, up: 2, index: -1 },
  { total: 12, up: 4, index: 0 },
  { total: 12, up: 5, index: -2 },
  { total: 12, up: 6, index: -1 },
  { total: 13, up: 3, index: -2 },
];
const FAB4 = [
  { total: 14, up: 10, index: 3 },
  { total: 15, up: 10, index: 0 },
  { total: 15, up: 9, index: 2 },
  { total: 15, up: 11, index: 1 },
];

export function hiLoStrategy(ctx) {
  const tc = ctx.trueCount ?? 0;
  const upV = cardValue(ctx.up);
  const { total, soft } = handTotal(ctx.cards);
  const hard = !soft;

  if (hard && ctx.legal.includes('surrender')) {
    const f = FAB4.find((e) => e.total === total && e.up === upV);
    if (f) {
      if (tc >= f.index) return 'surrender';
      return basicStrategy({ ...ctx, legal: ctx.legal.filter((a) => a !== 'surrender') });
    }
  }
  const basic = basicStrategy(ctx);
  if (basic === 'surrender') return basic;
  // A basic-strategy split is never overridden by a hard-TOTAL index (8-8 v 10 is not "16 v 10",
  // 6-6 v 2..6 is not "12 v x"). Only the pair entries (10-10) below apply to pairs.
  const totalsApply = basic !== 'split';

  const isPair = ctx.cards.length === 2 && cardValue(ctx.cards[0]) === cardValue(ctx.cards[1]);
  for (const e of I18_ABOVE) {
    if (e.up !== upV || tc < e.index) continue;
    if (e.pair != null) {
      if (isPair && cardValue(ctx.cards[0]) === e.pair && ctx.legal.includes('split')) return 'split';
    } else if (totalsApply && hard && e.total === total && ctx.legal.includes(e.play)) {
      return e.play;
    }
  }
  for (const e of I18_BELOW) {
    if (totalsApply && hard && e.total === total && e.up === upV && tc < e.index) return 'hit';
  }
  return basic;
}

/* ---------------- Strategy registries ---------------- */

// Insurance decisions: (ctx) => boolean, called only in the 'insurance' phase (ctx.legal is []).
export const neverInsure = () => false;
/**
 * Even money (player blackjack, pays 1:1) beats keeping the blackjack when bjPayout × P(no dealer BJ) < 1.
 * With P(ten under an Ace) ≈ 4/13 that is bjPayout < 13/9 ≈ 1.44: decline at 3:2, TAKE at 6:5
 * (EV 1.00 vs ≈ 0.83; Las Vegas Advisor, "Even money 6-5 blackjack").
 */
export const evenMoneyBetter = (ctx) => !!ctx.cards && isBlackjack(ctx.cards) && (ctx.rules?.bjPayout ?? 1.5) * (9 / 13) < 1;
/** Basic strategy: never insure; take even money only when it beats the blackjack payout (6:5 games). */
export const basicInsurance = (ctx) => evenMoneyBetter(ctx);
/** Illustrious 18 #1: insure at Hi-Lo true count >= +3 (and the basic even-money rule). */
export const hiLoInsurance = (ctx) => (ctx.trueCount ?? 0) >= 3 || evenMoneyBetter(ctx);

// Each entry: { label, fn(ctx) => action, insurance?(ctx) => boolean }. A missing insurance() means "never insure".
export const PLAY_STRATEGIES = {
  basic: { label: 'Basic strategy', fn: basicStrategy, insurance: basicInsurance },
  hilo: { label: 'Basic + Hi-Lo deviations (I18 + Fab 4)', fn: hiLoStrategy, insurance: hiLoInsurance },
  mimic: { label: 'Mimic the dealer (hit < 17)', fn: (ctx) => (handTotal(ctx.cards).total < 17 ? 'hit' : 'stand'), insurance: neverInsure },
  neverBust: { label: 'Never bust (stand on 12+)', fn: (ctx) => (handTotal(ctx.cards).total < 12 ? 'hit' : 'stand'), insurance: neverInsure },
  random: {
    label: 'Random legal move',
    fn: (ctx) => ctx.legal[Math.floor((ctx.rng ?? Math.random)() * ctx.legal.length)],
    insurance: (ctx) => (ctx.rng ?? Math.random)() < 0.5,
  },
};

/** Insurance decision for a registered play strategy (false if it has none). */
export const insuranceDecision = (playId, ctx) => !!PLAY_STRATEGIES[playId]?.insurance?.(ctx);

// Bet strategies are factories so they can keep state (e.g. Martingale's last bet).
export const BET_STRATEGIES = {
  flat: { label: 'Flat (1 unit)', make: () => ({ bet: () => 1, result() {} }) },
  hiloSpread: {
    label: 'Hi-Lo spread 1–8 units',
    make: () => ({
      bet: ({ trueCount }) => {
        const tc = Math.floor(trueCount);
        return tc < 2 ? 1 : Math.min(8, (tc - 1) * 2);
      },
      result() {},
    }),
  },
  martingale: {
    label: 'Martingale (double after loss, max 64)',
    make: () => {
      let next = 1;
      return {
        bet: () => next,
        result(net, bet) { next = net < 0 ? Math.min(bet * 2, 64) : net > 0 ? 1 : bet; },
      };
    },
  },
  paroli: {
    label: 'Paroli (double after win, 3-win cap)',
    make: () => {
      let next = 1, streak = 0;
      return {
        bet: () => next,
        result(net, bet) {
          if (net > 0 && streak < 2) { streak++; next = bet * 2; } else if (net !== 0) { streak = 0; next = 1; }
        },
      };
    },
  },
};
