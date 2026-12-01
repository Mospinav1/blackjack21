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

test('dealer blackjack beats player 20, pushes player blackjack (insurance off)', () => {
  let r = game(['KS', 'AH', 'QD', 'KC'], { insurance: false }).startRound(10);
  assert.equal(r.hands[0].result, 'dealer blackjack');
  assert.equal(r.net, -10);
  r = game(['AS', 'AH', 'QD', 'KC'], { insurance: false }).startRound(10);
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
  // dealer A,6 = soft 17; next card 2 (insurance off so the round goes straight to the player)
  const s17 = game(['KS', 'AH', '8D', '6C', '2C'], { insurance: false });
  s17.startRound(10); s17.act('stand');
  assert.equal(s17.round.dealer.length, 2);
  const h17 = game(['KS', 'AH', '8D', '6C', '2C'], { h17: true, insurance: false });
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

/* ---------------- Insurance / even money ---------------- */

test('insurance is offered before the peek when the dealer shows an Ace', () => {
  const g = game(['KS', 'AH', 'QD', 'KC']); // player 20, dealer A + K = blackjack
  const r = g.startRound(10);
  assert.equal(r.phase, 'insurance');
  assert.equal(r.holeRevealed, false);
  assert.deepEqual(r.insurance, { offered: true, taken: false, evenMoney: false, bet: 0, net: 0 });
  assert.deepEqual(g.legalActions(), []);
  assert.throws(() => g.act('stand'), /Illegal action/);
  assert.throws(() => g.startRound(10), /in progress/);
  assert.equal(g.context().phase, 'insurance');
});

test('insurance taken, dealer blackjack: 2:1 on half bet offsets the main loss', () => {
  const g = game(['KS', 'AH', 'QD', 'KC']);
  g.startRound(10);
  const r = g.resolveInsurance(true);
  assert.equal(r.phase, 'done');
  assert.equal(r.hands[0].result, 'dealer blackjack');
  assert.equal(r.hands[0].net, -10);
  assert.deepEqual(r.insurance, { offered: true, taken: true, evenMoney: false, bet: 5, net: 10 });
  assert.equal(r.net, 0);
});

test('insurance declined, dealer blackjack: lose the main bet only', () => {
  const g = game(['KS', 'AH', 'QD', 'KC']);
  g.startRound(10);
  const r = g.resolveInsurance(false);
  assert.equal(r.phase, 'done');
  assert.deepEqual(r.insurance, { offered: true, taken: false, evenMoney: false, bet: 0, net: 0 });
  assert.equal(r.net, -10);
});

test('insurance taken, no dealer blackjack: insurance lost, play continues', () => {
  const g = game(['KS', 'AH', 'QD', '7C']); // player 20 vs dealer A,7 = soft 18
  g.startRound(10);
  const r = g.resolveInsurance(true);
  assert.equal(r.phase, 'player');
  assert.equal(r.holeRevealed, false);
  assert.ok(g.legalActions().includes('stand'));
  g.act('stand');
  assert.equal(r.hands[0].result, 'win');
  assert.deepEqual(r.insurance, { offered: true, taken: true, evenMoney: false, bet: 5, net: -5 });
  assert.equal(r.net, 5); // +10 - 5
});

test('insurance declined, no dealer blackjack: identical to insurance off', () => {
  const on = game(['KS', 'AH', 'QD', '7C', '5C']);
  on.startRound(10);
  on.resolveInsurance(false);
  on.act('stand');
  const off = game(['KS', 'AH', 'QD', '7C', '5C'], { insurance: false });
  assert.equal(off.startRound(10).phase, 'player');
  off.act('stand');
  assert.equal(on.round.net, 10);
  assert.equal(off.round.net, on.round.net);
  assert.deepEqual(off.round.insurance, { offered: false, taken: false, evenMoney: false, bet: 0, net: 0 });
});

test('even money: insurance with a player blackjack nets exactly +1x bet either way (3:2)', () => {
  // dealer has blackjack: main hand pushes (0), insurance pays +10
  let g = game(['AS', 'AH', 'KD', 'KC']);
  g.startRound(10);
  let r = g.resolveInsurance(true);
  assert.equal(r.hands[0].result, 'push');
  assert.equal(r.net, 10);
  // dealer has no blackjack: blackjack pays +15, insurance loses 5
  g = game(['AS', 'AH', 'KD', '9C']);
  g.startRound(10);
  r = g.resolveInsurance(true);
  assert.equal(r.phase, 'done');
  assert.equal(r.hands[0].result, 'blackjack');
  assert.equal(r.net, 10);
  // declining: +15 or 0
  g = game(['AS', 'AH', 'KD', '9C']);
  g.startRound(10);
  assert.equal(g.resolveInsurance(false).net, 15);
  g = game(['AS', 'AH', 'KD', 'KC']);
  g.startRound(10);
  assert.equal(g.resolveInsurance(false).net, 0);
});

test('even money pays exactly +1x at any payout (6:5 included); declining at 6:5 pays 1.2x or pushes', () => {
  let g = game(['AS', 'AH', 'KD', '9C'], { bjPayout: 1.2 });
  g.startRound(10);
  let r = g.resolveInsurance(true);
  assert.equal(r.phase, 'done');
  assert.equal(r.net, 10);
  assert.equal(r.hands[0].result, 'blackjack');
  assert.equal(r.insurance.evenMoney, true);
  assert.equal(r.insurance.net + r.hands[0].net, r.net); // decomposition stays consistent
  g = game(['AS', 'AH', 'KD', 'KC'], { bjPayout: 1.2 });
  g.startRound(10);
  r = g.resolveInsurance(true);
  assert.equal(r.net, 10);
  assert.equal(r.hands[0].result, 'push');
  g = game(['AS', 'AH', 'KD', '9C'], { bjPayout: 1.2 });
  g.startRound(10);
  assert.equal(g.resolveInsurance(false).net, 12);
  // at 3:2 even money decomposes exactly like insurance: stake 5, -5 here
  g = game(['AS', 'AH', 'KD', '9C']);
  g.startRound(10);
  r = g.resolveInsurance(true);
  assert.deepEqual(r.insurance, { offered: true, taken: true, evenMoney: true, bet: 5, net: -5 });
});

test('insurance is based on the initial bet and still counts after a split', () => {
  const g = game(['8S', 'AH', '8D', '9C', '2C', '3S', 'KH', 'KD']); // dealer A,9 = 20
  g.startRound(10);
  g.resolveInsurance(true);
  g.act('split');
  g.act('stand'); // 8,2 = 10 ... stand (legal)
  g.act('stand'); // 8,3 = 11
  const r = g.round;
  assert.equal(r.hands.length, 2);
  assert.equal(r.insurance.bet, 5);
  assert.equal(r.net, -10 - 10 - 5);
});

test('insurance off with an Ace up, and non-Ace upcards, skip the insurance phase', () => {
  let r = game(['KS', 'AH', 'QD', 'KC'], { insurance: false }).startRound(10);
  assert.equal(r.phase, 'done');
  assert.equal(r.insurance.offered, false);
  assert.equal(r.net, -10);
  r = game(['KS', '0H', 'QD', 'AC']).startRound(10); // ten up, dealer blackjack: no insurance offered
  assert.equal(r.phase, 'done');
  assert.equal(r.insurance.offered, false);
  assert.equal(r.net, -10);
  r = game(['KS', '9H', 'QD', '7C']).startRound(10);
  assert.equal(r.phase, 'player');
  assert.equal(r.insurance.offered, false);
  // a rules object without the field (pre-v0.2 config) behaves as insurance off
  const { insurance, ...legacy } = BASE_RULES;
  r = new Game(legacy, new StackedDeck(['KS', 'AH', 'QD', 'KC'])).startRound(10);
  assert.equal(r.phase, 'done');
});

test('resolveInsurance outside the insurance phase throws', () => {
  const g = game(['KS', '9H', 'QD', '7C']);
  assert.throws(() => g.resolveInsurance(true), /No insurance/);
  g.startRound(10);
  assert.throws(() => g.resolveInsurance(true), /No insurance/);
});

test('hole card is counted only after insurance and peek', () => {
  const seen = [];
  const g = new Game({ ...BASE_RULES }, new StackedDeck(['KS', 'AH', 'QD', 'KC']), { onCardSeen: (c) => seen.push(c.code) });
  g.startRound(10);
  assert.deepEqual(seen, ['KS', 'AH', 'QD']);
  g.resolveInsurance(false);
  assert.deepEqual(seen, ['KS', 'AH', 'QD', 'KC']);
});
