# Roadmap

Owner: `product-owner` · Last updated: 2026-12-01 · **Play money only.**

## Positioning
**Blackjack Lab is the free, open, in-browser blackjack lab that shows its working.** Learners get a coach, counters
get drills for five systems, and quants get a simulator that reports standard errors and confidence intervals, all
running on the same engine as the table you play.

Most competing trainers are paid mobile apps (for example Count Dojo, 21 Trainer, 21Counts, and Reckon at about $100
lifetime). They offer drills plus a "simulator" whose numbers can't be inspected. Our edge is transparency (open code,
reproducible seeded experiments, ± SE on every number), no install and no paywall. We never promise winnings.

## Now: v0.2 "first draft" (in build)
Spec and acceptance criteria: [`docs/specs/v0.2-first-draft.md`](specs/v0.2-first-draft.md)

| Item | Spec | Owner agent(s) |
|---|---|---|
| Insurance / even money (rule `insurance`, pays 2:1, Hi-Lo index at TC ≥ +3) | A | `game-engine-developer`, `blackjack-math-expert` |
| Insurance prompt and coach feedback | A10–A12 | `frontend-developer` |
| Generic counter: Hi-Lo, KO, Omega II, Zen, Wong Halves | B | `game-engine-developer`, `blackjack-math-expert` |
| Simulator stats: SE, 95% CI, N0 (engine, CLI, UI) | C | `game-engine-developer`, `frontend-developer` |
| Bankroll-curve chart in Simulate | D | `frontend-developer`, `simulation-analyst` |
| Count-system picker in the Play-tab trainer | E | `frontend-developer` |
| Train tab: card-counting drill (accuracy and speed) | F | `frontend-developer` |
| Copy and framing changes from the compliance review | G | `compliance-advisor` → `frontend-developer` |
| First experiment reports in `research/experiments/` | H | `simulation-analyst` |
| QA against the acceptance criteria, then a Netlify preview deploy | X | `qa-tester`, `netlify-deployer` |

## Next: v0.3 candidates (smallest useful versions first)
| Item | Why | Owner agent(s) |
|---|---|---|
| True-count conversion drill and deviation (index) drill in Train | Next skill after the running count, reusing the Train tab | `frontend-developer`, `blackjack-math-expert` |
| Basic-strategy flashcard drill (hand + upcard → action, weak spots tracked) | Fastest win for learners | `frontend-developer`, `blackjack-math-expert` |
| Risk of ruin and bankroll-requirement output | Completes the quant stats set started with N0 | `game-engine-developer`, `blackjack-math-expert` |
| Index plays for KO and Omega II (published indices) | v0.2 approximates them by scaling the Hi-Lo indices | `blackjack-math-expert`, `game-engine-developer` |
| Fair counting-system comparison (equal risk, SCORE-style) | v0.2 average bets differ by system, so the edges can't be read as a ranking | `simulation-analyst`, `blackjack-math-expert` |
| ENHC rule (European no hole card) | Common rule set, small engine change | `game-engine-developer`, `blackjack-math-expert` |
| Per-rule-set strategy charts from an exact EV calculator | Coach stays correct on every preset | `blackjack-math-expert`, `game-engine-developer` |
| Shareable experiment links (config + seed in the URL, no backend) | Reproducibility for quants, organic sharing | `frontend-developer` |
| Production launch on a custom domain | After compliance sign-off and user approval | `compliance-advisor`, `netlify-deployer` |

## Later
| Item | Notes | Owner agent(s) |
|---|---|---|
| RL agent that learns basic strategy, with a policy heatmap | Showcase for the dev/quant audience | `simulation-analyst`, `game-engine-developer` |
| Simulator as a documented JS module or CLI package for devs | Only if there is demand from the quant segment | `game-engine-developer` |
| PWA / offline install | Drills on mobile without app stores | `frontend-developer`, `netlify-deployer` |
| Structured course (lessons → drills → table checkpoints) | Possible paid content, see below | `product-owner`, `blackjack-math-expert` |
| Privacy-respecting analytics (retention, drills, sims run) | Needs a privacy review first | `compliance-advisor`, `frontend-developer` |
| Accounts or leaderboards | Probably not worth it: adds privacy and age risk for little learning value | `compliance-advisor` |

## Monetisation (pending compliance review — no real-money features)
The options in order of preference are donations or sponsorship (lowest risk, fits an open tool), a one-time
"pro" unlock or paid course content for structured training, and ads last (casino-adjacent ad categories and app-store
rules make ads the riskiest and the worst for the experience). In every option the play-money bankroll stays
worthless: no purchasable chips, no cash-out and no prizes. Nothing here ships until `compliance-advisor` has reviewed
it and a human has signed off.
