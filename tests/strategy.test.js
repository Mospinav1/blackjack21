import test from 'node:test';
import assert from 'node:assert/strict';
import { cardFromCode } from '../public/src/cards.js';
import { LocalDeck } from '../public/src/deck.js';
import { BASE_RULES, PRESETS } from '../public/src/rules.js';
import {
  basicStrategy, hiLoStrategy, HiLoCounter, TagCounter, KOCounter, COUNTERS, TAGS, hiLoTag,
  PLAY_STRATEGIES, insuranceDecision,
} from '../public/src/strategy.js';
import { RANKS, makeCard } from '../public/src/cards.js';
import { simulate } from '../public/src/sim.js';

const ALL = ['hit', 'stand', 'double', 'split', 'surrender'];
const ctx = (hand, up, extra = {}) => ({
  cards: hand.map(cardFromCode), up: cardFromCode(up), legal: ALL, rules: BASE_RULES, ...extra,
});

test('basic strategy spot checks', () => {
  assert.equal(basicStrategy(ctx(['0S', '6H'], '0D')), 'surrender'); // 16 v 10
  assert.equal(basicStrategy(ctx(['0S', '6H'], '0D', { legal: ['hit', 'stand'] })), 'hit');
  assert.equal(basicStrategy(ctx(['0S', '2H'], '4D')), 'stand'); // 12 v 4
  assert.equal(basicStrategy(ctx(['0S', '2H'], '3D')), 'hit'); // 12 v 3
  assert.equal(basicStrategy(ctx(['6S', '5H'], '0D')), 'double'); // 11 v 10
  assert.equal(basicStrategy(ctx(['6S', '5H'], 'AD')), 'hit'); // 11 v A (S17)
  assert.equal(basicStrategy(ctx(['6S', '5H'], 'AD', { rules: { ...BASE_RULES, h17: true } })), 'double');
  assert.equal(basicStrategy(ctx(['AS', '7H'], '3D')), 'double'); // soft 18 v 3
  assert.equal(basicStrategy(ctx(['AS', '7H'], '3D', { legal: ['hit', 'stand'] })), 'stand');
  assert.equal(basicStrategy(ctx(['AS', '7H'], '9D')), 'hit'); // soft 18 v 9
  assert.equal(basicStrategy(ctx(['8S', '8H'], '0D')), 'split');
  assert.equal(basicStrategy(ctx(['9S', '9H'], '7D')), 'stand');
  assert.equal(basicStrategy(ctx(['5S', '5H'], '9D')), 'double'); // 5,5 = hard 10
  assert.equal(basicStrategy(ctx(['0S', 'KH'], '6D')), 'stand');
  assert.equal(basicStrategy(ctx(['AS', 'AH'], '6D', { legal: ['hit', 'stand'] })), 'hit');
});

test('Hi-Lo deviations kick in at the right counts', () => {
  assert.equal(hiLoStrategy(ctx(['0S', '6H'], '0D', { legal: ['hit', 'stand'], trueCount: 1 })), 'stand');
  assert.equal(hiLoStrategy(ctx(['0S', '6H'], '0D', { legal: ['hit', 'stand'], trueCount: -1 })), 'hit');
  assert.equal(hiLoStrategy(ctx(['0S', '2H'], '3D', { trueCount: 2 })), 'stand');
  assert.equal(hiLoStrategy(ctx(['0S', '2H'], '4D', { trueCount: -1 })), 'hit');
  assert.equal(hiLoStrategy(ctx(['0S', 'KH'], '6D', { trueCount: 4 })), 'split');
  assert.equal(hiLoStrategy(ctx(['0S', '4H'], '0D', { trueCount: 3 })), 'surrender'); // Fab 4: 14 v 10
  assert.equal(hiLoStrategy(ctx(['0S', '5H'], '0D', { trueCount: -1 })), 'hit'); // 15 v 10 below 0
});

test('Hi-Lo running count returns to zero over a full shoe', () => {
  const d = new LocalDeck(6, 9), c = new HiLoCounter();
  for (let i = 0; i < 312; i++) c.seen(d.draw());
  assert.equal(c.running, 0);
});

test('simulation sanity: known house edges', () => {
  const rules = PRESETS['Vegas Strip — 6D S17 DAS LS 3:2'];
  const basic = simulate({ rules, hands: 300000, play: 'basic', seed: 1 });
  const mimic = simulate({ rules, hands: 300000, play: 'mimic', seed: 1 });
  // Published edge for these rules ≈ -0.36%; ±0.21% SE at 300k hands → wide band.
  assert.ok(basic.edgePct > -1.1 && basic.edgePct < 0.4, `basic edge ${basic.edgePct}`);
  assert.ok(mimic.edgePct < -4, `mimic edge ${mimic.edgePct}`);
  assert.ok(basic.sdPerHand > 1.05 && basic.sdPerHand < 1.25);
});

