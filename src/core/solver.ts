/**
 * Combinatorial partition solver for a 10-card hand that closes as 3 + 3 + 4.
 *
 * Idea
 * ----
 * A grouping assigns hand cards to three "slots" (sizes 4, 3, 3). Each slot
 * holds a subset of the hand that can still be *completed* into a legal meld
 * of that size (set or run, with Jokers). Cards in no slot are "loose".
 *
 *   used    = number of hand cards placed in slots (max 10)
 *   missing = 10 - used   → cards you still need to draw to close
 *
 * Because every subset of size ≤ 4 is analysed independently and the three
 * slots are only required to be *disjoint by hand position*, overlapping melds
 * (a card that could belong to a run or a set) are handled naturally: every
 * way of spending that card is enumerated and the best partition wins.
 *
 * Rules implemented
 * -----------------
 *  - Set: same rank, all different suits (so 2 decks never give 7♥ 7♥ in one set).
 *  - Run: same suit, consecutive ranks. Ace is low (A-2-3) or high (Q-K-A),
 *    never wrapping (K-A-2 is illegal).
 *  - Joker: replaces any card. `jokerCap` limits jokers per meld.
 *  - A slot holding only jokers is legal (🃏 🃏 + any card = a set or a run).
 */

import {
  CardType,
  JOKER,
  NATURAL_TYPES,
  SUIT_SYMBOLS,
  cardPoints,
  makeCard,
  rankLabel,
  rankOf,
  suitOf,
} from './cards.js';

export interface Rules {
  /** Number of standard 52-card decks shuffled together. */
  decks: 1 | 2;
  /** Total jokers in the shoe. */
  jokers: number;
  /** Max jokers allowed inside one meld. */
  jokerCap: number;
}

export const DEFAULT_RULES: Rules = { decks: 1, jokers: 2, jokerCap: 4 };

export const HAND_SIZE = 10;
export const SLOT_SIZES = [4, 3, 3] as const;

export type MeldKind = 'set' | 'run' | 'flex';

/** How a subset of cards can be completed into a meld of `target` cards. */
export interface MeldShape {
  kind: MeldKind;
  target: 3 | 4;
  size: number;
  missing: number;
  /** Natural cards that would fill an empty slot (directly improve this meld). */
  needs: CardType[];
  /** Drawing a joker would also fill a slot (joker cap not reached). */
  jokerHelps: boolean;
  /** Display order: hand cards, jokers placed where they stand in, null = empty slot. */
  layout: (CardType | null)[];
  title: string;
}

export interface Slot {
  /** Indexes into the hand array. */
  positions: number[];
  cards: CardType[];
  shape: MeldShape;
}

export interface Grouping {
  slots: Slot[];
  loose: number[];
  looseCards: CardType[];
  used: number;
  missing: number;
}

// ---------------------------------------------------------------------------
// Meld analysis (pure, memoised on the multiset of card types)
// ---------------------------------------------------------------------------

const shapeCache = new Map<number, MeldShape | null>();

export function analyzeMeld(cards: CardType[], target: 3 | 4, jokerCap: number): MeldShape | null {
  const sorted = cards.length > 1 ? [...cards].sort((a, b) => a - b) : cards;
  // Numeric key: up to 4 card types (< 64 each), target and cap.
  let key = target;
  for (const c of sorted) key = key * 64 + c + 1;
  key = key * 8 + Math.min(jokerCap, 7);
  const hit = shapeCache.get(key);
  if (hit !== undefined) return hit;
  const res = sorted.length > target ? null : analyzeUncached(sorted, target, jokerCap);
  if (shapeCache.size > 500_000) shapeCache.clear();
  shapeCache.set(key, res);
  return res;
}

function analyzeUncached(cards: CardType[], target: 3 | 4, jokerCap: number): MeldShape | null {
  const size = cards.length;
  if (size > target) return null;
  const naturals = cards.filter((c) => c !== JOKER);
  const jokers = size - naturals.length;
  if (jokers > jokerCap) return null;
  const missing = target - size;
  const jokerHelps = missing > 0 && jokers < jokerCap;

  if (naturals.length === 0) {
    return {
      kind: 'flex',
      target,
      size,
      missing,
      needs: missing > 0 ? NATURAL_TYPES : [],
      jokerHelps,
      layout: [...Array(jokers).fill(JOKER), ...Array(missing).fill(null)],
      title: jokers > 0 ? 'Wild' : 'Empty',
    };
  }

  const set = trySet(naturals, jokers, target, missing);
  const run = tryRun(naturals, jokers, target, missing);
  if (!set && !run) return null;

  if (set && run) {
    // Only possible with exactly one natural card.
    const needs = [...new Set([...set.needs, ...run.needs])].sort((a, b) => a - b);
    return {
      kind: 'flex',
      target,
      size,
      missing,
      needs,
      jokerHelps,
      layout: set.layout,
      title: 'Starter',
    };
  }
  const s = (set ?? run)!;
  return { kind: set ? 'set' : 'run', target, size, missing, needs: s.needs, jokerHelps, layout: s.layout, title: s.title };
}

