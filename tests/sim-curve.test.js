// From qa-tester (D1): the bankroll curve must include the true low and end at the final hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../public/src/sim.js';
import { PRESETS } from '../public/src/rules.js';

const rules = PRESETS['Vegas Strip — 6D S17 DAS LS 3:2'];
const cfg = { rules, seed: 42, play: 'hilo', bet: 'hiloSpread' };

test('D1: bankroll curve includes the minimum point', () => {
  const r = simulate({ ...cfg, hands: 20000 });
  const trueLow = simulate({ ...cfg, hands: 3736 }).net; // known low of this run (-112.5); rounds don't depend on total hands
  const ys = r.curve.map((p) => p[1]);
  assert.ok(r.curve.length <= 1001);
  assert.ok(Math.min(...ys) <= trueLow, `curve low ${Math.min(...ys)} misses the real low ${trueLow}`);
});

test('D1: bankroll curve ends at the final hand and final profit', () => {
  const r = simulate({ ...cfg, hands: 1234 });
  assert.deepEqual(r.curve.at(-1), [1234, r.net]);
  for (let i = 1; i < r.curve.length; i++) assert.ok(r.curve[i][0] > r.curve[i - 1][0], 'x strictly increasing');
});
