// DOM only. Talks to the engine through Game, the strategy registries and the deck classes.
import { handTotal, isBlackjack } from './hand.js';
import { ApiDeck, LocalDeck } from './deck.js';
import { Game } from './engine.js';
import { PRESETS, DEFAULT_PRESET, describeRules } from './rules.js';
import { COUNTERS, basicStrategy, hiLoStrategy, insuranceDecision, PLAY_STRATEGIES, BET_STRATEGIES } from './strategy.js';
import { cardEl } from './cardview.js';
import { initDrill } from './drill.js';
import { renderChart, curvePoints, fmtUnits, SERIES } from './chart.js';

const $ = (s) => document.querySelector(s);
const money = (n) => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString(undefined, { maximumFractionDigits: 2 });
const signedMoney = (n) => (n > 0 ? '+' : '') + money(n);
const MINUS = '−';
const signed = (v, digits) => (v > 0 ? '+' : v < 0 ? MINUS : '') + Math.abs(v).toFixed(digits);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked: ignore */ } },
};

const savedCount = store.get('countSystem', 'hilo');
const state = {
  rules: null,
  deck: null,
  game: null,
  countId: COUNTERS[savedCount] ? savedCount : 'hilo',
  counter: null,
  seen: [],        // cards seen in this shoe, so a system switch can recompute the count (spec E2)
  bankroll: Number(store.get('bankroll', 1000)) || 0,
  decisions: 0,
  correct: 0,
  busy: false,
  settled: true,
};

/* ---------------- setup ---------------- */

function fillSelect(sel, entries, value) {
  sel.innerHTML = '';
  for (const [v, label] of entries) sel.add(new Option(label, v));
  if (value != null && entries.some(([v]) => v === value)) sel.value = value;
}

const counterEntries = Object.entries(COUNTERS).map(([k, v]) => [k, `${v.label} (level ${v.level})`]);
fillSelect($('#preset'), Object.keys(PRESETS).map((k) => [k, k]), store.get('preset', DEFAULT_PRESET));
fillSelect($('#countSystem'), counterEntries, state.countId);
fillSelect($('#simPreset'), Object.keys(PRESETS).map((k) => [k, k]), DEFAULT_PRESET);
fillSelect($('#simPlay'), Object.entries(PLAY_STRATEGIES).map(([k, v]) => [k, v.label]), 'basic');
fillSelect($('#simBet'), Object.entries(BET_STRATEGIES).map(([k, v]) => [k, v.label]), 'flat');
fillSelect($('#simCounter'), counterEntries, state.countId);
$('#deckSource').value = store.get('deckSource', 'api') === 'local' ? 'local' : 'api';
$('#showHints').checked = !!store.get('showHints', true);
$('#showCount').checked = !!store.get('showCount', false);
$('#insuranceOn').checked = !!store.get('insurance', true);

const drill = initDrill({ store, initialSystem: state.countId });

function setStatus(t) { $('#status').textContent = t; }

async function shuffleInto(deck) {
  try {
    await deck.shuffle();
    return deck;
  } catch (err) {
    const fallback = new LocalDeck(state.rules.decks);
    setStatus(`Deck API unavailable (${err.message}). Using a local shuffle instead.`);
    return fallback;
  }
}

function makeGame() {
  state.game = new Game(state.rules, state.deck, { onCardSeen: (c) => { state.seen.push(c); state.counter.seen(c); } });
}
function resetCount() {
  state.seen = [];
  state.counter = COUNTERS[state.countId].make(state.rules.decks);
}

async function newShoe() {
  state.rules = { ...PRESETS[$('#preset').value], insurance: $('#insuranceOn').checked };
  $('#rulesLine').textContent = describeRules(state.rules);
  setStatus('Shuffling a new shoe…');
  const useApi = $('#deckSource').value === 'api';
  state.deck = useApi ? await shuffleInto(new ApiDeck(state.rules.decks)) : new LocalDeck(state.rules.decks);
  if (state.deck.source === 'api') setStatus(`New ${state.rules.decks}-deck shoe shuffled by deckofcardsapi.com (deck ${state.deck.deckId}).`);
  else if (!useApi) setStatus(`New ${state.rules.decks}-deck shoe shuffled locally.`);
  resetCount();
  makeGame();
  state.settled = true;
}

/* ---------------- play ---------------- */