interface Partial {
  needs: CardType[];
  layout: (CardType | null)[];
  title: string;
}

function trySet(naturals: CardType[], jokers: number, target: number, missing: number): Partial | null {
  const rank = rankOf(naturals[0]);
  let suitMask = 0;
  for (const c of naturals) {
    if (rankOf(c) !== rank) return null;
    const bit = 1 << suitOf(c);
    if (suitMask & bit) return null; // duplicate suit (two-deck twins) not allowed in a set
    suitMask |= bit;
  }
  // target ≤ 4 suits always fits; jokers can fill the rest.
  const needs: CardType[] = [];
  if (missing > 0) {
    for (let s = 0; s < 4; s++) if (!(suitMask & (1 << s))) needs.push(makeCard(rank, s));
  }
  const layout: (CardType | null)[] = [
    ...[...naturals].sort((a, b) => suitOf(a) - suitOf(b)),
    ...Array(jokers).fill(JOKER),
    ...Array(target - naturals.length - jokers).fill(null),
  ];
  return { needs, layout, title: `Set ${rankLabel(rank)}` };
}

function tryRun(naturals: CardType[], jokers: number, target: number, missing: number): Partial | null {
  const suit = suitOf(naturals[0]);
  let rankMask = 0;
  for (const c of naturals) {
    if (suitOf(c) !== suit) return null;
    const bit = 1 << rankOf(c);
    if (rankMask & bit) return null;
    rankMask |= bit;
  }

  // Positions 1..14 where 14 is the high ace.
  const windows: { lo: number; occupied: Map<number, CardType> }[] = [];
  for (let lo = 1; lo + target - 1 <= 14; lo++) {
    const hi = lo + target - 1;
    const occupied = new Map<number, CardType>();
    let ok = true;
    for (const c of naturals) {
      const r = rankOf(c);
      let pos = -1;
      if (r === 1) pos = lo === 1 ? 1 : hi === 14 ? 14 : -1;
      else if (r >= lo && r <= hi) pos = r;
      if (pos < 0) {
        ok = false;
        break;
      }
      occupied.set(pos, c);
    }
    if (ok) windows.push({ lo, occupied });
  }
  if (windows.length === 0) return null;

  const needSet = new Set<CardType>();
  if (missing > 0) {
    for (const w of windows) {
      for (let p = w.lo; p < w.lo + target; p++) {
        if (!w.occupied.has(p)) needSet.add(makeCard(p === 14 ? 1 : p, suit));
      }
    }
  }

  // Display window: the one whose first natural sits earliest (naturals left-aligned),
  // so "7♥ 8♥ 🃏" reads naturally; ties → lowest window.
  let best = windows[0];
  let bestLead = Infinity;
  for (const w of windows) {
    let lead = 0;
    while (!w.occupied.has(w.lo + lead)) lead++;
    if (lead < bestLead) {
      bestLead = lead;
      best = w;
    }
  }
  let jokersLeft = jokers;
  const layout: (CardType | null)[] = [];
  for (let p = best.lo; p < best.lo + target; p++) {
    const c = best.occupied.get(p);
    if (c !== undefined) layout.push(c);
    else if (jokersLeft > 0) {
      layout.push(JOKER);
      jokersLeft--;
    } else layout.push(null);
  }
  const lo = best.lo;
  const hi = best.lo + target - 1;
  return {
    needs: [...needSet].sort((a, b) => a - b),
    layout,
    title: `Run ${SUIT_SYMBOLS[suit]} ${rankLabel(lo)}–${rankLabel(hi)}`,
  };
}

// ---------------------------------------------------------------------------
// Partition search
// ---------------------------------------------------------------------------

interface Entry {
  mask: number;
  size: number;
  shape: MeldShape;
}

interface Tables {
  p3: Entry[][]; // by size 0..3
  p4: Entry[][]; // by size 0..4
}

/** A subset of hand positions that can still grow into a 4-card meld. */
export interface Sub {
  mask: number;
  cards: CardType[];
  s4: MeldShape;
  s3: MeldShape | null;
}

/**
 * Pre-analysed subsets of a hand. Reused when probing "what if I draw X"
 * or "what if I discard Y", so those checks only analyse the delta.
 */
