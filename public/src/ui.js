import { BACK_IMAGE, imageUrl, cardLabel, isRed } from './cards.js';
import { handTotal } from './hand.js';
import { ApiDeck, LocalDeck } from './deck.js';
import { Game } from './engine.js';
import { PRESETS, DEFAULT_PRESET, describeRules } from './rules.js';
import { HiLoCounter, basicStrategy, hiLoStrategy, PLAY_STRATEGIES, BET_STRATEGIES } from './strategy.js';

const $ = (s) => document.querySelector(s);
const money = (n) => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString(undefined, { maximumFractionDigits: 2 });
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};

const state = {
  rules: null,
  deck: null,
  game: null,
  counter: new HiLoCounter(),
  bankroll: store.get('bankroll', 1000),
  decisions: 0,
  correct: 0,
  busy: false,
  settled: true,
};

/* ---------------- setup ---------------- */

function fillSelect(sel, entries, value) {
  sel.innerHTML = '';
  for (const [v, label] of entries) sel.add(new Option(label, v));
  if (value != null) sel.value = value;
}

fillSelect($('#preset'), Object.keys(PRESETS).map((k) => [k, k]), store.get('preset', DEFAULT_PRESET));
fillSelect($('#simPreset'), Object.keys(PRESETS).map((k) => [k, k]), DEFAULT_PRESET);
fillSelect($('#simPlay'), Object.entries(PLAY_STRATEGIES).map(([k, v]) => [k, v.label]), 'basic');
fillSelect($('#simBet'), Object.entries(BET_STRATEGIES).map(([k, v]) => [k, v.label]), 'flat');
$('#deckSource').value = store.get('deckSource', 'api');
$('#showHints').checked = store.get('showHints', true);
$('#showCount').checked = store.get('showCount', false);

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

async function newShoe() {
  state.rules = { ...PRESETS[$('#preset').value] };
  $('#rulesLine').textContent = describeRules(state.rules);
  setStatus('Shuffling a new shoe…');
  const useApi = $('#deckSource').value === 'api';
  state.deck = useApi ? await shuffleInto(new ApiDeck(state.rules.decks)) : new LocalDeck(state.rules.decks);
  if (state.deck.source === 'api') setStatus(`New ${state.rules.decks}-deck shoe shuffled by deckofcardsapi.com (deck ${state.deck.deckId}).`);
  else if (!useApi) setStatus(`New ${state.rules.decks}-deck shoe shuffled locally.`);
  state.counter.reset();
  state.game = new Game(state.rules, state.deck, { onCardSeen: (c) => state.counter.seen(c) });
  state.settled = true;
}

/* ---------------- play ---------------- */