async function deal() {
  if (state.busy) return;
  const r = state.game?.round;
  if (!state.game || (r && r.phase !== 'done')) return;
  const bet = Math.floor(Number($('#bet').value));
  if (!(bet > 0)) { $('#message').textContent = 'Enter a bet of at least $1 (play money).'; return; }
  state.busy = true;
  try {
    if (state.pendingShoe) { state.pendingShoe = false; await newShoe(); }
    if (state.game.needsShuffle()) {
      $('#message').textContent = 'Shuffling…';
      const before = state.deck;
      state.deck = await shuffleInto(before);
      resetCount();
      if (state.deck !== before) makeGame();
      else state.game.deck = state.deck;
      if (state.deck.source === 'api') setStatus(`Reshuffled: new shoe from deckofcardsapi.com (deck ${state.deck.deckId}).`);
      else setStatus('Reshuffled: new shoe. The count starts again.');
    }
    state.game.startRound(bet);
    state.settled = false;
    $('#feedback').textContent = '';
    settleIfDone();
  } finally {
    state.busy = false;
    render();
  }
}

const counting = () => $('#showCount').checked;
const hiloCoach = () => counting() && state.countId === 'hilo';

function trueCountNow() { return state.deck ? state.counter.trueCount(state.deck) : 0; }
// Strategies (index plays, insurance) take the Hi-Lo-scale index count; trueCount() is for display only.
function indexCountNow() { return state.deck ? (state.counter.indexCount?.(state.deck) ?? state.counter.trueCount(state.deck)) : 0; }
function strategyContext() { return state.game.context({ trueCount: indexCountNow() }); }

function grade(ok, text) {
  state.decisions++;
  if (ok) state.correct++;
  const fb = $('#feedback');
  fb.textContent = (ok ? '✔ ' : '✘ ') + text;
  fb.className = 'feedback ' + (ok ? 'good' : 'bad');
}

function act(action) {
  const g = state.game;
  if (state.busy || !g || !g.legalActions().includes(action)) return;
  const ctx = strategyContext();
  const best = basicStrategy(ctx);
  // With the Hi-Lo count shown, the index play is accepted as correct too.
  const dev = hiloCoach() ? hiLoStrategy(ctx) : best;
  if (action === best) grade(true, `${cap(action)} matches basic strategy.`);
  else if (action === dev) grade(true, `${cap(action)} matches the Hi-Lo index play at TC ${signed(ctx.trueCount, 1)} (basic strategy says ${cap(best)}).`);
  else grade(false, `Basic strategy says ${cap(best)} here (you chose ${cap(action)}).`);
  g.act(action);
  settleIfDone();
  render();
}

function insuranceCost() { return state.game.round.initialBet / 2; }
function canAffordInsurance() {
  const r = state.game.round;
  if (isEvenMoneyRound(r)) return true; // even money costs nothing extra: it pays 1:1 at once
  return state.bankroll - r.initialBet >= r.initialBet / 2;
}

function insure(take) {
  const g = state.game;
  const r = g?.round;
  if (state.busy || !r || r.phase !== 'insurance') return;
  if (take && !canAffordInsurance()) return;
  const ctx = strategyContext();
  const basic = insuranceDecision('basic', ctx);
  const hilo = hiloCoach() ? insuranceDecision('hilo', ctx) : basic;
  const even = isEvenMoneyRound(g.round);
  const word = (t) => (even ? (t ? 'Taking even money' : 'Declining even money') : (t ? 'Taking insurance' : 'Declining insurance'));
  if (take === basic) grade(true, `${word(take)} matches basic strategy.`);
  else if (take === hilo) grade(true, `${word(take)} matches the Hi-Lo index (take at TC \u2265 +3; TC now ${signed(ctx.trueCount, 1)}).`);
  else grade(false, `Basic strategy says ${insuranceAdvice(basic, even)}. ${insuranceReason(basic, even, g.rules)}`);
  g.resolveInsurance(take);
  settleIfDone();
  render();
}

