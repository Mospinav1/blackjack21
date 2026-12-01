// Pluggable deck providers. All expose the same synchronous draw(); only shuffle() may be async.
//  - LocalDeck: in-memory Fisher–Yates, optional seed (fast; used by the simulator)
//  - ApiDeck:   shuffled by deckofcardsapi.com, whole shoe fetched in ONE request per shuffle
//  - StackedDeck: fixed card order for tests / forced scenarios

import { RANKS, SUITS, makeCard, cardFromApi, cardFromCode } from './cards.js';

const API = 'https://deckofcardsapi.com/api/deck';

/** Small, fast seeded PRNG (mulberry32). */
export function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildShoe(decks) {
  const cards = [];
  for (let d = 0; d < decks; d++) for (const s of SUITS) for (const r of RANKS) cards.push(makeCard(r, s));
  return cards;
}

export function fisherYates(arr, rng = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

class BaseDeck {
  constructor(decks) {
    this.decks = decks;
    this.cards = [];
    this.pos = 0;
    this.rng = Math.random;
  }
  get total() { return this.cards.length; }
  get remaining() { return this.cards.length - this.pos; }
  dealtFraction() { return this.cards.length ? this.pos / this.cards.length : 1; }
  draw() {
    if (this.cards.length === 0) throw new Error('Deck not shuffled yet');
    if (this.pos >= this.cards.length) {
      // Emergency: shoe ran dry mid-round (very rare with sane penetration). Reuse the shoe.
      fisherYates(this.cards, this.rng);
      this.pos = 0;
    }
    return this.cards[this.pos++];
  }
}

export class LocalDeck extends BaseDeck {
  constructor(decks = 6, seed = null) {
    super(decks);
    this.source = 'local';
    this.rng = seed == null ? Math.random : mulberry32(seed);
    this.shuffle();
  }
  shuffle() {
    this.cards = fisherYates(buildShoe(this.decks), this.rng);
    this.pos = 0;
  }
}

export class StackedDeck extends BaseDeck {
  /** codes are dealt in order: player, dealer up, player, dealer hole, then hits… */
  constructor(codes) {
    super(1);
    this.source = 'stacked';
    this.cards = codes.map(cardFromCode);
  }
  shuffle() { this.pos = 0; }
}

export class ApiDeck extends BaseDeck {
  constructor(decks = 6, fetchImpl = globalThis.fetch?.bind(globalThis)) {
    super(decks);
    this.source = 'api';
    this.fetch = fetchImpl;
    this.deckId = null;
  }
  async _get(url) {
    const res = await this.fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error || 'API error');
    return json;
  }
  async shuffle() {
    // New shoe each time (deck ids expire after 2 weeks anyway), then draw the whole shoe at once.
    // API piles don't work for multi-deck shoes, so hands are tracked locally.
    const created = await this._get(`${API}/new/shuffle/?deck_count=${this.decks}`);
    const drawn = await this._get(`${API}/${created.deck_id}/draw/?count=${created.remaining}`);
    this.deckId = created.deck_id;
    this.cards = drawn.cards.map(cardFromApi);
    this.pos = 0;
  }
}
