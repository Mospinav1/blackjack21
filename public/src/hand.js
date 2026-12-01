import { cardValue } from './cards.js';

/** Returns { total, soft } — soft means an Ace is currently counted as 11. */
export function handTotal(cards) {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 'A') { aces++; total += 1; } else total += cardValue(c);
  }
  let soft = false;
  if (aces > 0 && total + 10 <= 21) { total += 10; soft = true; }
  return { total, soft };
}

export const isBlackjack = (cards) => cards.length === 2 && handTotal(cards).total === 21;
export const isBust = (cards) => handTotal(cards).total > 21;
