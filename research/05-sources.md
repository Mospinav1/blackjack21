# Sources & Further Reading

## API
- Deck of Cards API docs — https://deckofcardsapi.com/
- Source code (Django, self-hostable) — https://github.com/crobertsbmw/deckofcards

## Rules, house edge, strategy
- Wizard of Odds — blackjack rules, house edge calculator, basic strategy engine: https://wizardofodds.com/games/blackjack/
- Blackjack Apprenticeship — strategy charts & deviations: https://www.blackjackapprenticeship.com/
- Edward O. Thorp, *Beat the Dealer* (1962) — origin of card counting
- Peter Griffin, *The Theory of Blackjack* — rule effects, betting correlation / playing efficiency
- Don Schlesinger, *Blackjack Attack* — Illustrious 18, Fab 4, risk of ruin, SCORE
- Stanford Wong, *Professional Blackjack* — Hi-Lo, Wong Halves, wonging
- Vancura & Fuchs, *Knock-Out Blackjack* — KO count
- Norman Wattenberger, Casino Vérité / CVData — commercial blackjack simulators (reference for what a sim should report)

## Computational / AI
- Sutton & Barto, *Reinforcement Learning: An Introduction* (2nd ed.), Ch. 5 Monte Carlo methods, Blackjack examples — http://incompleteideas.net/book/the-book-2nd.html
- Gymnasium `Blackjack-v1` environment — https://gymnasium.farama.org/environments/toy_text/blackjack/
- Fisher–Yates shuffle — https://en.wikipedia.org/wiki/Fisher%E2%80%93Yates_shuffle
- Kelly criterion — https://en.wikipedia.org/wiki/Kelly_criterion

Note: numeric house-edge figures in these notes are commonly cited approximations; part of the
experiment is to reproduce them with our own simulator.
