/**
 * Per-chat game state and the actions a tap can trigger.
 * Every mutating action snapshots first, so one "Undo" fixes any mis-tap.
 */

import { CardType, cardLabel } from './cards.js';
import { copiesInShoe } from './probability.js';
import { DEFAULT_RULES, HAND_SIZE, Rules } from './solver.js';

export type Mode =
  | 'hand' // tapping cards builds your starting hand
  | 'opp' // tapping logs an opponent's discard (default between your turns)
  | 'draw' // tapping = the card you drew from the deck
  | 'discard' // tapping one of your cards discards it
  | 'settings';

export const MAX_HAND = HAND_SIZE + 1;

interface Snapshot {
  hand: CardType[];
  seen: CardType[];
  lastDiscard: CardType | null;
  mode: Mode;
}

export interface GameState {
  rules: Rules;
  hand: CardType[];
  /** Every card seen face-up this round (all discards), in order. */
  seen: CardType[];
  /** Top of the discard pile if it was just thrown by an opponent (can be taken). */
  lastDiscard: CardType | null;
  mode: Mode;
  /** Mode to return to when leaving settings. */
  prevMode?: Mode;
  history: Snapshot[];
  panelMessageId?: number;
}

export function newGame(rules: Rules = DEFAULT_RULES): GameState {
  return { rules: { ...rules }, hand: [], seen: [], lastDiscard: null, mode: 'hand', history: [] };
}

export type Result = { ok: true; msg?: string } | { ok: false; msg: string };

const ok = (msg?: string): Result => ({ ok: true, msg });
const fail = (msg: string): Result => ({ ok: false, msg });

function snapshot(s: GameState): void {
  s.history.push({ hand: [...s.hand], seen: [...s.seen], lastDiscard: s.lastDiscard, mode: s.mode });
  if (s.history.length > 40) s.history.shift();
}

const count = (arr: CardType[], t: CardType) => arr.reduce((n, c) => n + (c === t ? 1 : 0), 0);

/** Copies of `t` not yet in your hand or seen. */
export function remaining(s: GameState, t: CardType): number {
  return copiesInShoe(s.rules, t) - count(s.hand, t) - count(s.seen, t);
}

function removeOne(arr: CardType[], t: CardType, fromEnd = false): boolean {
  const i = fromEnd ? arr.lastIndexOf(t) : arr.indexOf(t);
  if (i < 0) return false;
  arr.splice(i, 1);
  return true;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export function addToHand(s: GameState, t: CardType): Result {
  if (s.hand.length >= MAX_HAND) return fail(`Hand already has ${MAX_HAND} cards`);
  if (remaining(s, t) <= 0) return fail(`No ${cardLabel(t)} left — check decks/jokers in ⚙️`);
  snapshot(s);
  s.hand.push(t);
  if (s.mode === 'hand' && s.hand.length >= HAND_SIZE) s.mode = s.hand.length > HAND_SIZE ? 'discard' : 'opp';
  return ok();
}

export function setHand(s: GameState, cards: CardType[]): Result {
  if (cards.length > MAX_HAND) return fail(`That's ${cards.length} cards — max ${MAX_HAND}`);
  const trial: GameState = { ...s, hand: [] };
  for (const c of cards) {
    if (remaining(trial, c) <= 0) return fail(`Too many ${cardLabel(c)} for ${s.rules.decks} deck(s)`);
    trial.hand.push(c);
  }
  snapshot(s);
  s.hand = [...cards];
  s.mode = cards.length > HAND_SIZE ? 'discard' : cards.length === HAND_SIZE ? 'opp' : 'hand';
  return ok();
}

export function backspaceHand(s: GameState): Result {
  if (!s.hand.length) return fail('Hand is empty');
  snapshot(s);
  s.hand.pop();
  return ok();
}

export function clearHand(s: GameState): Result {
  snapshot(s);
  s.hand = [];
  s.mode = 'hand';
  return ok();
}

/** Opponent threw `t` face up. */
export function logOpponentDiscard(s: GameState, t: CardType): Result {
  if (remaining(s, t) <= 0) return fail(`All ${cardLabel(t)} already accounted for`);
  snapshot(s);
  s.seen.push(t);
  s.lastDiscard = t;
  return ok();
}

/** You drew `t` from the deck. */
export function drewFromDeck(s: GameState, t: CardType): Result {
  if (s.hand.length >= MAX_HAND) return fail('You already have 11 — discard first');
  if (remaining(s, t) <= 0) return fail(`No ${cardLabel(t)} left`);
  snapshot(s);
  s.hand.push(t);
  s.lastDiscard = null;
  s.mode = 'discard';
  return ok();
}

/** You picked up the top discard. */
export function takeLastDiscard(s: GameState): Result {
  if (s.lastDiscard === null) return fail('No discard to take');
  if (s.hand.length >= MAX_HAND) return fail('You already have 11 — discard first');
  snapshot(s);
  const t = s.lastDiscard;
  removeOne(s.seen, t, true);
  s.hand.push(t);
  s.lastDiscard = null;
  s.mode = 'discard';
  return ok(`Took ${cardLabel(t)}`);
}

/** You discarded `t` from your hand. */
export function myDiscard(s: GameState, t: CardType): Result {
  if (!s.hand.includes(t)) return fail(`${cardLabel(t)} is not in your hand`);
  snapshot(s);
  removeOne(s.hand, t);
  s.seen.push(t);
  s.lastDiscard = null; // your own discard — you can't take it back
  s.mode = s.hand.length > HAND_SIZE ? 'discard' : 'opp';
  return ok(`Discarded ${cardLabel(t)}`);
}

export function setMode(s: GameState, mode: Mode): void {
  if (mode === 'settings' && s.mode !== 'settings') s.prevMode = s.mode;
  s.mode = mode;
}

export function leaveSettings(s: GameState): void {
  s.mode = s.prevMode && s.prevMode !== 'settings' ? s.prevMode : 'opp';
}

export function newRound(s: GameState): Result {
  snapshot(s);
  s.hand = [];
  s.seen = [];
  s.lastDiscard = null;
  s.mode = 'hand';
  return ok('New round');
}

export function undo(s: GameState): Result {
  const prev = s.history.pop();
  if (!prev) return fail('Nothing to undo');
  s.hand = prev.hand;
  s.seen = prev.seen;
  s.lastDiscard = prev.lastDiscard;
  s.mode = prev.mode;
  return ok('Undone');
}

export function updateRules(s: GameState, patch: Partial<Rules>): Result {
  const next = { ...s.rules, ...patch };
  // Shrinking the shoe must not leave impossible counts.
  const trial: GameState = { ...s, rules: next };
  for (const t of new Set([...s.hand, ...s.seen])) {
    if (remaining(trial, t) < 0) return fail(`You already hold/saw more ${cardLabel(t)} than that allows`);
  }
  s.rules = next;
  return ok();
}