/* ---------------- Counting systems ---------------- */

test('counter registry shape', () => {
  assert.deepEqual(Object.keys(COUNTERS), ['hilo', 'ko', 'omega2', 'wongHalves', 'zen']);
  for (const [id, c] of Object.entries(COUNTERS)) {
    assert.equal(typeof c.label, 'string', id);
    assert.equal(typeof c.make, 'function', id);
    assert.equal(typeof c.level, 'number', id);
    assert.equal(c.balanced, id !== 'ko', id);
    const k = c.make(6);
    for (const m of ['reset', 'seen', 'trueCount']) assert.equal(typeof k[m], 'function', `${id}.${m}`);
    assert.equal(typeof k.running, 'number');
    assert.equal(k.balanced, c.balanced);
    assert.ok(k instanceof TagCounter);
  }
});

test('tag tables match the published systems', () => {
  const tagsOf = (id) => RANKS.map((r) => COUNTERS[id].make().tag(makeCard(r, 'S')));
  //                               A   2    3  4  5    6  7    8  9     10  J   Q   K
  assert.deepEqual(tagsOf('hilo'), [-1, 1, 1, 1, 1, 1, 0, 0, 0, -1, -1, -1, -1]);
  assert.deepEqual(tagsOf('ko'), [-1, 1, 1, 1, 1, 1, 1, 0, 0, -1, -1, -1, -1]);
  assert.deepEqual(tagsOf('omega2'), [0, 1, 1, 2, 2, 2, 1, 0, -1, -2, -2, -2, -2]);
  assert.deepEqual(tagsOf('zen'), [-1, 1, 1, 2, 2, 2, 1, 0, 0, -2, -2, -2, -2]);
  assert.deepEqual(tagsOf('wongHalves'), [-1, 0.5, 1, 1, 1.5, 1, 0.5, 0, -0.5, -1, -1, -1, -1]);
  for (const r of RANKS) assert.equal(new HiLoCounter().tag(makeCard(r, 'H')), hiLoTag(makeCard(r, 'H')));
  assert.equal(TAGS.hilo.T, -1);
});

test('balanced counts return to zero over a full shoe; KO ends at IRC + 4 x decks', () => {
  for (const decks of [1, 2, 6, 8]) {
    for (const [id, sys] of Object.entries(COUNTERS)) {
      const d = new LocalDeck(decks, 7 + decks), c = sys.make(decks);
      const irc = c.running;
      for (let i = 0; i < 52 * decks; i++) c.seen(d.draw());
      if (sys.balanced) {
        assert.equal(irc, 0, `${id} ${decks}D irc`);
        assert.equal(c.running, 0, `${id} ${decks}D`);
      } else {
        assert.equal(irc, 4 - 4 * decks, `${id} ${decks}D irc`);
        assert.equal(c.running, irc + 4 * decks, `${id} ${decks}D end`);
        assert.equal(c.running, 4);
      }
    }
  }
});

test('true count: balanced divides by decks remaining (min 0.5); KO returns the running count', () => {
  const deck = { remaining: 156 }; // 3 decks left
  const hl = COUNTERS.hilo.make(6);
  hl.running = 6;
  assert.equal(hl.trueCount(deck), 2);
  assert.equal(hl.trueCount({ remaining: 10 }), 12); // floored at 0.5 decks
  const ko = COUNTERS.ko.make(6);
  assert.equal(ko.running, -20);
  assert.equal(ko.trueCount(deck), -20);
  assert.equal(ko.keyCount, -4);
  assert.equal(ko.pivot, 4);
  assert.equal(new KOCounter(1).keyCount, 2);
  assert.equal(new KOCounter(2).keyCount, 1);
  assert.equal(new KOCounter(8).keyCount, -6);
  ko.reset(2);
  assert.equal(ko.running, -4);
  ko.running = 3;
  ko.reset(); // remembers the last deck count
  assert.equal(ko.running, -4);
});

test('HiLoCounter stays backwards compatible', () => {
  const c = new HiLoCounter();
  c.seen(makeCard('5', 'S')); c.seen(makeCard('K', 'S')); c.seen(makeCard('2', 'S'));
  assert.equal(c.running, 1);
  c.reset();
  assert.equal(c.running, 0);
  assert.equal(c.decksRemaining({ remaining: 104 }), 2);
});

/* ---------------- Insurance decisions ---------------- */

