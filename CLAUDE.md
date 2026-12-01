# blackjack21: project guide for Claude and agents

A blackjack lab: a playable web table (with a strategy coach and a count trainer) and a Monte Carlo simulator
for comparing playing, betting and counting techniques. Cards come from https://deckofcardsapi.com.
**Play money only.**

## Layout
- `public/`: the deployed static site (no build step). `index.html`, `styles.css`, `src/*.js` (ES modules).
  - `src/cards.js`: card model and API mapping. `src/hand.js`: totals. `src/rules.js`: rule presets.
  - `src/deck.js`: `LocalDeck` (seeded), `ApiDeck` (whole shoe in one API call), `StackedDeck` (tests).
  - `src/engine.js`: `Game` round state machine. Pure logic: no DOM, no network.
  - `src/strategy.js`: play strategies, bet strategies, Hi-Lo counter (plug-in registries).
  - `src/sim.js` + `src/sim-worker.js`: simulator (Node or Web Worker). `src/ui.js`: DOM only.
- `tests/`: `node --test`. `scripts/sim-cli.js`: terminal simulator.
- `research/`: background research. `docs/TEAM.md`: roles and agents.
- `.claude/agents/`: specialist subagents. `.claude/skills/`: their playbooks.

## Commands
- `npm test`: unit tests plus simulation sanity checks (Node ≥ 20, no dependencies).
- `npm run sim -- --play hilo --bet hiloSpread --hands 1000000`: run experiments.
- `npm start`: serve `public/` at http://localhost:8080.

## Rules for all work
1. Engine, strategy and sim code must stay **pure and shared**: the UI and the simulator use the same `Game`.
2. Never call deckofcardsapi.com from simulations or tests. Use `LocalDeck`/`StackedDeck`.
3. Every rule change or new strategy gets a test. For anything that changes EV, add a simulation check
   against a published figure, with a tolerance of at least 3 standard errors.
4. No dependencies or build step unless the team agrees. Keep it deployable as static files.
5. Keep the CSP in `netlify.toml` in sync with any new external origin.
6. No real-money features, payments or prize mechanics without a compliance review (`compliance-advisor`).
