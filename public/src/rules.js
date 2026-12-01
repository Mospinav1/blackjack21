// Table rule presets. Every experiment is just a different config object.

export const BASE_RULES = {
  decks: 6,
  h17: false,          // dealer hits soft 17?
  bjPayout: 1.5,       // 3:2
  das: true,           // double after split
  surrender: true,     // late surrender
  maxHands: 4,         // max hands after splitting
  penetration: 0.75,   // fraction of shoe dealt before reshuffle
  insurance: true,     // offer insurance / even money when the dealer shows an Ace (missing/false = off)
};

export const PRESETS = {
  'Vegas Strip — 6D S17 DAS LS 3:2': { ...BASE_RULES },
  'Downtown — 6D H17 DAS LS 3:2': { ...BASE_RULES, h17: true },
  '6:5 trap — 6D S17 DAS LS 6:5': { ...BASE_RULES, bjPayout: 1.2 },
  'Double deck — 2D S17 DAS no surrender': { ...BASE_RULES, decks: 2, surrender: false, penetration: 0.65 },
  'Single deck — 1D H17 no DAS 3:2': { ...BASE_RULES, decks: 1, h17: true, das: false, surrender: false, penetration: 0.6 },
  'Deep penetration — 6D S17 DAS LS 85%': { ...BASE_RULES, penetration: 0.85 },
  'Shallow penetration — 6D S17 DAS LS 50%': { ...BASE_RULES, penetration: 0.5 },
};

export const DEFAULT_PRESET = Object.keys(PRESETS)[0];

export function describeRules(r) {
  return [
    `${r.decks} deck${r.decks > 1 ? 's' : ''}`,
    r.h17 ? 'H17' : 'S17',
    r.bjPayout === 1.5 ? 'BJ 3:2' : r.bjPayout === 1.2 ? 'BJ 6:5' : `BJ ${r.bjPayout}:1`,
    r.das ? 'DAS' : 'no DAS',
    r.surrender ? 'late surrender' : 'no surrender',
    r.insurance ? 'insurance' : 'no insurance',
    `${Math.round(r.penetration * 100)}% pen.`,
  ].join(' · ');
}
