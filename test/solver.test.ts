import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CardType, JOKER, NATURAL_TYPES, cardLabel, parseCards, rankOf, suitOf } from '../src/core/cards.js';
import { Rules, analyzeMeld, bestGrouping, minMissing } from '../src/core/solver.js';
import { exactOuts, hitProbability, liveCounts } from '../src/core/probability.js';
import { rankDiscards } from '../src/core/advisor.js';

const R1: Rules = { decks: 1, jokers: 2, jokerCap: 4 };
const R2: Rules = { decks: 2, jokers: 2, jokerCap: 4 };
const C = (s: string) => {
  const { cards, bad } = parseCards(s);
  assert.equal(bad.length, 0, `bad tokens ${bad}`);
  return cards;
};
const labels = (cs: (CardType | null)[]) => cs.map((c) => (c === null ? '_' : cardLabel(c))).join(' ');

// ---------------------------------------------------------------------------
// Independent reference validator (no shared code with the solver)
// ---------------------------------------------------------------------------

function refComplete(cards: CardType[], cap: number): boolean {
  const nat = cards.filter((c) => c !== JOKER);
  const j = cards.length - nat.length;
  if (j > cap) return false;
  if (cards.length < 3 || cards.length > 4) return false;
  if (nat.length === 0) return true;
  // set
  const sameRank = nat.every((c) => rankOf(c) === rankOf(nat[0]));
  if (sameRank && new Set(nat.map(suitOf)).size === nat.length) return true;
  // run: try every start; ace may be 1 or 14
  if (!nat.every((c) => suitOf(c) === suitOf(nat[0]))) return false;
  for (let lo = 1; lo + cards.length - 1 <= 14; lo++) {
    const want = new Set<number>();
    for (let p = lo; p < lo + cards.length; p++) want.add(p === 14 ? 1 : p);
    const ranks = nat.map(rankOf);
    if (new Set(ranks).size !== ranks.length) return false;
    if (ranks.every((r) => want.has(r))) return true;
  }
  return false;
}

const ALL_TYPES = [...NATURAL_TYPES, JOKER];

/** Can `cards` grow into a complete meld of `target` by adding any cards? */
const refMemo = new Map<string, boolean>();
function refCompletable(cards: CardType[], target: number, cap: number): boolean {
  const key = `${target}|${cap}|${[...cards].sort((a, b) => a - b).join(',')}`;
  let v = refMemo.get(key);
  if (v === undefined) {
    const m = target - cards.length;
    if (m < 0) v = false;
    else if (m === 0) v = refComplete(cards, cap);
    else v = ALL_TYPES.some((t) => refCompletable([...cards, t], target, cap));
    refMemo.set(key, v);
  }
  return v;
}

function rng(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}

function randomHand(rand: () => number, n: number, rules: Rules): CardType[] {
  const shoe: CardType[] = [];
  for (let d = 0; d < rules.decks; d++) shoe.push(...NATURAL_TYPES);
  for (let j = 0; j < rules.jokers; j++) shoe.push(JOKER);
  const hand: CardType[] = [];
  for (let i = 0; i < n; i++) hand.push(shoe.splice(Math.floor(rand() * shoe.length), 1)[0]);
  return hand;
}

// ---------------------------------------------------------------------------
// Meld analysis
// ---------------------------------------------------------------------------

test('complete melds', () => {
  assert.ok(analyzeMeld(C('7h 8h 9h'), 3, 4));
  assert.ok(analyzeMeld(C('ah 2h 3h'), 3, 4), 'ace low');
  assert.ok(analyzeMeld(C('qh kh ah'), 3, 4), 'ace high');
  assert.equal(analyzeMeld(C('kh ah 2h'), 3, 4), null, 'no wrap-around');
  assert.ok(analyzeMeld(C('9s 9d 9c 9h'), 4, 4));
  assert.equal(analyzeMeld(C('9s 9s 9d'), 3, 4), null, 'two-deck twins cannot share a set');
  assert.equal(analyzeMeld(C('7h 7h 8h'), 3, 4), null, 'twins cannot share a run');
  assert.equal(analyzeMeld(C('7h 8h 9s'), 3, 4), null, 'mixed suits');
  assert.ok(analyzeMeld(C('7h jk 9h'), 3, 4), 'joker fills gap');
  assert.ok(analyzeMeld(C('jk jk 5c'), 3, 4), 'two jokers + any');
  assert.equal(analyzeMeld(C('jk jk 5c'), 3, 1), null, 'joker cap 1');
  assert.equal(analyzeMeld(C('7h 8h 9h 10h 6h'), 4, 4), null, 'too big');
});

