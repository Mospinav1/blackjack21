// Card model + helpers. Card codes follow the Deck of Cards API ("0H" = ten of hearts).

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUITS = ['S', 'D', 'C', 'H'];
const IMG_BASE = 'https://deckofcardsapi.com/static/img/';
export const BACK_IMAGE = IMG_BASE + 'back.png';
const SUIT_SYMBOL = { S: '♠', D: '♦', C: '♣', H: '♥' };

export function makeCard(rank, suit) {
  return { rank, suit, code: (rank === '10' ? '0' : rank) + suit };
}

/** "AS", "0H", "10H", "kd" -> card */
export function cardFromCode(code) {
  const c = code.toUpperCase();
  const suit = c.slice(-1);
  let rank = c.slice(0, -1);
  if (rank === '0') rank = '10';
  if (!RANKS.includes(rank) || !SUITS.includes(suit)) throw new Error(`Bad card code: ${code}`);
  return makeCard(rank, suit);
}

/** Card object returned by deckofcardsapi.com -> card */
export function cardFromApi(api) {
  const faces = { ACE: 'A', JACK: 'J', QUEEN: 'Q', KING: 'K' };
  return makeCard(faces[api.value] ?? api.value, api.suit[0]);
}

/** Blackjack value; Ace = 11 here (hand.js handles soft/hard). */
export function cardValue(card) {
  if (card.rank === 'A') return 11;
  if (card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') return 10;
  return Number(card.rank);
}

export const imageUrl = (card) => IMG_BASE + card.code + '.png';
export const cardLabel = (card) => card.rank + SUIT_SYMBOL[card.suit];
export const isRed = (card) => card.suit === 'H' || card.suit === 'D';