export interface Prepared {
  n: number;
  /** Card at each bit position (null once removed). */
  cards: (CardType | null)[];
  subs: Sub[];
  jokerCap: number;
  nextBit: number;
}

const EMPTY3 = emptyShape(3);
const EMPTY4 = emptyShape(4);

function emptyShape(target: 3 | 4): MeldShape {
  return {
    kind: 'flex',
    target,
    size: 0,
    missing: target,
    needs: NATURAL_TYPES,
    jokerHelps: true,
    layout: Array(target).fill(null),
    title: 'Empty',
  };
}

/** Enumerate every subset (size 1..4) that is a legal partial meld. */
export function prepare(hand: CardType[], jokerCap: number): Prepared {
  const subs: Sub[] = [];
  const n = hand.length;
  const pick: CardType[] = [];
  const rec = (start: number, mask: number) => {
    if (pick.length === 4) return;
    for (let i = start; i < n; i++) {
      pick.push(hand[i]);
      const cards = [...pick];
      const s4 = analyzeMeld(cards, 4, jokerCap);
      // valid-as-3 implies valid-as-4, so an invalid 4-shape prunes the whole branch
      if (s4) {
        const m = mask | (1 << i);
        subs.push({ mask: m, cards, s4, s3: cards.length <= 3 ? analyzeMeld(cards, 3, jokerCap) : null });
        rec(i + 1, m);
      }
      pick.pop();
    }
  };
  rec(0, 0);
  return { n, cards: [...hand], subs, jokerCap, nextBit: n };
}

/** Same hand plus one extra card. Only the new card's subsets get analysed. */
export function withCard(p: Prepared, card: CardType): Prepared {
  const bit = 1 << p.nextBit;
  const subs = p.subs.slice();
  const single = [card];
  const s4 = analyzeMeld(single, 4, p.jokerCap);
  if (s4) subs.push({ mask: bit, cards: single, s4, s3: analyzeMeld(single, 3, p.jokerCap) });
  for (const sub of p.subs) {
    if (sub.cards.length >= 4) continue;
    const cards = [...sub.cards, card];
    const e4 = analyzeMeld(cards, 4, p.jokerCap);
    if (!e4) continue;
    subs.push({ mask: sub.mask | bit, cards, s4: e4, s3: cards.length <= 3 ? analyzeMeld(cards, 3, p.jokerCap) : null });
  }
  return { n: p.n + 1, cards: [...p.cards, card], subs, jokerCap: p.jokerCap, nextBit: p.nextBit + 1 };
}

/** Same hand minus the card at original position `pos`. */
export function withoutPosition(p: Prepared, pos: number): Prepared {
  const bit = 1 << pos;
  const cards = [...p.cards];
  cards[pos] = null;
  return { n: p.n - 1, cards, subs: p.subs.filter((s) => !(s.mask & bit)), jokerCap: p.jokerCap, nextBit: p.nextBit };
}

function buildTables(p: Prepared): Tables {
  const p3: Entry[][] = [[{ mask: 0, size: 0, shape: EMPTY3 }], [], [], []];
  const p4: Entry[][] = [[{ mask: 0, size: 0, shape: EMPTY4 }], [], [], [], []];
  for (const s of p.subs) {
    const size = s.cards.length;
    p4[size].push({ mask: s.mask, size, shape: s.s4 });
    if (s.s3) p3[size].push({ mask: s.mask, size, shape: s.s3 });
  }
  return { p3, p4 };
}

/** Cards still needed to close for a prepared hand. */
export function missingOf(p: Prepared): number {
  return HAND_SIZE - searchMax(buildTables(p), p.n, true).used;
}

/**
 * Can the prepared hand place at least `used` cards into the 4+3+3 slots?
 * Adding one card raises the best count by at most one, so "does drawing X
 * help?" is a single-level check instead of a full search.
 */
export function canPlace(p: Prepared, used: number): boolean {
  if (used > HAND_SIZE || used > p.n) return false;
  return searchMax(buildTables(p), p.n, true, 1, used, used).used === used;
}

type Combo = [Entry, Entry, Entry];

/**
 * Find every partition with the maximum number of used cards.
 * With `firstOnly` it stops at the first hit (used for fast "how far am I" checks).
 */