test('joker layout sits in the gap', () => {
  const s = analyzeMeld(C('7h jk 9h 10h'), 4, 4)!;
  assert.equal(labels(s.layout), '7♥ 🃏 9♥ 10♥');
  const q = analyzeMeld(C('qh kh jk'), 3, 4)!;
  assert.equal(labels(q.layout), 'Q♥ K♥ 🃏');
});

test('needs for partial run include both ends', () => {
  const s = analyzeMeld(C('7h 8h'), 3, 4)!;
  assert.deepEqual(s.needs.map(cardLabel).sort(), ['6♥', '9♥'].sort());
  const a = analyzeMeld(C('kh ah'), 3, 4)!;
  assert.deepEqual(a.needs.map(cardLabel), ['Q♥']);
});

test('analyzeMeld agrees with brute-force reference (random subsets)', () => {
  const rand = rng(7);
  for (let k = 0; k < 400; k++) {
    const target = rand() < 0.5 ? 3 : 4;
    const size = 1 + Math.floor(rand() * target);
    if (target - size > 2) continue; // keep brute force fast
    const cards = randomHand(rand, size, R2);
    const cap = rand() < 0.3 ? 1 : 4;
    const got = analyzeMeld(cards, target as 3 | 4, cap);
    const want = refCompletable(cards, target, cap);
    assert.equal(!!got, want, `${labels(cards)} t=${target} cap=${cap}`);
    if (got && got.missing > 0) {
      // every listed need must really move the meld toward completion…
      for (const n of got.needs) assert.ok(refCompletable([...cards, n], target, cap), `need ${cardLabel(n)} for ${labels(cards)}`);
      // …and no helpful natural may be missing from the list
      for (const t of NATURAL_TYPES) {
        if (refCompletable([...cards, t], target, cap)) assert.ok(got.needs.includes(t), `missed ${cardLabel(t)} for ${labels(cards)}`);
      }
    }
  }
});

// ---------------------------------------------------------------------------
// Partition search
// ---------------------------------------------------------------------------

/** Exhaustive: assign each card to slot 0 (4), 1 (3), 2 (3) or loose. */
function refMissing(hand: CardType[], cap: number): number {
  const slots: CardType[][] = [[], [], []];
  const sizes = [4, 3, 3];
  let best = 0;
  const rec = (i: number, used: number) => {
    if (used + (hand.length - i) <= best) return;
    if (i === hand.length) {
      best = Math.max(best, used);
      return;
    }
    for (let s = 0; s < 3; s++) {
      if (slots[s].length >= sizes[s]) continue;
      slots[s].push(hand[i]);
      if (refCompletable(slots[s], sizes[s], cap)) rec(i + 1, used + 1);
      slots[s].pop();
    }
    rec(i + 1, used);
  };
  rec(0, 0);
  return 10 - Math.min(10, best);
}

test('overlapping melds: shared 9♥ resolved correctly', () => {
  // 9♥ is wanted by both the heart run and the set of 9s.
  const hand = C('7h 8h 9h 10h 9s 9d jc qc kc 2d');
  assert.equal(minMissing(hand, R1), 1);
  const both = C('5h 6h 7h 8h 9h 10h 5s 5d 6s 6d');
  assert.equal(minMissing(both, R1), 0, '5-set, 6-set and 7-10 run');
  const g = bestGrouping(both, R1);
  assert.equal(g.missing, 0);
  assert.deepEqual(g.looseCards, []);
});

