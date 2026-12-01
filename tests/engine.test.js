import test from 'node:test';
import assert from 'node:assert/strict';
import { cardFromCode, cardFromApi } from '../public/src/cards.js';
import { handTotal, isBlackjack } from '../public/src/hand.js';
import { StackedDeck, LocalDeck } from '../public/src/deck.js';
import { Game } from '../public/src/engine.js';
import { BASE_RULES } from '../public/src/rules.js';

const cards = (...codes) => codes.map(cardFromCode);
// Deal order: player, dealer-up, player, dealer-hole, then hits in order.
const game = (codes, rules = {}) => new Game({ ...BASE_RULES, ...rules }, new StackedDeck(codes));

test('card parsing from codes and API objects', () => {
  assert.deepEqual(cardFromCode('0H'), { rank: '10', suit: 'H', code: '0H' });
  assert.deepEqual(cardFromApi({ value: 'KING', suit: 'SPADES', code: 'KS' }), { rank: 'K', suit: 'S', code: 'KS' });
  assert.deepEqual(cardFromApi({ value: '10', suit: 'HEARTS', code: '0H' }).code, '0H');
});

test('hand totals: soft/hard aces', () => {
  assert.deepEqual(handTotal(cards('AS', '6H')), { total: 17, soft: true });
  assert.deepEqual(handTotal(cards('AS', '6H', '9C')), { total: 16, soft: false });
  assert.deepEqual(handTotal(cards('AS', 'AH', '9C')), { total: 21, soft: true });
  assert.deepEqual(handTotal(cards('KS', 'QH', '5C')), { total: 25, soft: false });
  assert.ok(isBlackjack(cards('AS', 'KD')));
  assert.ok(!isBlackjack(cards('5S', '6D', 'KD')));
});

test('player blackjack pays 3:2 immediately', () => {
  const g = game(['AS', '9H', 'KD', '7C']);
  const r = g.startRound(10);
  assert.equal(r.phase, 'done');
  assert.equal(r.hands[0].result, 'blackjack');
  assert.equal(r.net, 15);
});

test('6:5 payout', () => {
  const r = game(['AS', '9H', 'KD', '7C'], { bjPayout: 1.2 }).startRound(10);
  assert.equal(r.net, 12);
});

test('dealer blackjack beats player 20, pushes player blackjack', () => {
  let r = game(['KS', 'AH', 'QD', 'KC']).startRound(10);
  assert.equal(r.hands[0].result, 'dealer blackjack');
  assert.equal(r.net, -10);
  r = game(['AS', 'AH', 'QD', 'KC']).startRound(10);
  assert.equal(r.hands[0].result, 'push');
});

test('hit to bust; dealer does not draw when all hands bust', () => {
  const g = game(['KS', '6H', '6D', 'KC', '9C', '5S']);
  g.startRound(10);
  g.act('hit');
  const r = g.round;
  assert.equal(r.hands[0].result, 'bust');
  assert.equal(r.dealer.length, 2);
  assert.equal(r.net, -10);
});

test('double down doubles bet and takes exactly one card', () => {
  const g = game(['6S', '6H', '5D', 'KC', '9C', '9S']); // player 11 + 9 = 20; dealer 16 hits 9 = bust
  g.startRound(10);
  g.act('double');
  const r = g.round;
  assert.equal(r.hands[0].cards.length, 3);
  assert.equal(r.hands[0].bet, 20);
  assert.equal(r.hands[0].result, 'dealer bust');
  assert.equal(r.net, 20);
});

test('split creates two hands; split aces get one card each and 21 is not blackjack', () => {
  const g = game(['AS', '9H', 'AD', '8C', 'KC', 'KS']);
  g.startRound(10);
  assert.ok(g.legalActions().includes('split'));
  g.act('split');
  const r = g.round;
  assert.equal(r.hands.length, 2);
  assert.equal(r.phase, 'done');
  assert.equal(r.hands[0].result, 'win'); // 21 vs 17, paid 1:1 not 3:2
  assert.equal(r.net, 20);
});

test('no double after split when DAS is off', () => {
  const g = game(['8S', '9H', '8D', '7C', '3C', '3S'], { das: false });
  g.startRound(10);
  g.act('split');
  assert.ok(!g.legalActions().includes('double'));
});

test('late surrender returns half the bet', () => {
  const g = game(['KS', '0H', '6D', '7C']);
  g.startRound(10);
  g.act('surrender');
  assert.equal(g.round.net, -5);
});

test('dealer H17 vs S17', () => {
  // dealer A,6 = soft 17; next card 2
  const s17 = game(['KS', 'AH', '8D', '6C', '2C']);
  s17.startRound(10); s17.act('stand');
  assert.equal(s17.round.dealer.length, 2);
  const h17 = game(['KS', 'AH', '8D', '6C', '2C'], { h17: true });
  h17.startRound(10); h17.act('stand');
  assert.equal(h17.round.dealer.length, 3);
  assert.equal(h17.round.hands[0].result, 'lose'); // 18 vs 19
});

test('illegal actions throw', () => {
  const g = game(['KS', '9H', '7D', '7C', '2C']);
  g.startRound(10);
  assert.throws(() => g.act('split'));
});

test('local deck: full shoe composition and seeded reproducibility', () => {
  const a = new LocalDeck(6, 123), b = new LocalDeck(6, 123);
  assert.equal(a.total, 312);
  const codes = (d) => Array.from({ length: 312 }, () => d.draw().code);
  const ca = codes(a);
  assert.deepEqual(ca, codes(b));
  const counts = {};
  for (const c of ca) counts[c] = (counts[c] ?? 0) + 1;
  assert.equal(Object.keys(counts).length, 52);
  assert.ok(Object.values(counts).every((n) => n === 6));
});
