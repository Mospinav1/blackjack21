import test from 'node:test';
import assert from 'node:assert/strict';
import { cardFromCode } from '../public/src/cards.js';
import { LocalDeck } from '../public/src/deck.js';
import { BASE_RULES, PRESETS } from '../public/src/rules.js';
import { basicStrategy, hiLoStrategy, HiLoCounter } from '../public/src/strategy.js';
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
