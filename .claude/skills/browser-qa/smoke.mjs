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
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/deckofcardsapi\.com\/static/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto(base);
  await page.evaluate((src) => { localStorage.clear(); localStorage.setItem('deckSource', JSON.stringify(src)); }, deckSource);
  await page.reload();
  await page.waitForFunction(() => !document.querySelector('#deal').disabled, null, { timeout: 15000 });
  check(true, `[${vp.name}] page loaded, deck ready (${deckSource})`);

  // Play 15 rounds following the hint (basic strategy).
  let rounds = 0;
  for (let i = 0; i < 15; i++) {
    await page.click('#deal');
    for (let guard = 0; guard < 12; guard++) {
      const enabled = await page.$$eval('[data-action]', (bs) => bs.filter((b) => !b.disabled).map((b) => b.dataset.action));
      if (!enabled.length) break;
      const hint = (await page.textContent('#hint')) || '';
      const m = /says (\w+)/.exec(hint);
      const action = m ? m[1].toLowerCase() : 'stand';
      await page.click(`[data-action="${enabled.includes(action) ? action : 'stand'}"]`);
    }
    await page.waitForFunction(() => !document.querySelector('#deal').disabled);
    rounds++;
  }
  const msg = await page.textContent('#message');
  check(rounds === 15 && /win|lose|Push/i.test(msg), `[${vp.name}] played ${rounds} rounds, last: "${msg.trim()}"`);
  const acc = await page.textContent('#accuracy');
  check(/^100%/.test(acc), `[${vp.name}] following hints gives 100% accuracy (${acc})`);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  check(!overflow, `[${vp.name}] no horizontal scroll`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 10000 }).catch(() => {});
  if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/play-${vp.name}.png`, fullPage: true }); }

  if (vp.name === 'desktop') {
    await page.click('.tab[data-tab="sim"]');
    await page.fill('#simHands', '20000');
    await page.click('#simForm button[type="submit"]');
    await page.waitForSelector('#simResults tbody tr', { timeout: 30000 });
    const row = await page.textContent('#simResults tbody tr');
    check(/%/.test(row), `[${vp.name}] simulator (Web Worker) returned a result`);
    if (shots) await page.screenshot({ path: `${shots}/sim-${vp.name}.png`, fullPage: true });
  }
  check(errors.length === 0, `[${vp.name}] no console errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await page.close();
}

await browser.close();
local?.server.close();
console.log(failures.length ? `\nFAILED (${failures.length})` : '\nALL CHECKS PASSED');
process.exit(failures.length ? 1 : 0);