test('jokers complete a hand', () => {
  assert.equal(minMissing(C('7h 8h jk 10h 4s 4d jk qc kc ac'), R1), 0);
  assert.equal(minMissing(C('7h 8h jk 10h 4s 4d jk qc kc ac'), { ...R1, jokerCap: 1 }), 0);
  assert.equal(minMissing(C('7h jk jk 10h 4s 4d 4c qc kc ac'), { ...R1, jokerCap: 1 }), 1);
});

test('11-card hand: closes after the right discard', () => {
  const hand = C('7h 8h 9h 10h 7s 7d 7c 9s 9d 9c 5d');
  assert.equal(minMissing(hand, R1), 0);
  const live = liveCounts(R1, hand, []);
  const opts = rankDiscards(hand, R1, live);
  assert.equal(cardLabel(opts[0].card), '5♦');
  assert.equal(opts[0].missing, 0);
});

test('solver matches exhaustive search on random hands', () => {
  const rand = rng(42);
  for (let k = 0; k < 60; k++) {
    const rules = k % 2 ? R2 : R1;
    const cap = k % 5 === 0 ? 1 : 4;
    const n = k % 3 === 0 ? 11 : 10;
    // bias toward structure so hands aren't all junk
    const hand = randomHand(rand, n, rules);
    assert.equal(minMissing(hand, { ...rules, jokerCap: cap }), refMissing(hand, cap), labels(hand));
  }
});

test('structured random hands (narrow rank band)', () => {
  const rand = rng(99);
  for (let k = 0; k < 40; k++) {
    const hand: CardType[] = [];
    const lo = 1 + Math.floor(rand() * 8);
    while (hand.length < 10) {
      const t = rand() < 0.08 ? JOKER : Math.floor(rand() * 4) * 13 + lo - 1 + Math.floor(rand() * 5);
      if (hand.filter((c) => c === t).length < (t === JOKER ? 2 : 2)) hand.push(t);
    }
    assert.equal(minMissing(hand, R2), refMissing(hand, 4), labels(hand));
  }
});

// ---------------------------------------------------------------------------
// Outs & odds
// ---------------------------------------------------------------------------

test('exact outs match brute force', () => {
  const hand = C('7h 8h 9h jk 9s 9d jc qc kc 2d');
  const seen = C('9c 10c');
  const live = liveCounts(R1, hand, seen);
  const { base, outs } = exactOuts(hand, R1, live);
  const want: string[] = [];
  for (const t of ALL_TYPES) {
    if (live[t] > 0 && refMissing([...hand, t], 4) < base) want.push(cardLabel(t));
  }
  assert.deepEqual(outs.map((o) => cardLabel(o.card)).sort(), want.sort());
  assert.ok(!outs.some((o) => cardLabel(o.card) === '9♣'), 'seen card is not an out');
});

test('live counts respect decks, hand and discards', () => {
  const live = liveCounts(R2, C('7h 7h'), C('jk'));
  assert.equal(live[C('7h')[0]], 0);
  assert.equal(live[JOKER], 1);
  assert.equal(live[C('8h')[0]], 2);
});

test('hypergeometric odds', () => {
  assert.equal(hitProbability(0, 40, 3), 0);
  assert.ok(Math.abs(hitProbability(4, 40, 1) - 0.1) < 1e-9);
  assert.ok(Math.abs(hitProbability(4, 40, 2) - (1 - (36 / 40) * (35 / 39))) < 1e-9);
  assert.equal(hitProbability(5, 5, 1), 1);
});

test('card parser', () => {
  assert.deepEqual(C('10h th 10♥ T♥').map(cardLabel), ['10♥', '10♥', '10♥', '10♥']);
  assert.deepEqual(C('7h8h9h').map(cardLabel), ['7♥', '8♥', '9♥']);
  assert.deepEqual(C('jk joker 🃏 jh').map(cardLabel), ['🃏', '🃏', '🃏', 'J♥']);
  assert.equal(parseCards('zz 7h').bad[0], 'zz');
});
