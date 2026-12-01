/**
 * Card counting and draw odds.
 *
 * "Unseen" = every card in the shoe minus your hand minus every card you have
 * seen face-up (all discards, including ones an opponent later picked up).
 * Opponents' hidden cards are still unseen to you, so they stay in the pool.
 */

import { CardType, JOKER, TYPE_COUNT, rankOf, suitOf } from './cards.js';
import { HAND_SIZE, Prepared, Rules, canPlace, missingOf, prepare, withCard } from './solver.js';

export function copiesInShoe(rules: Rules, t: CardType): number {
  return t === JOKER ? rules.jokers : rules.decks;
}

/** live[t] = unseen copies of card type t (never negative). */
export function liveCounts(rules: Rules, hand: CardType[], seen: CardType[]): number[] {
  const live = new Array<number>(TYPE_COUNT);
  for (let t = 0; t < TYPE_COUNT; t++) live[t] = copiesInShoe(rules, t);
  for (const c of hand) live[c]--;
  for (const c of seen) live[c]--;
  for (let t = 0; t < TYPE_COUNT; t++) if (live[t] < 0) live[t] = 0;
  return live;
}

export const totalLive = (live: number[]): number => live.reduce((a, b) => a + b, 0);

/**
 * P(at least one out in your next `draws` draws), hypergeometric
 * (draws without replacement from the unseen pool).
 */
export function hitProbability(outs: number, unseen: number, draws: number): number {
  if (outs <= 0 || unseen <= 0) return 0;
  if (outs >= unseen) return 1;
  let miss = 1;
  for (let i = 0; i < draws; i++) {
    const pool = unseen - i;
    if (pool <= 0) return 1;
    miss *= Math.max(0, pool - outs) / pool;
  }
  return 1 - miss;
}

export interface Out {
  card: CardType;
  live: number;
}

/**
 * Exact outs: every card type that, if you drew it, would bring you closer to
 * closing (after your best discard). Computed by re-solving hand + card, which
 * is cheap because only the new card's combinations are analysed.
 */
export function exactOuts(hand: CardType[], rules: Rules, live: number[]): { base: number; outs: Out[]; total: number } {
  return exactOutsPrepared(prepare(hand, rules.jokerCap), live);
}

export function exactOutsPrepared(
  p: Prepared,
  live: number[],
  knownMissing?: number,
): { base: number; outs: Out[]; total: number } {
  const base = knownMissing ?? missingOf(p);
  const target = HAND_SIZE - base + 1;
  const outs: Out[] = [];
  let total = 0;
  if (base === 0) return { base, outs, total };
  const related = relatedTypes(p.cards);
  // All unrelated naturals can only sit in a slot next to jokers, so they are
  // interchangeable: one probe answers for all of them.
  let unrelatedHelps: boolean | null = null;
  for (let t = 0; t < TYPE_COUNT; t++) {
    if (live[t] <= 0) continue;
    let helps: boolean;
    if (related[t]) helps = canPlace(withCard(p, t), target);
    else helps = unrelatedHelps ??= canPlace(withCard(p, t), target);
    if (helps) {
      outs.push({ card: t, live: live[t] });
      total += live[t];
    }
  }
  return { base, outs, total };
}

/**
 * Card types that can share a meld with some natural card already in hand
 * (same rank, or same suit within 3 ranks, ace counted low and high), plus Joker.
 */
function relatedTypes(cards: (CardType | null)[]): boolean[] {
  const rel = new Array<boolean>(TYPE_COUNT).fill(false);
  rel[JOKER] = true;
  for (const c of cards) {
    if (c === null || c === JOKER) continue;
    const r = rankOf(c);
    const s = suitOf(c);
    for (let su = 0; su < 4; su++) rel[su * 13 + r - 1] = true;
    const positions = r === 1 ? [1, 14] : [r];
    for (const pos of positions) {
      for (let q = pos - 3; q <= pos + 3; q++) {
        if (q < 1 || q > 14) continue;
        const rank = q === 14 ? 1 : q;
        rel[s * 13 + rank - 1] = true;
      }
    }
  }
  return rel;
}