const insuranceAdvice = (take, even) => (even ? (take ? 'Take even money' : 'No thanks (keep the blackjack)') : (take ? 'Take insurance' : 'No insurance'));
function insuranceReason(take, even, rules) {
  const payout = rules.bjPayout === 1.5 ? '3:2' : rules.bjPayout === 1.2 ? '6:5' : `${rules.bjPayout}:1`;
  if (!even) return 'Insurance is a side bet with a house edge; basic strategy never takes it.';
  return take
    ? `At ${payout}, even money (1:1 now) is worth more on average than keeping the blackjack.`
    : `At ${payout}, keeping the blackjack is worth more on average than even money (1:1).`;
}

function settleIfDone() {
  const r = state.game.round;
  if (r && r.phase === 'done' && !state.settled) {
    state.bankroll += r.net; // includes the insurance result
    state.settled = true;
    store.set('bankroll', state.bankroll);
  }
}

const cap = (s) => s[0].toUpperCase() + s.slice(1);

/* ---------------- render ---------------- */

function totalText(cards) {
  const { total, soft } = handTotal(cards);
  return soft && total < 21 ? `${total - 10} / ${total}` : String(total);
}

const RESULT_CLASS = { win: 'res-win', blackjack: 'res-win', 'dealer bust': 'res-win', lose: 'res-lose', bust: 'res-lose', 'dealer blackjack': 'res-lose', surrender: 'res-lose', push: 'res-push' };
const fmtRunning = (v) => (v > 0 ? '+' : v < 0 ? MINUS : '') + (Number.isInteger(v) ? Math.abs(v) : Math.abs(v).toFixed(1));

function insuranceSummary(r) {
  const ins = r.insurance;
  if (!ins?.offered) return '';
  if (r.phase === 'insurance') return '';
  if (ins.taken && ins.evenMoney) return `Even money taken: paid ${signedMoney(r.initialBet)} (1:1), whatever the dealer held.`;
  if (!ins.taken) return `${isEvenMoneyRound(r) ? 'Even money' : 'Insurance'} declined.`;
  if (ins.net > 0) return `Insurance won ${signedMoney(ins.net)} (dealer blackjack, paid 2:1).`;
  return `Insurance lost ${money(-ins.net)} (no dealer blackjack)${r.phase === 'done' ? '.' : '. Play on.'}`;
}
/** Player blackjack facing an Ace: the insurance offer is "even money" (pays 1:1 at any blackjack payout). */
function isEvenMoneyRound(r) {
  if (r.insurance?.evenMoney) return true;
  return r.hands.length === 1 && !r.hands[0].fromSplit && isBlackjack(r.hands[0].cards);
}