test('insurance decisions per play strategy', () => {
  const base = ctx(['0S', '7H'], 'AD', { legal: [], phase: 'insurance' });
  for (const id of ['basic', 'mimic', 'neverBust']) {
    assert.equal(insuranceDecision(id, { ...base, trueCount: 10 }), false, id);
  }
  assert.equal(insuranceDecision('hilo', { ...base, trueCount: 2.99 }), false);
  assert.equal(insuranceDecision('hilo', { ...base, trueCount: 3 }), true);
  assert.equal(insuranceDecision('hilo', { ...base }), false); // no count -> 0
  assert.equal(insuranceDecision('random', { ...base, rng: () => 0.49 }), true);
  assert.equal(insuranceDecision('random', { ...base, rng: () => 0.5 }), false);
  assert.equal(insuranceDecision('nope', base), false);
});

/* ---------------- Simulator ---------------- */

test('simulate: new statistics fields', () => {
  const rules = PRESETS['Vegas Strip — 6D S17 DAS LS 3:2'];
  const r = simulate({ rules, hands: 50000, play: 'basic', seed: 3 });
  assert.equal(r.counter, 'hilo');
  const se = (r.sdPerHand / (r.avgBet * Math.sqrt(r.hands))) * 100;
  assert.ok(Math.abs(r.seEdgePct - se) < 1e-12);
  assert.ok(r.seEdgePct > 0.4 && r.seEdgePct < 0.6, `SE ${r.seEdgePct}`); // ≈ 1.15/sqrt(50k)
  assert.ok(Math.abs(r.ci95[0] - (r.edgePct - 1.96 * r.seEdgePct)) < 1e-12);
  assert.ok(Math.abs(r.ci95[1] - (r.edgePct + 1.96 * r.seEdgePct)) < 1e-12);
  assert.equal(r.n0, r.evPerHand > 0 ? (r.sdPerHand / r.evPerHand) ** 2 : Infinity);
  assert.equal(r.insuranceTaken, 0);
  assert.ok(r.insuranceOffered > 50000 / 13 * 0.9 && r.insuranceOffered < 50000 / 13 * 1.1);
  const mimic = simulate({ rules, hands: 20000, play: 'mimic', seed: 3 });
  assert.equal(mimic.n0, Infinity);
  const rnd = simulate({ rules, hands: 20000, play: 'random', seed: 3 });
  const share = rnd.insuranceTaken / rnd.insuranceOffered;
  assert.ok(share > 0.4 && share < 0.6, `random insures ${share}`);
  assert.throws(() => simulate({ rules, hands: 10, counter: 'nope' }), /Unknown counter/);
});

test('simulate: a strategy that never insures is unaffected by the insurance rule', () => {
  const rules = PRESETS['Vegas Strip — 6D S17 DAS LS 3:2'];
  const on = simulate({ rules, hands: 50000, play: 'basic', seed: 11 });
  const off = simulate({ rules: { ...rules, insurance: false }, hands: 50000, play: 'basic', seed: 11 });
  assert.equal(on.net, off.net);
  assert.equal(off.insuranceOffered, 0);
});

test('simulate: every counter drives the hilo strategy and spread', () => {
  const rules = PRESETS['Vegas Strip — 6D S17 DAS LS 3:2'];
  for (const counter of Object.keys(COUNTERS)) {
    const r = simulate({ rules, hands: 30000, play: 'hilo', bet: 'hiloSpread', counter, seed: 5 });
    assert.equal(r.counter, counter);
    assert.ok(Number.isFinite(r.edgePct) && r.avgBet >= 1, counter);
  }
  const hl = simulate({ rules, hands: 100000, play: 'hilo', bet: 'flat', seed: 5 });
  assert.ok(hl.insuranceTaken > 0 && hl.insuranceTaken < hl.insuranceOffered);
});

test('simulation check: insurance off the top costs ≈ 7.4% of the insurance bet (6 decks)', () => {
  // Published: 6D insurance house edge ≈ 7.4% (P(ten under an Ace) = 96/311 → EV = 3p − 1 = −0.0740).
  // SD per insurance bet ≈ 1.39, so ~23k bets give SE ≈ 0.9%; tolerance 3% > 3 SE.
  PLAY_STRATEGIES.__alwaysInsure = { label: 'test', fn: basicStrategy, insurance: () => true };
  try {
    const rules = PRESETS['Vegas Strip — 6D S17 DAS LS 3:2'];
    const r = simulate({ rules, hands: 300000, play: '__alwaysInsure', seed: 21 });
    const evPerInsUnit = r.insuranceNet / (r.insuranceTaken * 0.5);
    assert.equal(r.insuranceTaken, r.insuranceOffered);
    assert.ok(Math.abs(evPerInsUnit - -0.074) < 0.03, `insurance EV ${evPerInsUnit}`);
  } finally {
    delete PLAY_STRATEGIES.__alwaysInsure;
  }
});

/* ---------------- Math sign-off fixes (docs/reviews/2026-12-01-math-signoff.md) ---------------- */

