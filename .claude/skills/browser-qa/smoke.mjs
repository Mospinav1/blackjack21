#!/usr/bin/env node
// Browser smoke test for Blackjack Lab.
//   node .claude/skills/browser-qa/smoke.mjs                 → serves ./public locally with the netlify.toml CSP
//   BASE_URL=https://site.netlify.app node .claude/skills/browser-qa/smoke.mjs   → tests a deploy
// Env: DECK=api|local (default local, so it works offline), SHOTS=dir for screenshots.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const shots = process.env.SHOTS || null;
const deckSource = process.env.DECK || 'local';

function cspFromToml() {
  const toml = fs.readFileSync(path.join(root, 'netlify.toml'), 'utf8');
  return /Content-Security-Policy\s*=\s*"([^"]+)"/.exec(toml)?.[1];
}

async function serve() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const csp = cspFromToml();
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(root, 'public', p);
    if (!file.startsWith(path.join(root, 'public')) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', ...(csp ? { 'Content-Security-Policy': csp } : {}) });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, r));
  return { server, url: `http://localhost:${server.address().port}/` };
}

const failures = [];
const check = (ok, msg) => { console.log(`${ok ? '✔' : '✘'} ${msg}`); if (!ok) failures.push(msg); };

const local = process.env.BASE_URL ? null : await serve();
const base = process.env.BASE_URL || local.url;
const browser = await chromium.launch();

