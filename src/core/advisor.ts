/**
 * Turns game state into advice: best grouping, outs, odds, which card to
 * discard and whether to grab the opponent's discard.
 */

import { CardType, cardPoints } from './cards.js';
import { GameState } from './deckState.js';
import { Out, exactOuts, exactOutsPrepared, hitProbability, liveCounts, totalLive } from './probability.js';
import { Grouping, HAND_SIZE, Rules, bestGrouping, canPlace, missingOf, prepare, withoutPosition } from './solver.js';

export interface DiscardOption {
  card: CardType;
  missing: number; // after discarding it
  outs: number; // live outs afterwards
}

export interface TakeAdvice {
  card: CardType;
  verdict: 'take' | 'maybe' | 'skip';
  missingNow: number;
  missingAfter: number;
  outsNow: number;
  outsAfter: number;
  discardAfter: CardType | null;
}

export interface Report {
  live: number[];
  unseen: number;
  grouping: Grouping;
  missing: number;
  outs: Out[];
  outsTotal: number;
  odds: { draws: number; p: number }[];
  discard?: DiscardOption[]; // when holding 11, best first
  take?: TakeAdvice;
  canClose: boolean;
  ms: number;
}

export function rankDiscards(hand: CardType[], rules: Rules, live: number[]): DiscardOption[] {
  const seen = new Set<CardType>();
  const options: DiscardOption[] = [];
  const full = prepare(hand, rules.jokerCap);
  const usedFull = HAND_SIZE - missingOf(full); // removing a card costs at most one
  for (let i = 0; i < hand.length; i++) {
    const c = hand[i];
    if (seen.has(c)) continue; // identical twin → identical result
    seen.add(c);
    const rest = withoutPosition(full, i);
    const missing = canPlace(rest, usedFull) ? HAND_SIZE - usedFull : HAND_SIZE - usedFull + 1;
    options.push({ card: c, missing, outs: -1, rest } as DiscardOption & { rest: typeof rest });
  }
  // Outs only break ties among the discards that keep you closest to closing.
  const bestMissing = Math.min(...options.map((o) => o.missing));
  for (const o of options as (DiscardOption & { rest?: ReturnType<typeof withoutPosition> })[]) {
    if (o.missing === bestMissing) o.outs = exactOutsPrepared(o.rest!, live, o.missing).total;
    delete o.rest;
  }
  options.sort(
    (a, b) =>
      a.missing - b.missing ||
      b.outs - a.outs ||
      cardPoints(b.card) - cardPoints(a.card), // dump heavier card on ties
  );
  return options;
}

export function adviseTake(hand: CardType[], card: CardType, rules: Rules, live: number[]): TakeAdvice {
  const now = exactOuts(hand, rules, live);
  // You may not throw back the card you just picked up.
  const options = rankDiscards([...hand, card], rules, live).filter((o) => o.card !== card);
  const best = options[0];
  const missingAfter = best ? best.missing : now.base;
  const outsAfter = best ? best.outs : now.total;
  let verdict: TakeAdvice['verdict'] = 'skip';
  if (missingAfter < now.base) verdict = 'take';
  else if (missingAfter === now.base && outsAfter >= now.total + 3) verdict = 'maybe';
  return {
    card,
    verdict,
    missingNow: now.base,
    missingAfter,
    outsNow: now.total,
    outsAfter,
    discardAfter: best ? best.card : null,
  };
}

export function buildReport(s: GameState): Report {
  const t0 = performance.now();
  const live = liveCounts(s.rules, s.hand, s.seen);
  const unseen = totalLive(live);
  const grouping = bestGrouping(s.hand, s.rules, live);

  let outs: Out[] = [];
  let outsTotal = 0;
  let discard: DiscardOption[] | undefined;
  let take: TakeAdvice | undefined;

  if (s.hand.length > HAND_SIZE) {
    discard = rankDiscards(s.hand, s.rules, live);
  } else if (s.hand.length === HAND_SIZE) {
    const r = exactOuts(s.hand, s.rules, live);
    outs = r.outs;
    outsTotal = r.total;
    if (s.lastDiscard !== null && grouping.missing > 0) {
      take = adviseTake(s.hand, s.lastDiscard, s.rules, live);
    }
  }

  const odds = [1, 3, 5].map((draws) => ({ draws, p: hitProbability(outsTotal, unseen, draws) }));
  const canClose = grouping.missing === 0 && s.hand.length >= HAND_SIZE;
  return {
    live,
    unseen,
    grouping,
    missing: grouping.missing,
    outs,
    outsTotal,
    odds,
    discard,
    take,
    canClose,
    ms: performance.now() - t0,
  };
}
