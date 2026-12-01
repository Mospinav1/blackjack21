---
name: browser-qa
description: Headless-browser smoke testing of the Blackjack Lab UI with Playwright, locally (with the production CSP) or against a Netlify deploy. Use after any UI change, before merging, and after every deploy.
---

# Browser QA

## Smoke test
```bash
node .claude/skills/browser-qa/smoke.mjs                                   # local, offline deck
DECK=api node .claude/skills/browser-qa/smoke.mjs                          # local, live deckofcardsapi.com
SHOTS=/tmp/shots node .claude/skills/browser-qa/smoke.mjs                  # also save screenshots
BASE_URL=https://<site>.netlify.app DECK=api node .claude/skills/browser-qa/smoke.mjs   # a deploy
```
When run locally, it serves `public/` with the **same CSP as `netlify.toml`**, so CSP problems show up before deploying.

It checks, at desktop (1280px) and phone (375px) sizes:
- the page loads and the shoe is ready
- 15 rounds can be played by following the strategy hints, ending in a result
- following hints gives 100% strategy accuracy (the coach and engine agree)
- no horizontal scroll
- the simulator tab runs a job in the Web Worker (desktop)
- no console errors or uncaught exceptions (card-image 404s from the external host are ignored)

Playwright and Chromium are already installed in cloud sessions (`require('playwright')`). Don't reinstall them.
On another machine: `npm i -D playwright && npx playwright install chromium`.

## Exploratory checks to do by hand (or by extending the script)
- Force scenarios with a `StackedDeck` in a unit test, since the UI uses random shoes.
- Block `deckofcardsapi.com` (`page.route('**/deckofcardsapi.com/**', r => r.abort())`) with `DECK=api` and check
  that the status line shows the local-shuffle fallback and the game still plays (text cards appear).
- Keyboard: Space deals; H, S, D, P and R act.
- Change the rules preset mid-hand: it should apply after the hand ends.
- Reload: bankroll and toggles persist.

## Screenshots
Take screenshots for humans at `deviceScaleFactor: 2`. Attach before/after shots to UI change reports.