for (const vp of [{ name: 'desktop', width: 1280, height: 900 }, { name: 'phone', width: 375, height: 740 }]) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: shots ? 2 : 1 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/deckofcardsapi\.com\/static/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto(base);
  await page.evaluate((src) => { localStorage.clear(); localStorage.setItem('deckSource', JSON.stringify(src)); }, deckSource);
  await page.reload();
  await page.waitForFunction(() => !document.querySelector('#deal').disabled, null, { timeout: 15000 });
  check(true, `[${vp.name}] page loaded, deck ready (${deckSource})`);

  // Play one round following the hints. Declines insurance with the N key (as the hint says).
  // Returns true if an insurance prompt appeared.
  const insVisible = () => page.isVisible('#insurancePrompt');
  async function playRound({ takeInsurance = false } = {}) {
    let offered = false;
    await page.click('#deal');
    for (let guard = 0; guard < 14; guard++) {
      if (await insVisible()) {
        offered = true;
        const msgNow = (await page.textContent('#message')).trim();
        check(msgNow === 'Dealer shows an Ace. Insurance?', `[${vp.name}] insurance prompt message ("${msgNow}")`);
        const actionsOff = await page.$$eval('[data-action]', (bs) => bs.every((b) => b.disabled));
        check(actionsOff, `[${vp.name}] other actions disabled during insurance`);
        const hint = (await page.textContent('#hint')) || '';
        check(/basic strategy says (No insurance|No thanks|Take even money)/.test(hint), `[${vp.name}] coach gives insurance advice`);
        const coachTakes = /says Take even money/.test(hint);
        await page.keyboard.press(takeInsurance || coachTakes ? 'i' : 'n');
        await page.waitForFunction(() => document.querySelector('#insurancePrompt').hidden);
        continue;
      }
      const enabled = await page.$$eval('[data-action]', (bs) => bs.filter((b) => !b.disabled).map((b) => b.dataset.action));
      if (!enabled.length) break;
      const hint = (await page.textContent('#hint')) || '';
      const m = /says (\w+)/.exec(hint);
      const action = m ? m[1].toLowerCase() : 'stand';
      await page.click(`[data-action="${enabled.includes(action) ? action : 'stand'}"]`);
    }
    await page.waitForFunction(() => !document.querySelector('#deal').disabled);
    return offered;
  }
  const bankroll = async () => Number((await page.textContent('#bankroll')).replace(/[^0-9.-]/g, ''));

  // Play 15 rounds following the hint (basic strategy).
  let rounds = 0, insuranceSeen = 0;
  for (let i = 0; i < 15; i++) { if (await playRound()) insuranceSeen++; rounds++; }
  const msg = await page.textContent('#message');
  check(rounds === 15 && /win|lose|Push/i.test(msg), `[${vp.name}] played ${rounds} rounds, last: "${msg.trim()}"`);
  const acc = await page.textContent('#accuracy');
  check(/^100%/.test(acc), `[${vp.name}] following hints gives 100% accuracy (${acc})`);

  // Keep dealing until an insurance prompt appears, then TAKE it (key I) and check the accounting.
  let took = false;
  for (let i = 0; i < 120 && !took; i++) {
    const before = await bankroll();
    await page.click('#deal');
    if (await insVisible()) {
      const label = (await page.textContent('#insYes')).trim();
      check(/^(Insurance \(costs \$5\)|Even money)/.test(label), `[${vp.name}] take button label ("${label.replace(/\s+/g, ' ')}")`);
      await page.keyboard.press('i');
      await page.waitForFunction(() => document.querySelector('#insurancePrompt').hidden);
      for (let guard = 0; guard < 14; guard++) {
        const enabled = await page.$$eval('[data-action]', (bs) => bs.filter((b) => !b.disabled).map((b) => b.dataset.action));
        if (!enabled.length) break;
        await page.click('[data-action="stand"]');
      }
      await page.waitForFunction(() => !document.querySelector('#deal').disabled);
      const after = await bankroll();
      const m2 = (await page.textContent('#message')).trim();
      const amt = /win \$([\d,.]+)/.exec(m2)?.[1] ?? /lose \$([\d,.]+)/.exec(m2)?.[1] ?? '0';
      const net = (/lose/.test(m2) ? -1 : 1) * Number(amt.replace(/,/g, ''));
      const sum = (await page.textContent('#roundSummary')).trim();
      check(/insurance (won|lost)/i.test(sum), `[${vp.name}] insurance result shown ("${sum}")`);
      check(Math.abs(after - before - net) < 1e-9, `[${vp.name}] bankroll moved by the round net incl. insurance (${before} -> ${after}, "${m2}")`);
      took = true;
    } else {
      for (let guard = 0; guard < 14; guard++) {
        const enabled = await page.$$eval('[data-action]', (bs) => bs.filter((b) => !b.disabled).map((b) => b.dataset.action));
        if (!enabled.length) break;
        await page.click('[data-action="stand"]');
      }
      await page.waitForFunction(() => !document.querySelector('#deal').disabled);
    }
  }
  check(took, `[${vp.name}] insurance offered and taken (${insuranceSeen} prompt(s) in the first 15 rounds, answered per the hint)`);

  // Count system picker: KO shows key/pivot instead of a true count.
  await page.check('#showCount');
  await page.selectOption('#countSystem', 'ko');
  const tcLabel = await page.textContent('#trueCountLabel');
  check(/KO key/.test(tcLabel), `[${vp.name}] KO shows key/pivot instead of true count ("${tcLabel}")`);
  await page.selectOption('#countSystem', 'hilo');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  check(!overflow, `[${vp.name}] no horizontal scroll (Play)`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 10000 }).catch(() => {});
  if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/play-${vp.name}.png`, fullPage: true }); }

  // Train tab: one Hi-Lo drill of 10 cards at 0.5 s, answered correctly from the cards seen.
  await page.click('.tab[data-tab="train"]');
  const warning = (await page.textContent('#drillWarning')).trim();
  check(warning === 'Practice tool only. Do not use this or any device at a casino table; it is illegal in some places, such as Nevada.', `[${vp.name}] drill warning copy is exact`);
  await page.selectOption('#drillSystem', 'hilo');
  await page.selectOption('#drillCount', '10');
  await page.fill('#drillSpeed', '0.5');
  await page.evaluate(() => {
    window.__seen = [];
    new MutationObserver(() => {
      const c = document.querySelector('#drillCard .card');
      if (c) window.__seen.push(c.getAttribute('alt') || c.getAttribute('aria-label'));
    }).observe(document.querySelector('#drillCard'), { childList: true });
  });
  await page.click('#drillStart');
  await page.waitForSelector('#drillInput', { state: 'visible', timeout: 20000 });
  const seen = await page.evaluate(() => window.__seen);
  const hilo = (label) => { const r = label.slice(0, -1); return ['2', '3', '4', '5', '6'].includes(r) ? 1 : ['10', 'J', 'Q', 'K', 'A'].includes(r) ? -1 : 0; };
  const expected = seen.reduce((a, l) => a + hilo(l), 0);
  check(seen.length === 10, `[${vp.name}] drill flashed ${seen.length} cards`);
  const focused = await page.evaluate(() => document.activeElement?.id);
  check(focused === 'drillInput', `[${vp.name}] answer input has focus`);
  await page.keyboard.type(String(expected));
  await page.keyboard.press('Enter');
  await page.waitForSelector('#drillResult:not([hidden])');
  const verdict = (await page.textContent('#drillResult')).trim();
  check(/Correct/.test(verdict), `[${vp.name}] drill scored the correct count ${expected} as correct ("${verdict.slice(0, 60)}…")`);
  const statsText = await page.textContent('#drillStats');
  check(/100% \(1\/1\)/.test(statsText), `[${vp.name}] drill stats recorded`);
  const overflowT = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  check(!overflowT, `[${vp.name}] no horizontal scroll (Train)`);
  if (shots) await page.screenshot({ path: `${shots}/train-${vp.name}.png`, fullPage: true });

  // Simulator: a run in the Web Worker, with SE/CI/N0 columns and an SVG bankroll chart.
  {
    await page.click('.tab[data-tab="sim"]');
    await page.fill('#simHands', '20000');
    await page.selectOption('#simPlay', 'hilo');
    await page.selectOption('#simBet', 'hiloSpread');
    await page.click('#simForm button[type="submit"]');
    await page.waitForSelector('#simResults tbody tr', { timeout: 30000 });
    const row = await page.textContent('#simResults tbody tr');
    check(/%\s*±/.test(row) && /to/.test(row), `[${vp.name}] simulator (Web Worker) returned edge ± SE and 95% CI`);
    await page.waitForSelector('#chartHost svg path.chart-line', { timeout: 5000 });
    const chart = await page.evaluate(() => ({
      paths: document.querySelectorAll('#chartHost svg path.chart-line').length,
      zero: !!document.querySelector('#chartHost svg .chart-zero'),
      ylabel: [...document.querySelectorAll('#chartHost svg text')].some((t) => t.textContent === 'Bankroll (betting units, simulated)'),
      caption: document.querySelector('#chartFigure figcaption').textContent.trim(),
      summary: document.querySelector('#chartSummary').textContent,
    }));
    check(chart.paths === 1 && chart.zero && chart.ylabel, `[${vp.name}] bankroll chart: svg path, zero line, y-axis label`);
    check(chart.caption === 'Simulated play-money results. Past or simulated results do not predict real-world outcomes.', `[${vp.name}] chart caption exact`);
    check(/lowest point/.test(chart.summary), `[${vp.name}] chart text alternative`);
    const overflowS = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    check(!overflowS, `[${vp.name}] no horizontal scroll (Simulate)`);
    if (shots) await page.screenshot({ path: `${shots}/sim-${vp.name}.png`, fullPage: true });
  }
  check(errors.length === 0, `[${vp.name}] no console errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await page.close();
}

await browser.close();
local?.server.close();
console.log(failures.length ? `\nFAILED (${failures.length})` : '\nALL CHECKS PASSED');
process.exit(failures.length ? 1 : 0);