function render() {
  const g = state.game;
  const r = g?.round;
  document.body.classList.toggle('show-count', counting());

  // dealer
  const dc = $('#dealerCards');
  dc.innerHTML = '';
  if (r) {
    r.dealer.forEach((c, i) => dc.append(cardEl(c, i === 1 && !r.holeRevealed)));
    $('#dealerTotal').textContent = r.holeRevealed ? totalText(r.dealer) : totalText([r.dealer[0]]);
  } else $('#dealerTotal').textContent = '';

  // player hands
  const ph = $('#playerHands');
  ph.innerHTML = '';
  if (r) {
    r.hands.forEach((h, i) => {
      const box = document.createElement('div');
      box.className = 'hand' + (r.phase === 'player' && i === r.active ? ' active' : '');
      const cards = document.createElement('div');
      cards.className = 'cards';
      h.cards.forEach((c) => cards.append(cardEl(c)));
      const meta = document.createElement('div');
      meta.className = 'hand-meta';
      meta.innerHTML = `<span class="total">${totalText(h.cards)}</span><span>Bet ${money(h.bet)}</span>`;
      if (h.result) {
        const s = document.createElement('span');
        s.className = RESULT_CLASS[h.result] ?? '';
        s.textContent = `${cap(h.result)} ${h.net > 0 ? '+' : ''}${money(h.net)}`;
        meta.append(s);
      }
      box.append(cards, meta);
      ph.append(box);
    });
  }

  // message + round summary
  const msg = $('#message');
  if (r?.phase === 'done') msg.textContent = r.net > 0 ? `You win ${money(r.net)} (play money)!` : r.net < 0 ? `You lose ${money(-r.net)}.` : 'Push: no money won or lost.';
  else if (r?.phase === 'player') msg.textContent = r.hands.length > 1 ? `Playing hand ${r.active + 1} of ${r.hands.length}` : 'Your move.';
  else if (r?.phase === 'insurance') msg.textContent = 'Dealer shows an Ace. Insurance?';
  $('#roundSummary').textContent = r ? insuranceSummary(r) : '';

  // insurance prompt
  const insPhase = r?.phase === 'insurance';
  $('#insurancePrompt').hidden = !insPhase;
  if (insPhase) {
    const even = isEvenMoneyRound(r);
    const afford = canAffordInsurance();
    $('#insYes').firstChild.textContent = even ? `Even money (+${money(r.initialBet)}) ` : `Insurance (costs ${money(insuranceCost())}) `;
    $('#insNo').firstChild.textContent = even ? 'No thanks ' : 'No insurance ';
    $('#insYes').disabled = state.busy || !afford;
    $('#insNo').disabled = state.busy;
    $('#insReason').textContent = afford
      ? (even ? 'Even money pays 1:1 on your blackjack now, whatever the dealer holds. Declining keeps the blackjack payout, which pushes if the dealer has blackjack.' : 'Insurance is a side bet that pays 2:1 if the dealer has blackjack.')
      : `Not enough play money for insurance (${money(insuranceCost())} on top of your ${money(r.initialBet)} bet). You can only decline.`;
  }

  // controls
  const legal = g ? g.legalActions() : [];
  document.querySelectorAll('[data-action]').forEach((b) => { b.disabled = state.busy || !legal.includes(b.dataset.action); });
  $('#deal').disabled = state.busy || !g || (r && r.phase !== 'done');
  $('#bet').disabled = $('#deal').disabled;

  // hint
  const hint = $('#hint');
  hint.textContent = '';
  if ($('#showHints').checked && g && (r?.phase === 'player' || insPhase)) {
    const ctx = strategyContext();
    let text;
    if (insPhase) {
      const even = isEvenMoneyRound(r);
      const basic = insuranceDecision('basic', ctx);
      text = `Hint: basic strategy says ${insuranceAdvice(basic, even)}. ${insuranceReason(basic, even, g.rules)}`;
      if (hiloCoach()) {
        const take = insuranceDecision('hilo', ctx);
        text += ` Hi-Lo index: take insurance at TC \u2265 +3; TC now ${signed(ctx.trueCount, 1)}, so ${take ? 'take it' : 'decline'}.`;
      }
    } else {
      const basic = basicStrategy(ctx);
      text = `Hint: basic strategy says ${cap(basic)}.`;
      if (hiloCoach()) {
        const dev = hiLoStrategy(ctx);
        if (dev !== basic) text += ` At this count, the Hi-Lo deviation is ${cap(dev)}.`;
      }
    }
    if (counting() && state.countId !== 'hilo') text += ' Index plays available for Hi-Lo only.';
    hint.textContent = text;
  }

  // stats
  $('#bankroll').textContent = money(state.bankroll);
  $('#accuracy').textContent = state.decisions ? `${Math.round((100 * state.correct) / state.decisions)}% (${state.correct}/${state.decisions})` : '–';
  const c = state.counter;
  if (c) {
    $('#running').textContent = fmtRunning(c.running);
    if (c.balanced) {
      $('#trueCountLabel').textContent = 'True count';
      $('#trueCount').textContent = state.deck ? signed(c.trueCount(state.deck), 1) : '0.0';
    } else {
      $('#trueCountLabel').textContent = 'KO key / pivot';
      $('#trueCount').textContent = `${fmtRunning(c.keyCount)} / ${fmtRunning(c.pivot)}`;
    }
    const sys = COUNTERS[state.countId];
    const parts = [];
    if (!c.balanced) parts.push(`KO is unbalanced: no true count. The running count started at ${fmtRunning(c.initialRunning())} for ${state.rules.decks} deck${state.rules.decks > 1 ? 's' : ''}; it is ${c.running >= c.keyCount ? 'at or above' : 'below'} the key count.`);
    parts.push(`${sys.label}: switching system recomputes the count from the ${state.seen.length} cards already seen in this shoe.`);
    if (state.countId !== 'hilo') parts.push('Index plays available for Hi-Lo only.');
    $('#countNote').textContent = parts.join(' ');
  }
  $('#cardsLeft').textContent = state.deck ? `${state.deck.remaining} / ${state.deck.total}` : '–';
}

/* ---------------- events ---------------- */