async function deal() {
  if (state.busy) return;
  const r = state.game?.round;
  if (!state.game || (r && r.phase !== 'done')) return;
  const bet = Math.floor(Number($('#bet').value));
  if (!(bet > 0)) { $('#message').textContent = 'Enter a bet of at least $1.'; return; }
  state.busy = true;
  try {
    if (state.pendingShoe) { state.pendingShoe = false; await newShoe(); }
    if (state.game.needsShuffle()) {
      $('#message').textContent = 'Shuffling…';
      const before = state.deck;
      state.deck = await shuffleInto(before);
      if (state.deck !== before) state.game = new Game(state.rules, state.deck, { onCardSeen: (c) => state.counter.seen(c) });
      else state.game.deck = state.deck;
      state.counter.reset();
      if (state.deck.source === 'api') setStatus(`Reshuffled: new shoe from deckofcardsapi.com (deck ${state.deck.deckId}).`);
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

function strategyContext() {
  return state.game.context({ trueCount: state.counter.trueCount(state.deck) });
}

function act(action) {
  const g = state.game;
  if (state.busy || !g.legalActions().includes(action)) return;
  const ctx = strategyContext();
  const best = basicStrategy(ctx);
  state.decisions++;
  const fb = $('#feedback');
  if (action === best) {
    state.correct++;
    fb.textContent = `✓ ${cap(action)} matches basic strategy.`;
    fb.className = 'feedback good';
  } else {
    fb.textContent = `✗ Basic strategy says ${cap(best)} here (you chose ${cap(action)}).`;
    fb.className = 'feedback bad';
  }
  g.act(action);
  settleIfDone();
  render();
}

function settleIfDone() {
  const r = state.game.round;
  if (r && r.phase === 'done' && !state.settled) {
    state.bankroll += r.net;
    state.settled = true;
    store.set('bankroll', state.bankroll);
  }
}

const cap = (s) => s[0].toUpperCase() + s.slice(1);

/* ---------------- render ---------------- */

function cardEl(card, hidden = false) {
  const img = document.createElement('img');
  img.className = 'card';
  img.src = hidden ? BACK_IMAGE : imageUrl(card);
  img.alt = hidden ? 'Face-down card' : cardLabel(card);
  img.onerror = () => {
    const div = document.createElement('div');
    div.className = 'card text' + (hidden ? ' back' : isRed(card) ? ' red' : '');
    div.textContent = hidden ? '' : cardLabel(card);
    div.setAttribute('aria-label', img.alt);
    img.replaceWith(div);
  };
  return img;
}

function totalText(cards) {
  const { total, soft } = handTotal(cards);
  return soft && total < 21 ? `${total - 10} / ${total}` : String(total);
}

const RESULT_CLASS = { win: 'res-win', blackjack: 'res-win', 'dealer bust': 'res-win', lose: 'res-lose', bust: 'res-lose', 'dealer blackjack': 'res-lose', surrender: 'res-lose', push: 'res-push' };

function render() {
  const g = state.game;
  const r = g?.round;
  document.body.classList.toggle('show-count', $('#showCount').checked);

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

  // message
  const msg = $('#message');
  if (r?.phase === 'done') msg.textContent = r.net > 0 ? `You win ${money(r.net)}!` : r.net < 0 ? `You lose ${money(-r.net)}.` : 'Push.';
  else if (r?.phase === 'player') msg.textContent = r.hands.length > 1 ? `Playing hand ${r.active + 1} of ${r.hands.length}` : 'Your move.';

  // controls
  const legal = g ? g.legalActions() : [];
  document.querySelectorAll('[data-action]').forEach((b) => { b.disabled = state.busy || !legal.includes(b.dataset.action); });
  $('#deal').disabled = state.busy || !g || (r && r.phase !== 'done');
  $('#bet').disabled = $('#deal').disabled;

  // hint
  const hint = $('#hint');
  hint.textContent = '';
  if ($('#showHints').checked && r?.phase === 'player') {
    const ctx = strategyContext();
    const basic = basicStrategy(ctx);
    let text = `Hint: basic strategy says ${cap(basic)}.`;
    if ($('#showCount').checked) {
      const dev = hiLoStrategy(ctx);
      if (dev !== basic) text += ` At this count, the Hi-Lo deviation is ${cap(dev)}.`;
    }
    hint.textContent = text;
  }

  // stats
  $('#bankroll').textContent = money(state.bankroll);
  $('#accuracy').textContent = state.decisions ? `${Math.round((100 * state.correct) / state.decisions)}% (${state.correct}/${state.decisions})` : '–';
  $('#running').textContent = String(state.counter.running);
  $('#trueCount').textContent = state.deck ? state.counter.trueCount(state.deck).toFixed(1) : '0.0';
  $('#cardsLeft').textContent = state.deck ? `${state.deck.remaining} / ${state.deck.total}` : '–';
}

/* ---------------- events ---------------- */

$('#deal').addEventListener('click', deal);
document.querySelectorAll('[data-action]').forEach((b) => b.addEventListener('click', () => act(b.dataset.action)));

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
for (const id of ['showHints', 'showCount']) {
  $('#' + id).addEventListener('change', (e) => { store.set(id, e.target.checked); render(); });
}
$('#resetBankroll').addEventListener('click', () => {
  state.bankroll = 1000; state.decisions = 0; state.correct = 0; store.set('bankroll', 1000); render();
});

document.addEventListener('keydown', (e) => {
  if (!$('#tab-play').classList.contains('active')) return;
  if (e.target.matches('input, select, textarea')) return;
  const map = { h: 'hit', s: 'stand', d: 'double', p: 'split', r: 'surrender' };
  const k = e.key.toLowerCase();
  if (map[k]) { act(map[k]); e.preventDefault(); }
  else if (k === ' ' || k === 'enter') { if (!$('#deal').disabled) deal(); e.preventDefault(); }
});

document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach((x) => { x.classList.toggle('active', x === t); x.setAttribute('aria-selected', String(x === t)); });
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + t.dataset.tab));
}));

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

function addResultRow(presetName, res) {
  const tr = document.createElement('tr');
  const edgeCls = res.edgePct >= 0 ? 'pos' : 'neg';
  tr.innerHTML = `
    <td title="${describeRules(PRESETS[presetName])}">${presetName.split(' — ')[0]}</td>
    <td>${PLAY_STRATEGIES[res.play].label}</td>
    <td>${BET_STRATEGIES[res.bet].label}</td>
    <td class="num">${res.hands.toLocaleString()}</td>
    <td class="num ${edgeCls}">${res.edgePct >= 0 ? '+' : ''}${res.edgePct.toFixed(2)}%</td>
    <td class="num">${res.avgBet.toFixed(2)}</td>
    <td class="num">${res.sdPerHand.toFixed(2)}</td>
    <td class="num">${Math.round(res.maxDrawdown).toLocaleString()} u</td>
    <td class="num">${(res.ms / 1000).toFixed(1)}s</td>`;
  $('#simResults tbody').prepend(tr);
}

let simRunning = false;
async function runJobs(jobs) {
  if (simRunning) return;
  simRunning = true;
  const prog = $('#simProgress');
  prog.hidden = false;
  document.querySelectorAll('#simForm button').forEach((b) => (b.disabled = true));
  try {
    for (let i = 0; i < jobs.length; i++) {
      const j = jobs[i];
      const res = await runSim(
        { rules: PRESETS[j.preset], hands: j.hands, play: j.play, bet: j.bet, seed: j.seed },
        (p) => (prog.value = (i + p) / jobs.length),
      );
      addResultRow(j.preset, res);
    }
  } catch (err) {
    alert('Simulation failed: ' + err.message);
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
$('#simClear').addEventListener('click', () => { $('#simResults tbody').innerHTML = ''; });

/* ---------------- boot ---------------- */

(async () => {
  state.busy = true;
  render();
  await newShoe();
  state.busy = false;
  render();
})();
