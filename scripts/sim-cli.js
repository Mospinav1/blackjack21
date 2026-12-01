#!/usr/bin/env node
// Run simulations from the terminal.
//   node scripts/sim-cli.js                       → comparison suite
//   node scripts/sim-cli.js --play hilo --bet hiloSpread --hands 2000000 --preset "Deep penetration"
//   node scripts/sim-cli.js --play hilo --bet hiloSpread --counter omega2
import { simulate } from '../public/src/sim.js';
import { PRESETS, DEFAULT_PRESET, describeRules } from '../public/src/rules.js';
import { PLAY_STRATEGIES, BET_STRATEGIES, COUNTERS } from '../public/src/strategy.js';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const presetName = Object.keys(PRESETS).find((k) => k.toLowerCase().startsWith((args.preset ?? DEFAULT_PRESET).toLowerCase()));
if (!presetName) { console.error('Unknown preset. Options:\n  ' + Object.keys(PRESETS).join('\n  ')); process.exit(1); }
const rules = PRESETS[presetName];
const hands = Number(args.hands ?? 500000);
const seed = Number(args.seed ?? 42);
const counter = args.counter ?? 'hilo';
if (!COUNTERS[counter]) { console.error('Unknown counter. Options: ' + Object.keys(COUNTERS).join(', ')); process.exit(1); }

const jobs = args.play || args.bet
  ? [[args.play ?? 'basic', args.bet ?? 'flat']]
  : [['random', 'flat'], ['neverBust', 'flat'], ['mimic', 'flat'], ['basic', 'flat'], ['basic', 'martingale'],
     ['basic', 'paroli'], ['hilo', 'flat'], ['hilo', 'hiloSpread']];

console.log(`${presetName}\n${describeRules(rules)}\n${hands.toLocaleString()} hands per run, seed ${seed}, counter ${COUNTERS[counter].label}\n`);
const rows = jobs.map(([play, bet]) => {
  if (!PLAY_STRATEGIES[play] || !BET_STRATEGIES[bet]) throw new Error(`Unknown strategy ${play}/${bet}`);
  const r = simulate({ rules, hands, play, bet, seed, counter });
  return {
    play: PLAY_STRATEGIES[play].label,
    bet: BET_STRATEGIES[bet].label,
    'edge %': r.edgePct.toFixed(3),
    'SE %': r.seEdgePct.toFixed(3),
    '95% CI': `${r.ci95[0].toFixed(2)} … ${r.ci95[1].toFixed(2)}`,
    'avg bet': r.avgBet.toFixed(2),
    'sd/hand': r.sdPerHand.toFixed(3),
    'N0': Number.isFinite(r.n0) ? Math.round(r.n0) : 'n/a',
    'max DD (u)': Math.round(r.maxDrawdown),
    'ins. taken': r.insuranceTaken,
    'sec': (r.ms / 1000).toFixed(1),
  };
});
console.table(rows);