$('#deal').addEventListener('click', deal);
document.querySelectorAll('[data-action]').forEach((b) => b.addEventListener('click', () => act(b.dataset.action)));
$('#insYes').addEventListener('click', () => insure(true));
$('#insNo').addEventListener('click', () => insure(false));

async function onTableSettingChange() {
  store.set('preset', $('#preset').value);
  store.set('deckSource', $('#deckSource').value);
  const r = state.game?.round;
  if (r && r.phase !== 'done') { setStatus('New settings apply after this hand.'); state.pendingShoe = true; return; }
  state.busy = true; render();
  await newShoe();
  state.busy = false; render();
}
$('#preset').addEventListener('change', onTableSettingChange);
$('#deckSource').addEventListener('change', onTableSettingChange);
$('#insuranceOn').addEventListener('change', (e) => {
  store.set('insurance', e.target.checked);
  if (!state.rules) return;
  // The engine reads rules.insurance only when a round starts, so this applies from the next deal.
  state.rules.insurance = e.target.checked;
  $('#rulesLine').textContent = describeRules(state.rules);
  setStatus(`Insurance ${e.target.checked ? 'on' : 'off'} from the next deal.`);
});
$('#countSystem').addEventListener('change', (e) => {
  const id = e.target.value;
  if (!COUNTERS[id]) return;
  state.countId = id;
  store.set('countSystem', id);
  if (state.rules) {
    state.counter = COUNTERS[id].make(state.rules.decks);
    for (const card of state.seen) state.counter.seen(card);
  }
  drill.setSystem(id);
  $('#simCounter').value = id;
  setStatus(`Count system: ${COUNTERS[id].label}. Count recomputed from the ${state.seen.length} cards already seen in this shoe.`);
  render();
});
for (const id of ['showHints', 'showCount']) {
  $('#' + id).addEventListener('change', (e) => { store.set(id, e.target.checked); render(); });
}
$('#resetBankroll').addEventListener('click', () => {
  state.bankroll = 1000; state.decisions = 0; state.correct = 0; store.set('bankroll', 1000);
  $('#feedback').textContent = '';
  setStatus('Play-money bankroll reset to $1,000.');
  render();
});

document.addEventListener('keydown', (e) => {
  if (!$('#tab-play').classList.contains('active')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.matches('input, select, textarea')) return;
  const map = { h: 'hit', s: 'stand', d: 'double', p: 'split', r: 'surrender' };
  const k = e.key.toLowerCase();
  const insPhase = state.game?.round?.phase === 'insurance';
  if (k === 'i' && insPhase) { insure(true); e.preventDefault(); }
  else if (k === 'n' && insPhase) { insure(false); e.preventDefault(); }
  else if (map[k]) { act(map[k]); e.preventDefault(); }
  else if (k === ' ' || k === 'enter') {
    if (e.target.matches('button:not(:disabled), a, summary')) return; // a focused control activates itself
    if (!$('#deal').disabled) deal();
    e.preventDefault();
  }
});

/* ---------------- tabs (WAI-ARIA tabs pattern) ---------------- */

const tabs = [...document.querySelectorAll('.tab')];
function selectTab(t, focus = false) {
  tabs.forEach((x) => {
    const on = x === t;
    x.classList.toggle('active', on);
    x.setAttribute('aria-selected', String(on));
    x.tabIndex = on ? 0 : -1;
  });
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + t.dataset.tab));
  if (focus) t.focus();
  if (t.dataset.tab !== 'train') drill.stop();
  if (t.dataset.tab === 'sim') drawChart();
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => selectTab(t));
  t.addEventListener('keydown', (e) => {
    const n = tabs.length;
    const to = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (to != null) { e.preventDefault(); selectTab(tabs[to], true); }
  });
});

/* ---------------- simulator ---------------- */

let worker = null;
let jobId = 0;
const pending = new Map();
function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./sim-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const { id, progress, result, error } = e.data;
      const job = pending.get(id);
      if (!job) return;
      if (progress != null) job.onProgress(progress);
      else { pending.delete(id); error ? job.reject(new Error(error)) : job.resolve(result); }
    };
  }
  return worker;
}
function runSim(config, onProgress) {
  return new Promise((resolve, reject) => {
    const id = ++jobId;
    pending.set(id, { resolve, reject, onProgress });
    getWorker().postMessage({ id, config });
  });
}

