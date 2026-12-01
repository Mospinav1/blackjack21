// Playing strategies, betting strategies and the Hi-Lo counter — all plug-ins.
// A play strategy is (ctx) => action, where ctx = { cards, up, legal, rules, trueCount, rng }.

import { cardValue } from './cards.js';
import { handTotal } from './hand.js';

/* ---------------- Card counting ---------------- */

export const hiLoTag = (card) => {
  const v = cardValue(card);
  return v <= 6 ? 1 : v >= 10 ? -1 : 0;
};

export class HiLoCounter {
  constructor() { this.running = 0; }
  reset() { this.running = 0; }
  seen(card) { this.running += hiLoTag(card); }
  decksRemaining(deck) { return deck.remaining / 52; }
  trueCount(deck) { return this.running / Math.max(this.decksRemaining(deck), 0.5); }
}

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

/* ---------------- Hi-Lo index plays: Illustrious 18 (minus insurance) + Fab 4 ---------------- */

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

  const isPair = ctx.cards.length === 2 && cardValue(ctx.cards[0]) === cardValue(ctx.cards[1]);
  for (const e of I18_ABOVE) {
    if (e.up !== upV || tc < e.index) continue;
    if (e.pair != null) {
      if (isPair && cardValue(ctx.cards[0]) === e.pair && ctx.legal.includes('split')) return 'split';
    } else if (hard && e.total === total && ctx.legal.includes(e.play)) {
      return e.play;
    }
  }
  for (const e of I18_BELOW) {
    if (hard && e.total === total && e.up === upV && tc < e.index) return 'hit';
  }
  return basic;
}

/* ---------------- Strategy registries ---------------- */

export const PLAY_STRATEGIES = {
  basic: { label: 'Basic strategy', fn: basicStrategy },
  hilo: { label: 'Basic + Hi-Lo deviations (I18 + Fab 4)', fn: hiLoStrategy },
  mimic: { label: 'Mimic the dealer (hit < 17)', fn: (ctx) => (handTotal(ctx.cards).total < 17 ? 'hit' : 'stand') },
  neverBust: { label: 'Never bust (stand on 12+)', fn: (ctx) => (handTotal(ctx.cards).total < 12 ? 'hit' : 'stand') },
  random: { label: 'Random legal move', fn: (ctx) => ctx.legal[Math.floor((ctx.rng ?? Math.random)() * ctx.legal.length)] },
};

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