function searchMax(
  t: Tables,
  n: number,
  firstOnly: boolean,
  limit = 5000,
  maxTotal = HAND_SIZE,
  minTotal = 0,
): { used: number; combos: Combo[] } {
  for (let total = Math.min(HAND_SIZE, n, maxTotal); total >= minTotal; total--) {
    const combos: Combo[] = [];
    for (let s4 = Math.min(4, total); s4 >= 0; s4--) {
      const rest = total - s4;
      for (let sa = Math.min(3, rest); sa >= 0 && sa >= rest - sa; sa--) {
        const sb = rest - sa;
        if (sb > 3) continue;
        const L4 = t.p4[s4];
        const LA = t.p3[sa];
        const LB = t.p3[sb];
        if (!L4.length || !LA.length || !LB.length) continue;
        for (const e4 of L4) {
          for (let i = 0; i < LA.length; i++) {
            const a = LA[i];
            if (e4.mask & a.mask) continue;
            const m = e4.mask | a.mask;
            const startJ = sa === sb ? (sa === 0 ? i : i + 1) : 0;
            for (let j = startJ; j < LB.length; j++) {
              const b = LB[j];
              if (m & b.mask) continue;
              combos.push([e4, a, b]);
              if (firstOnly || combos.length >= limit) return { used: total, combos };
            }
          }
        }
      }
    }
    if (combos.length) return { used: total, combos };
  }
  return { used: -1, combos: [] };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

const missingCache = new Map<string, number>();

/** Cards still needed to close (0 = can lay down 3+3+4 now). Fast, memoised. */
export function minMissing(hand: CardType[], rules: Rules): number {
  const key = `${rules.jokerCap}|${[...hand].sort((a, b) => a - b).join(',')}`;
  const hit = missingCache.get(key);
  if (hit !== undefined) return hit;
  const missing = missingOf(prepare(hand, rules.jokerCap));
  if (missingCache.size > 200_000) missingCache.clear();
  missingCache.set(key, missing);
  return missing;
}

/**
 * Best full grouping for display.
 * `live[t]` = unseen copies of card type t; used to break ties between
 * equally-close groupings (prefer melds whose missing cards are still live).
 */
export function bestGrouping(hand: CardType[], rules: Rules, live?: number[]): Grouping {
  const tables = buildTables(prepare(hand, rules.jokerCap));
  const { used, combos } = searchMax(tables, hand.length, false);

  let best: Combo | null = null;
  let bestScore: number[] = [];
  for (const combo of combos) {
    const score = scoreCombo(combo, hand, live);
    if (!best || lexGreater(score, bestScore)) {
      best = combo;
      bestScore = score;
    }
  }

  const slots: Slot[] = (best ?? [tables.p4[0][0], tables.p3[0][0], tables.p3[0][0]]).map((e) => {
    const positions: number[] = [];
    for (let i = 0; i < hand.length; i++) if (e.mask & (1 << i)) positions.push(i);
    return { positions, cards: positions.map((i) => hand[i]), shape: e.shape };
  });
  const usedMask = slots.reduce((m, s) => s.positions.reduce((mm, p) => mm | (1 << p), m), 0);
  const loose: number[] = [];
  for (let i = 0; i < hand.length; i++) if (!(usedMask & (1 << i))) loose.push(i);

  // Display: complete melds first, then by fewest missing, 4-slot before 3-slot.
  slots.sort((x, y) => x.shape.missing - y.shape.missing || y.shape.target - x.shape.target);

  return {
    slots,
    loose,
    looseCards: loose.map((i) => hand[i]),
    used,
    missing: HAND_SIZE - used,
  };
}

function scoreCombo(combo: Combo, hand: CardType[], live?: number[]): number[] {
  let deadSlots = 0;
  let complete = 0;
  const outs = new Set<CardType>();
  let jokerOut = false;
  for (const e of combo) {
    const s = e.shape;
    if (s.missing === 0) {
      complete++;
      continue;
    }
    let liveHere = 0;
    for (const c of s.needs) {
      const l = live ? live[c] : 1;
      if (l > 0) {
        liveHere += l;
        outs.add(c);
      }
    }
    if (s.jokerHelps && (live ? live[JOKER] > 0 : true)) {
      liveHere++;
      jokerOut = true;
    }
    if (liveHere === 0) deadSlots++;
  }
  let liveOuts = 0;
  for (const c of outs) liveOuts += live ? live[c] : 1;
  if (jokerOut) liveOuts += live ? live[JOKER] : 1;

  // Keep low-value cards loose when everything else ties (less to lose if someone closes).
  let usedMask = 0;
  for (const e of combo) usedMask |= e.mask;
  let loosePoints = 0;
  for (let i = 0; i < hand.length; i++) if (!(usedMask & (1 << i))) loosePoints += cardPoints(hand[i]);

  return [-deadSlots, liveOuts, complete, -loosePoints];
}

function lexGreater(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
}

/** For tests/benchmarks. */
export function clearSolverCaches(): void {
  shapeCache.clear();
  missingCache.clear();
}