const MAX_CHART = SERIES.length;
const runs = new Map();   // runNo -> { no, preset, res, label, slot|null, row }
let runNo = 0;
let chartOrder = [];      // runNos on the chart, oldest first

const pct = (v) => signed(v, 2) + '%';
const fmtN0 = (n0) => (n0 == null || !Number.isFinite(n0) ? 'n/a (negative edge)' : Math.round(n0).toLocaleString());

function runLabel(run) {
  const r = run.res;
  return `#${run.no} ${run.preset.split(' — ')[0]} · ${PLAY_STRATEGIES[r.play]?.label ?? r.play} · ${BET_STRATEGIES[r.bet]?.label ?? r.bet}`
    + ` · ${COUNTERS[r.counter]?.label ?? 'Hi-Lo'} · ${r.hands.toLocaleString()} hands`;
}

function addResultRow(job, res) {
  const run = { no: ++runNo, preset: job.preset, insurance: job.insurance, res, slot: null };
  run.label = runLabel(run);
  const tr = document.createElement('tr');
  const edgeCls = res.edgePct >= 0 ? 'pos' : 'neg';
  const se = res.seEdgePct ?? NaN;
  const ci = res.ci95 ?? [NaN, NaN];
  const rulesTitle = describeRules({ ...PRESETS[job.preset], insurance: job.insurance });
  tr.innerHTML = `
    <td><label class="chart-pick"><input type="checkbox" aria-label="Show run ${run.no} on the chart" /><svg class="swatch" width="22" height="8" aria-hidden="true"><line x1="1" y1="4" x2="21" y2="4"/></svg></label></td>
    <td title="${rulesTitle}">${job.preset.split(' — ')[0]}${job.insurance ? '' : ' (no ins.)'}</td>
    <td>${PLAY_STRATEGIES[res.play].label}</td>
    <td>${BET_STRATEGIES[res.bet].label}</td>
    <td>${COUNTERS[res.counter]?.label ?? '–'}</td>
    <td class="num">${res.hands.toLocaleString()}</td>
    <td class="num ${edgeCls}">${pct(res.edgePct)} ± ${Number.isFinite(se) ? se.toFixed(se < 0.01 ? 3 : 2) : '?'}%</td>
    <td class="num">${Number.isFinite(ci[0]) ? `${signed(ci[0], 2)} to ${signed(ci[1], 2)}%` : '–'}</td>
    <td class="num">${fmtN0(res.n0)}</td>
    <td class="num">${res.avgBet.toFixed(2)}</td>
    <td class="num">${res.sdPerHand.toFixed(2)}</td>
    <td class="num">${Math.round(res.maxDrawdown).toLocaleString()} u</td>
    <td class="num" title="Offered ${(res.insuranceOffered ?? 0).toLocaleString()} times; insurance net ${fmtUnits(res.insuranceNet ?? 0)} units">${(res.insuranceTaken ?? 0).toLocaleString()} / ${(res.insuranceOffered ?? 0).toLocaleString()}</td>
    <td class="num">${(res.ms / 1000).toFixed(1)}s</td>`;
  run.row = tr;
  run.box = tr.querySelector('input');
  run.box.addEventListener('change', () => toggleChart(run, run.box.checked));
  tr.addEventListener('click', (e) => {
    if (e.target.closest('label, input')) return;
    toggleChart(run, !chartOrder.includes(run.no));
  });
  runs.set(run.no, run);
  $('#simResults tbody').prepend(tr);
  return run;
}

function toggleChart(run, on) {
  if (on && !chartOrder.includes(run.no)) {
    if (chartOrder.length >= MAX_CHART) toggleChart(runs.get(chartOrder[0]), false);
    const used = new Set(chartOrder.map((n) => runs.get(n).slot));
    run.slot = [...SERIES.keys()].find((s) => !used.has(s));
    chartOrder.push(run.no);
  } else if (!on && chartOrder.includes(run.no)) {
    chartOrder = chartOrder.filter((n) => n !== run.no);
    run.slot = null;
  }
  run.box.checked = run.slot != null;
  run.row.classList.toggle('charted', run.slot != null);
  run.row.dataset.slot = run.slot ?? '';
  drawChart();
}

