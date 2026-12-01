# blackjack21: Blackjack Lab

A blackjack game for experimenting with playing, betting and card-counting techniques, using the free
[Deck of Cards API](https://deckofcardsapi.com/) (no key required). **Play money only.**

**Status: working proof of concept.**

## What's in the proof of concept
- **Play tab**: a real table (shoe shuffled by deckofcardsapi.com, with an automatic offline fallback), hit, stand,
  double, split and surrender, a basic-strategy coach that scores your accuracy, an optional Hi-Lo count
  trainer with deviation hints, 7 rule presets, a persisted bankroll and keyboard shortcuts.
- **Simulate tab**: runs millions of hands in a Web Worker and compares 5 play strategies × 4 bet systems.
- Validated: basic strategy measures **−0.372%** over 8M hands (published value about −0.36%), and 6:5 blackjack
  costs about 1.4%.

## Run it
```bash
npm start
```
Then open http://localhost:8080. Other commands:
```bash
npm test
```
```bash
npm run sim
```
No dependencies, so there's nothing to install (Node ≥ 20 for tests and the CLI).

## Deploy
Static site in `public/`, configured by `netlify.toml` (tests gate the deploy, and it sets security headers
and a CSP). See `.claude/skills/netlify-deploy/SKILL.md`.

## Team and agents
`docs/TEAM.md` lists the roles (business, blackjack, engineering, Netlify) and the Claude agents in `.claude/agents/`,
plus the skills they use in `.claude/skills/`. `CLAUDE.md` holds the project conventions.

## Research
| Doc | Contents |
|---|---|
| [01: Deck of Cards API](research/01-deck-of-cards-api.md) | Endpoints, card format, verified gotchas |
| [02: Blackjack rules](research/02-blackjack-rules.md) | Rules, variations and their house-edge impact |
| [03: Strategies and techniques](research/03-strategy-and-techniques.md) | Basic strategy, betting systems, counting, AI ideas |
| [04: Architecture and tech options](research/04-architecture-and-tech-options.md) | Module design and stack trade-offs |
| [05: Sources](research/05-sources.md) | References |
