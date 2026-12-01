// Round state machine: deal → (insurance) → (peek) → player hands → dealer → settle.
// Pure game logic: no DOM, no network. Used by both the UI and the simulator.

import { cardValue } from './cards.js';
import { handTotal, isBlackjack } from './hand.js';

function newHand(cards, bet, fromSplit = false) {
  return { cards, bet, fromSplit, splitAces: false, doubled: false, surrendered: false, done: false, result: null, net: 0 };
}

export class Game {
  /**
   * @param rules  see rules.js
   * @param deck   any deck from deck.js
   * @param opts.onCardSeen  called whenever a card becomes visible (for card counting)
   */
  constructor(rules, deck, opts = {}) {
    this.rules = rules;
    this.deck = deck;
    this.onCardSeen = opts.onCardSeen ?? (() => {});
    this.round = null;
  }

  needsShuffle() {
    const d = this.deck;
    return d.total === 0 || d.dealtFraction() >= this.rules.penetration || d.remaining < 15;
  }

  _draw(visible = true) {
    const c = this.deck.draw();
    if (visible) this.onCardSeen(c);
    return c;
  }

  startRound(bet) {
    if (this.round && this.round.phase !== 'done') throw new Error('Round already in progress');
    const p1 = this._draw(), up = this._draw(), p2 = this._draw(), hole = this._draw(false);
    const offered = !!this.rules.insurance && up.rank === 'A';
    const r = (this.round = {
      hands: [newHand([p1, p2], bet)],
      active: 0,
      dealer: [up, hole],
      holeRevealed: false,
      phase: offered ? 'insurance' : 'player',
      initialBet: bet,
      insurance: { offered, taken: false, evenMoney: false, bet: 0, net: 0 },
      net: 0,
    });
    // Insurance is decided BEFORE the dealer peeks; resolveInsurance() then continues with _peek().
    if (!offered) this._peek();
    return r;
  }

  /**
   * Settle the insurance decision (phase 'insurance' only), then continue with the peek.
   * Insurance costs initialBet/2 and pays 2:1 if the dealer has blackjack.
   * With a player blackjack, taking it is EVEN MONEY: the round ends and nets exactly +1x the initial bet
   * whatever the hole card and whatever bjPayout is (casinos pay even money 1:1, also at 6:5).
   * Accounting: the hand settles normally (push / blackjack) and insurance.net = initialBet - hand.net,
   * so at 3:2 this is identical to insuring (+2 x stake or -stake); at 6:5 the no-dealer-BJ case is -0.2x.
   */
  resolveInsurance(take) {
    const r = this.round;
    if (!r || r.phase !== 'insurance') throw new Error('No insurance decision pending');
    const ins = r.insurance;
    ins.taken = !!take;
    if (ins.taken) {
      ins.bet = r.initialBet / 2;
      ins.evenMoney = isBlackjack(r.hands[0].cards);
      if (!ins.evenMoney) ins.net = isBlackjack(r.dealer) ? 2 * ins.bet : -ins.bet;
    }
    r.phase = 'player';
    this._peek(); // a player blackjack always ends the round here
    if (ins.evenMoney) {
      ins.net = r.initialBet - r.hands[0].net;
      r.net = r.initialBet;
    }
    return r;
  }

  // Dealer peeks (US rules). A dealer blackjack always shows A or 10 up, so this covers the peek.
  _peek() {
    const r = this.round;
    if (isBlackjack(r.dealer) || isBlackjack(r.hands[0].cards)) {
      r.hands[0].done = true;
      this._finish(false);
    }
  }

  get hand() { return this.round?.hands[this.round.active]; }
  get upcard() { return this.round?.dealer[0]; }

  legalActions() {
    const r = this.round;
    if (!r || r.phase !== 'player') return [];
    const h = this.hand;
    const R = this.rules;
    const two = h.cards.length === 2;
    const actions = ['hit', 'stand'];
    if (two && (!h.fromSplit || R.das)) actions.push('double');
    if (two && cardValue(h.cards[0]) === cardValue(h.cards[1]) && r.hands.length < R.maxHands) actions.push('split');
    if (two && R.surrender && r.hands.length === 1) actions.push('surrender');
    return actions;
  }

  /** Everything a strategy needs to decide (also valid in the 'insurance' phase, with legal = []). */
  context(extra = {}) {
    return { cards: this.hand.cards, up: this.upcard, legal: this.legalActions(), rules: this.rules, phase: this.round.phase, ...extra };
  }

  act(action) {
    if (!this.legalActions().includes(action)) throw new Error(`Illegal action: ${action}`);
    const r = this.round;
    const h = this.hand;
    switch (action) {
      case 'hit':
        h.cards.push(this._draw());
        break;
      case 'stand':
        h.done = true;
        break;
      case 'double':
        h.bet *= 2;
        h.doubled = true;
        h.cards.push(this._draw());
        h.done = true;
        break;
      case 'surrender':
        h.surrendered = true;
        h.done = true;
        break;
      case 'split': {
        const second = h.cards.pop();
        const nh = newHand([second], h.bet, true);
        h.fromSplit = true;
        const aces = second.rank === 'A';
        h.splitAces = nh.splitAces = aces;
        h.cards.push(this._draw());
        nh.cards.push(this._draw());
        if (aces) h.done = nh.done = true; // split aces get one card each, no resplit
        r.hands.splice(r.active + 1, 0, nh);
        break;
      }
    }
    this._advance();
  }

  _advance() {
    const r = this.round;
    while (r.active < r.hands.length) {
      const h = r.hands[r.active];
      if (!h.done && handTotal(h.cards).total >= 21) h.done = true; // 21 or bust ends the hand
      if (!h.done) return;
      r.active++;
    }
    this._finish(true);
  }

  _finish(dealerMayPlay) {
    const r = this.round;
    const R = this.rules;
    r.holeRevealed = true;
    this.onCardSeen(r.dealer[1]);

    const anyLive = r.hands.some((h) => !h.surrendered && handTotal(h.cards).total <= 21);
    if (dealerMayPlay && anyLive) {
      for (;;) {
        const { total, soft } = handTotal(r.dealer);
        if (total < 17 || (total === 17 && soft && R.h17)) r.dealer.push(this._draw());
        else break;
      }
    }

    const d = handTotal(r.dealer).total;
    const dealerBJ = isBlackjack(r.dealer);
    r.net = r.insurance.net;
    for (const h of r.hands) {
      const p = handTotal(h.cards).total;
      const playerBJ = !h.fromSplit && isBlackjack(h.cards);
      let res, net;
      if (h.surrendered) [res, net] = ['surrender', -h.bet / 2];
      else if (p > 21) [res, net] = ['bust', -h.bet];
      else if (playerBJ) [res, net] = dealerBJ ? ['push', 0] : ['blackjack', h.bet * R.bjPayout];
      else if (dealerBJ) [res, net] = ['dealer blackjack', -h.bet];
      else if (d > 21) [res, net] = ['dealer bust', h.bet];
      else if (p > d) [res, net] = ['win', h.bet];
      else if (p < d) [res, net] = ['lose', -h.bet];
      else [res, net] = ['push', 0];
      h.result = res;
      h.net = net;
      r.net += net;
    }
    r.phase = 'done';
    r.active = r.hands.length;
  }
}
