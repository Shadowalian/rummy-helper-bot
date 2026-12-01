/** Timing check: full advice per tap must stay well under 15 ms. */
import { parseCards } from '../src/core/cards.js';
import { buildReport } from '../src/core/advisor.js';
import { newGame } from '../src/core/deckState.js';
import { clearSolverCaches } from '../src/core/solver.js';

const hands = [
  '7h 8h 9h jk 9s 9d jc qc kc 2d',
  'ah 2h 3h qs ks as 4c 4d 4s 9d',
  '2c 5h 8d jk jk ks 3s 7c 10h qd',
  '2c 5h 8d js ks 3s 7c 10h qd 6d',
  '7h 8h 9h 10h 7s 7d 7c 9s 9d 9c 5d',
  'jk jk 7h 7s 8h 9h 5c 6c 9d qd ah',
  '5h 6h 7h 8h 9h 10h 5s 5d 6s 6d',
];

// Warm up the JIT (a running bot is always warm).
for (let i = 0; i < 30; i++) for (const h of hands) {
  const s = newGame({ decks: 2, jokers: 2, jokerCap: 4 });
  s.hand = parseCards(h).cards;
  buildReport(s);
}

let worst = 0;
for (const h of hands) {
  const s = newGame({ decks: 2, jokers: 2, jokerCap: 4 });
  s.hand = parseCards(h).cards;
  s.seen = parseCards('3d 4h 5c').cards;
  s.lastDiscard = s.seen[2];
  clearSolverCaches(); // worst case: nothing memoised for this hand
  const r = buildReport(s);
  worst = Math.max(worst, r.ms);
  console.log(h.padEnd(36), `${r.ms.toFixed(2).padStart(6)} ms  missing=${r.missing}  outs=${r.outsTotal}`);
}
console.log(`worst: ${worst.toFixed(2)} ms`);
