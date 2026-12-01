/**
 * Card model.
 *
 * A card *type* is a small integer so hands, deck counts and caches stay cheap:
 *   0..51  natural cards: suit * 13 + (rank - 1), rank 1 = Ace … 13 = King
 *   52     Joker
 * With two decks a hand may hold the same type twice; everything works on
 * multisets of types.
 */

export type CardType = number;

export const JOKER: CardType = 52;
export const TYPE_COUNT = 53;
export const NATURAL_TYPES: CardType[] = Array.from({ length: 52 }, (_, i) => i);

export const SUIT_SYMBOLS = ['♠', '♥', '♦', '♣'] as const;
const SUIT_LETTERS = ['s', 'h', 'd', 'c'] as const;
const RANK_LABELS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export const rankOf = (t: CardType): number => (t % 13) + 1;
export const suitOf = (t: CardType): number => Math.floor(t / 13);
export const makeCard = (rank: number, suit: number): CardType => suit * 13 + (rank - 1);
export const isJoker = (t: CardType): boolean => t === JOKER;

export const rankLabel = (rank: number): string => RANK_LABELS[rank === 14 ? 1 : rank];

export function cardLabel(t: CardType): string {
  if (t === JOKER) return '🃏';
  return rankLabel(rankOf(t)) + SUIT_SYMBOLS[suitOf(t)];
}

/** Penalty points if the card is stuck in your hand (used only as a tie-break). */
export function cardPoints(t: CardType): number {
  if (t === JOKER) return 25;
  const r = rankOf(t);
  if (r === 1) return 11;
  return r >= 10 ? 10 : r;
}

/** Stable display order: by suit, then rank; jokers last. */
export function sortCards(cards: CardType[]): CardType[] {
  return [...cards].sort((a, b) => a - b);
}

const SUIT_ALIASES: Record<string, number> = {
  s: 0, '♠': 0, '♤': 0,
  h: 1, '♥': 1, '♡': 1,
  d: 2, '♦': 2, '♢': 2,
  c: 3, '♣': 3, '♧': 3,
};
const RANK_ALIASES: Record<string, number> = {
  a: 1, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9,
  '10': 10, t: 10, j: 11, q: 12, k: 13,
};
const JOKER_WORDS = new Set(['jk', 'jo', 'joker', 'jkr', 'x', '*', '🃏', 'w']);

/** Parse one token such as "7h", "10s", "TS", "Q♦", "jk". Returns null if invalid. */
export function parseCard(token: string): CardType | null {
  const s = token.trim().toLowerCase().replace(/\uFE0F/g, '');
  if (!s) return null;
  if (JOKER_WORDS.has(s)) return JOKER;
  const suitChar = [...s].pop()!;
  const suit = SUIT_ALIASES[suitChar];
  if (suit === undefined) return null;
  const rankPart = s.slice(0, s.length - suitChar.length);
  const rank = RANK_ALIASES[rankPart];
  if (rank === undefined) return null;
  return makeCard(rank, suit);
}

/**
 * Parse free text like "7h 8h 9h, ks kd kc jk 2c 3c 4c".
 * Also accepts tokens glued together: "7h8h9h".
 */
export function parseCards(text: string): { cards: CardType[]; bad: string[] } {
  const cards: CardType[] = [];
  const bad: string[] = [];
  const tokens = text.split(/[\s,;]+/).filter(Boolean);
  for (const tok of tokens) {
    const single = parseCard(tok);
    if (single !== null) {
      cards.push(single);
      continue;
    }
    // Try splitting glued tokens: rank(1-2 chars) + suit char, or joker words.
    const clean = tok.toLowerCase().replace(/\uFE0F/g, '');
    const glued = clean.match(/(10|[a2-9tjqk1])[shdc♠♥♦♣♤♡♢♧]|jk|🃏/g);
    if (glued && glued.join('').length === clean.length) {
      for (const g of glued) cards.push(parseCard(g)!);
    } else {
      bad.push(tok);
    }
  }
  return { cards, bad };
}

export const SUIT_LETTER = SUIT_LETTERS;