let lastChartWidth = 0;
function drawChart() {
  const fig = $('#chartFigure');
  const list = chartOrder.map((n) => runs.get(n));
  fig.hidden = !list.length;
  if (!list.length || !$('#tab-sim').classList.contains('active')) return;
  const host = $('#chartHost');
  lastChartWidth = host.clientWidth;
  renderChart(host, list.map((r) => ({ label: r.label, slot: r.slot, points: curvePoints(r.res) })), { width: lastChartWidth });
  $('#chartTitle').textContent = list.length === 1 ? `Bankroll curve: ${list[0].label}` : `Bankroll curves: ${list.length} runs overlaid`;
  const legend = $('#chartLegend');
  legend.textContent = '';
  const summary = [];
  for (const r of list) {
    const li = document.createElement('li');
    li.dataset.slot = r.slot;
    li.innerHTML = `<svg class="swatch" width="28" height="10" aria-hidden="true"><line x1="1" y1="5" x2="27" y2="5"${SERIES[r.slot].dash ? ` stroke-dasharray="${SERIES[r.slot].dash}"` : ''}/></svg>`;
    li.append(document.createTextNode(r.label));
    legend.append(li);
    const pts = curvePoints(r.res);
    const low = Math.min(0, ...pts.map((p) => p[1]));
    summary.push(`Run #${r.no}: final ${fmtUnits(r.res.net)} units, lowest point ${fmtUnits(low)} units, max drawdown ${fmtUnits(r.res.maxDrawdown)} units.`);
  }
  $('#chartSummary').textContent = summary.join(' ');
}
if ('ResizeObserver' in window) {
  let t = null;
  new ResizeObserver(() => {
    clearTimeout(t);
    t = setTimeout(() => { if (Math.abs($('#chartHost').clientWidth - lastChartWidth) > 4) drawChart(); }, 100);
  }).observe($('#chartHost'));
}

let simRunning = false;
async function runJobs(jobs) {
  if (simRunning) return;
  simRunning = true;
  const prog = $('#simProgress');
  prog.hidden = false;
  document.querySelectorAll('#simForm button').forEach((b) => (b.disabled = true));
  $('#simStatus').textContent = `Running ${jobs.length} simulation${jobs.length > 1 ? 's' : ''}…`;
  try {
    for (let i = 0; i < jobs.length; i++) {
      const j = jobs[i];
      const res = await runSim(
        { rules: { ...PRESETS[j.preset], insurance: j.insurance }, hands: j.hands, play: j.play, bet: j.bet, counter: j.counter, seed: j.seed },
        (p) => (prog.value = (i + p) / jobs.length),
      );
      const run = addResultRow(j, res);
      toggleChart(run, true); // newest runs go on the chart (oldest drops off after 5)
    }
    $('#simStatus').textContent = `Done: ${jobs.length} run${jobs.length > 1 ? 's' : ''} added.`;
  } catch (err) {
    $('#simStatus').textContent = 'Simulation failed: ' + err.message;
  } finally {
    prog.hidden = true;
    prog.value = 0;
    document.querySelectorAll('#simForm button').forEach((b) => (b.disabled = false));
    simRunning = false;
  }
}

function formJob(overrides = {}) {
  return {
    preset: $('#simPreset').value,
    play: $('#simPlay').value,
    bet: $('#simBet').value,
    counter: $('#simCounter').value,
    insurance: $('#simInsurance').checked,
    hands: Math.max(1000, Math.floor(Number($('#simHands').value) || 200000)),
    seed: Math.floor(Number($('#simSeed').value) || 1),
    ...overrides,
  };
}

$('#simForm').addEventListener('submit', (e) => { e.preventDefault(); runJobs([formJob()]); });
$('#simSuite').addEventListener('click', () => {
  const suite = [
    ['random', 'flat'], ['neverBust', 'flat'], ['mimic', 'flat'], ['basic', 'flat'],
    ['basic', 'martingale'], ['basic', 'paroli'], ['hilo', 'flat'], ['hilo', 'hiloSpread'],
  ];
  runJobs(suite.reverse().map(([play, bet]) => formJob({ play, bet })));
});
$('#simClear').addEventListener('click', () => {
  $('#simResults tbody').innerHTML = '';
  runs.clear();
  chartOrder = [];
  drawChart();
  $('#simStatus').textContent = 'Results cleared.';
});

/* ---------------- boot ---------------- */

(async () => {
  state.busy = true;
  render();
  await newShoe();
  state.busy = false;
  render();
})();