test('hilo: hard-total indices never override a basic-strategy split', () => {
  assert.equal(hiLoStrategy(ctx(['8S', '8H'], '0D', { trueCount: 2 })), 'split'); // not "16 v 10 stand"
  assert.equal(hiLoStrategy(ctx(['8S', '8H'], '0D', { trueCount: 0 })), 'split');
  assert.equal(hiLoStrategy(ctx(['6S', '6H'], '2D', { trueCount: 4 })), 'split'); // not "12 v 2 stand"
  assert.equal(hiLoStrategy(ctx(['6S', '6H'], '3D', { trueCount: 3 })), 'split'); // not "12 v 3 stand"
  for (const up of ['4D', '5D', '6D']) assert.equal(hiLoStrategy(ctx(['6S', '6H'], up, { trueCount: -5 })), 'split');
  // the same totals without a split still use the index
  const noSplit = ALL.filter((a) => a !== 'split' && a !== 'surrender');
  assert.equal(hiLoStrategy(ctx(['8S', '8H'], '0D', { trueCount: 2, legal: noSplit })), 'stand');
  assert.equal(hiLoStrategy(ctx(['6S', '6H'], '2D', { trueCount: 4, legal: noSplit })), 'stand');
  assert.equal(hiLoStrategy(ctx(['0S', '2H'], '2D', { trueCount: 4 })), 'stand'); // 10-2 v 2 at +4
  // 10-10 pair indices still split
  assert.equal(hiLoStrategy(ctx(['0S', 'KH'], '6D', { trueCount: 4 })), 'split');
  assert.equal(hiLoStrategy(ctx(['0S', 'KH'], '6D', { trueCount: 3 })), 'stand');
});

test('H17 basic strategy: surrender 8-8 vs A, else split; S17 splits', () => {
  const h17 = { rules: { ...BASE_RULES, h17: true } };
  assert.equal(basicStrategy(ctx(['8S', '8H'], 'AD', h17)), 'surrender');
  assert.equal(basicStrategy(ctx(['8S', '8H'], 'AD', { ...h17, legal: ['hit', 'stand', 'double', 'split'] })), 'split');
  assert.equal(basicStrategy(ctx(['8S', '8H'], 'AD')), 'split');
});

test('even money: basic and hilo decline at 3:2, take at 6:5; plain insurance unaffected by payout', () => {
  const bj = ctx(['AS', 'KH'], 'AD', { legal: [], phase: 'insurance' });
  const r65 = { ...BASE_RULES, bjPayout: 1.2 };
  assert.equal(insuranceDecision('basic', bj), false);
  assert.equal(insuranceDecision('basic', { ...bj, rules: r65 }), true);
  assert.equal(insuranceDecision('hilo', { ...bj, rules: r65, trueCount: -3 }), true);
  assert.equal(insuranceDecision('hilo', { ...bj, trueCount: 0 }), false);
  assert.equal(insuranceDecision('hilo', { ...bj, trueCount: 3 }), true);
  assert.equal(insuranceDecision('basic', ctx(['0S', '7H'], 'AD', { legal: [], rules: r65 })), false);
});

test('Hi-Lo-equivalent scale and KO ramp/index counts', () => {
  const scale = (id) => COUNTERS[id].make(6).hiloScale;
  assert.equal(scale('hilo'), 1);
  assert.equal(scale('wongHalves'), 1);
  assert.ok(Math.abs(scale('omega2') - 1.6) < 1e-12);
  assert.ok(Math.abs(scale('zen') - 1.7) < 1e-12);
  const deck = { remaining: 3 * 52 };
  const z = COUNTERS.zen.make(6);
  z.running = 17;
  assert.ok(Math.abs(z.indexCount(deck) - 17 / 3 / 1.7) < 1e-12);
  assert.equal(z.betCount(deck), z.indexCount(deck));
  const ko = COUNTERS.ko.make(6);
  assert.equal(ko.betCount(deck), 2 + (3 * (-20 + 4)) / 8); // RC -20 well below key
  ko.running = ko.keyCount;
  assert.equal(ko.betCount(deck), 2);
  ko.running = ko.pivot;
  assert.equal(ko.betCount(deck), 5);
  assert.equal(ko.indexCount(deck), 4); // pivot = +4 at any depth
  ko.running = -2;
  assert.equal(ko.indexCount(deck), 2); // (-2 - 4) / 3 + 4
});

test('simulate: SE uses the ratio (delta-method) estimator with spread bets', () => {
  const rules = PRESETS['Vegas Strip — 6D S17 DAS LS 3:2'];
  const r = simulate({ rules, hands: 50000, play: 'hilo', bet: 'hiloSpread', seed: 5 });
  const naive = (r.sdPerHand / (r.avgBet * Math.sqrt(r.hands))) * 100;
  assert.ok(r.seEdgePct > 0 && Math.abs(r.seEdgePct / naive - 1) < 0.05, `${r.seEdgePct} vs ${naive}`);
});
