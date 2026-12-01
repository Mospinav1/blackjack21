// Train tab: card-counting drill (DOM only). Uses the COUNTERS registry for tags and a seeded LocalDeck
// for the cards, so it makes no API calls (card images still come from the allowed image origin).
import { LocalDeck } from './deck.js';
import { COUNTERS } from './strategy.js';
import { cardLabel } from './cards.js';
import { cardEl, preloadCards } from './cardview.js';

const DRILL_DECKS = 2; // 104 cards, enough for the largest custom drill
const fmtCount = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + (Number.isInteger(v) ? Math.abs(v) : Math.abs(v).toFixed(1));

export function initDrill({ store, initialSystem }) {
  const $ = (s) => document.querySelector(s);
  const el = {
    form: $('#drillSetup'), system: $('#drillSystem'), count: $('#drillCount'), custom: $('#drillCustom'),
    customWrap: $('#drillCustomWrap'), speed: $('#drillSpeed'), speedOut: $('#drillSpeedOut'), start: $('#drillStart'),
    startNote: $('#drillStartNote'), stage: $('#drillStage'), card: $('#drillCard'), progress: $('#drillProgress'),
    stop: $('#drillStop'), answerForm: $('#drillAnswer'), input: $('#drillInput'), result: $('#drillResult'),
    next: $('#drillNext'), status: $('#drillStatus'), stats: $('#drillStats'), reset: $('#drillReset'),
  };

  for (const [id, c] of Object.entries(COUNTERS)) el.system.add(new Option(`${c.label} (level ${c.level})`, id));
  el.system.value = COUNTERS[initialSystem] ? initialSystem : 'hilo';
  el.count.value = String(store.get('drillCount', '20'));
  el.custom.value = String(store.get('drillCustom', 30));
  el.speed.value = String(store.get('drillSpeed', 1));

  let stats = store.get('drillStats', {});
  if (!stats || typeof stats !== 'object') stats = {};
  let run = null; // { cards, start, system, speed, timer, shownAt }

  const counter = () => COUNTERS[el.system.value];

  function nCards() {
    if (el.count.value !== 'custom') return Number(el.count.value);
    const n = Math.round(Number(el.custom.value));
    return Math.min(104, Math.max(5, Number.isFinite(n) ? n : 20));
  }

  function updateSetup() {
    const c = counter();
    el.customWrap.hidden = el.count.value !== 'custom';
    el.speedOut.textContent = `${Number(el.speed.value).toFixed(2)} s per card`;
    el.startNote.textContent = c.balanced
      ? `Starting count: 0 (${c.label} is balanced). Count every card, then enter the running count.`
      : `Starting count: 0 for this drill. At a table, KO starts at the initial running count 4 − 4 × decks (−20 for 6 decks).`;
    el.input.step = Object.values(c.tags).some((t) => !Number.isInteger(t)) ? '0.5' : '1'; // Wong Halves
    store.set('drillCount', el.count.value);
    store.set('drillCustom', el.custom.value);
    store.set('drillSpeed', Number(el.speed.value));
  }

  function setPhase(phase) {
    el.form.querySelectorAll('select, input, button').forEach((x) => { x.disabled = phase === 'running' || phase === 'answer'; });
    el.stage.hidden = phase === 'idle';
    el.stop.hidden = phase !== 'running' && phase !== 'answer';
    el.answerForm.hidden = phase !== 'answer';
    el.result.hidden = phase !== 'result';
    el.next.hidden = phase !== 'result';
  }

  function showCard(i) {
    el.card.textContent = '';
    el.card.append(cardEl(run.cards[i], false, 'flash'));
    el.progress.textContent = `Card ${i + 1} of ${run.cards.length}`;
  }

  async function start() {
    if (run) return;
    updateSetup();
    const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    const deck = new LocalDeck(DRILL_DECKS, seed);
    const n = nCards();
    const cards = Array.from({ length: n }, () => deck.draw());
    const system = el.system.value;
    run = { cards, system, seed, speed: Number(el.speed.value), timer: null, shownAt: 0 };
    setPhase('running');
    el.status.textContent = 'Get ready…';
    el.card.textContent = '';
    el.progress.textContent = '';
    await preloadCards(cards);
    if (!run) return; // stopped while preloading
    el.status.textContent = `Drill running: ${n} cards at ${run.speed.toFixed(2)} s each. Keep the running count in your head.`;
    el.stop.focus();
    let i = 0;
    const step = () => {
      if (!run) return;
      showCard(i);
      if (i === run.cards.length - 1) { askAnswer(); return; }
      i++;
      run.timer = setTimeout(step, run.speed * 1000);
    };
    step();
  }

  function askAnswer() {
    setPhase('answer');
    el.input.value = '';
    el.input.focus();
    run.shownAt = performance.now();
    el.status.textContent = 'Last card shown. Enter the running count and press Enter.';
  }

  function stop() {
    if (!run) return;
    clearTimeout(run.timer);
    run = null;
    setPhase('idle');
    el.status.textContent = 'Drill stopped. Not scored.';
    el.start.focus();
  }

  function submit(e) {
    e.preventDefault();
    if (!run) return;
    const raw = el.input.value.trim().replace('−', '-').replace(',', '.');
    const answer = Number(raw);
    if (raw === '' || !Number.isFinite(answer)) { el.status.textContent = 'Enter a number, for example −3 or 2.5.'; el.input.focus(); return; }
    const secs = (performance.now() - run.shownAt) / 1000;
    const c = COUNTERS[run.system];
    const probe = c.make(DRILL_DECKS);
    let total = 0;
    const replay = run.cards.map((card) => { const t = probe.tag(card); total += t; return { card, t, total }; });
    const correct = Math.abs(answer - total) < 1e-9;

    const s = (stats[run.system] ??= { attempts: 0, correct: 0, totalTime: 0, streak: 0, bestStreak: 0, fastest: null });
    s.attempts++; s.totalTime += secs;
    if (correct) {
      s.correct++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak);
      if (s.fastest == null || run.speed < s.fastest) s.fastest = run.speed;
    } else s.streak = 0;
    store.set('drillStats', stats);

    el.result.textContent = '';
    const head = document.createElement('p');
    head.className = 'drill-verdict ' + (correct ? 'good' : 'bad');
    head.textContent = correct
      ? `✔ Correct. The running count is ${fmtCount(total)}.`
      : `✘ Not quite. You answered ${fmtCount(answer)}; the running count is ${fmtCount(total)}.`;
    const meta = document.createElement('p');
    meta.className = 'muted small';
    meta.textContent = `${c.label} · ${run.cards.length} cards at ${run.speed.toFixed(2)} s/card · answered in ${secs.toFixed(1)} s · streak ${s.streak} (best ${s.bestStreak}) · shoe seed ${run.seed}`;
    el.result.append(head, meta);
    if (!correct) {
      const det = document.createElement('details');
      det.open = run.cards.length <= 20;
      det.innerHTML = '<summary>Card-by-card replay</summary>';
      const wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      wrap.tabIndex = 0;
      wrap.setAttribute('role', 'region');
      wrap.setAttribute('aria-label', 'Card-by-card replay');
      const tbl = document.createElement('table');
      tbl.className = 'replay';
      tbl.innerHTML = '<thead><tr><th class="num">#</th><th>Card</th><th class="num">Tag</th><th class="num">Running</th></tr></thead>';
      const tb = document.createElement('tbody');
      replay.forEach((r, i) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td class="num">${i + 1}</td><td>${cardLabel(r.card)}</td><td class="num">${fmtCount(r.t) || '0'}</td><td class="num">${fmtCount(r.total) || '0'}</td>`;
        tb.append(tr);
      });
      tbl.append(tb);
      wrap.append(tbl);
      det.append(wrap);
      el.result.append(det);
    }
    run = null;
    setPhase('result');
    el.status.textContent = correct ? 'Correct.' : 'Incorrect.';
    renderStats();
    el.next.focus();
  }

  function renderStats() {
    const rows = Object.entries(stats).filter(([id, s]) => COUNTERS[id] && s.attempts > 0);
    el.stats.textContent = '';
    if (!rows.length) { el.stats.innerHTML = '<p class="muted small">No drills yet. Stats are saved only in this browser.</p>'; return; }
    const tbl = document.createElement('table');
    tbl.innerHTML = '<thead><tr><th>System</th><th class="num">Drills</th><th class="num">Accuracy</th><th class="num">Avg answer</th><th class="num">Best streak</th><th class="num">Fastest correct</th></tr></thead>';
    const tb = document.createElement('tbody');
    for (const [id, s] of rows) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${COUNTERS[id].label}</td><td class="num">${s.attempts}</td>`
        + `<td class="num">${Math.round((100 * s.correct) / s.attempts)}% (${s.correct}/${s.attempts})</td>`
        + `<td class="num">${(s.totalTime / s.attempts).toFixed(1)} s</td><td class="num">${s.bestStreak}</td>`
        + `<td class="num">${s.fastest == null ? '–' : s.fastest.toFixed(2) + ' s/card'}</td>`;
      tb.append(tr);
    }
    tbl.append(tb);
    const wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', 'Drill stats');
    wrap.append(tbl);
    el.stats.append(wrap);
  }

  el.form.addEventListener('submit', (e) => { e.preventDefault(); start(); });
  el.form.addEventListener('change', updateSetup);
  el.speed.addEventListener('input', updateSetup);
  el.answerForm.addEventListener('submit', submit);
  el.stop.addEventListener('click', stop);
  el.next.addEventListener('click', () => { setPhase('idle'); el.status.textContent = ''; start(); });
  el.reset.addEventListener('click', () => {
    stats = {};
    store.set('drillStats', stats);
    renderStats();
    el.status.textContent = 'Drill stats cleared.';
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && run && $('#tab-train').classList.contains('active')) stop();
  });

  updateSetup();
  setPhase('idle');
  renderStats();

  return {
    /** Follow the Play-tab system choice (the user can still override it here). */
    setSystem(id) { if (!run && COUNTERS[id]) { el.system.value = id; updateSetup(); } },
    stop,
  };
}
