import { memo, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Delete, Eye, Hand, Sparkles, Star, Trash2 } from 'lucide-react';
import { Report } from '../core/advisor.js';
import { CardType, JOKER, SUIT_SYMBOLS, cardLabel, makeCard, parseCards, rankLabel } from '../core/cards.js';
import { GameState, Mode, remaining } from '../core/deckState.js';
import { HAND_SIZE } from '../core/solver.js';
import type { Action } from '../useGame.js';
import { PlayingCard } from './PlayingCard.js';

const MODES: { mode: Mode; label: string; Icon: typeof Hand }[] = [
  { mode: 'hand', label: 'My hand', Icon: Hand },
  { mode: 'opp', label: 'Opp threw', Icon: Eye },
  { mode: 'draw', label: 'I drew', Icon: ArrowDownToLine },
  { mode: 'discard', label: 'I throw', Icon: ArrowUpFromLine },
];

export function ModeTabs({ mode, dispatch }: { mode: Mode; dispatch: (a: Action) => void }) {
  return (
    <div className="grid grid-cols-4 gap-1 rounded-xl bg-panel p-1 border border-line" role="tablist" aria-label="What are you tapping?">
      {MODES.map(({ mode: m, label, Icon }) => {
        const on = m === mode;
        return (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => dispatch({ type: 'mode', mode: m })}
            className={`flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[11px] font-semibold transition active:scale-95 ${
              on ? 'bg-ink text-felt shadow' : 'text-muted hover:text-ink'
            }`}
          >
            <Icon className="h-4 w-4" strokeWidth={2.4} />
            {label}
          </button>
        );
      })}
    </div>
  );
}

const MODE_HINT: Record<Mode, string> = {
  hand: 'Tap a card to add it. Tap a card in your hand strip to remove it.',
  opp: 'Tap each card an opponent throws. ★ = it helps you.',
  draw: 'Tap the card you drew from the deck. ★ = it helps you.',
  discard: 'Tap the card you throw. ★ = best throw.',
  settings: '',
};

/** Full 52 + joker grid. One tap = one action in the current mode. */
export const CardGrid = memo(function CardGrid({
  game,
  stars,
  onTap,
}: {
  game: GameState;
  stars: Set<CardType>;
  onTap: (c: CardType) => void;
}) {
  const inHand = (t: CardType) => game.hand.filter((c) => c === t).length;
  const seen = (t: CardType) => game.seen.filter((c) => c === t).length;

  const cell = (t: CardType, label: React.ReactNode, red: boolean) => {
    const none = remaining(game, t) <= 0;
    const held = inHand(t);
    // Cards you hold aren't "gone", they're yours; only seen-out cards are struck.
    const gone = none && held === 0;
    const star = stars.has(t) && !gone;
    const seenN = seen(t);
    return (
      <button
        key={t}
        type="button"
        disabled={none}
        onClick={() => onTap(t)}
        aria-label={`${t === JOKER ? 'Joker' : cardLabel(t)}${held ? ', in your hand' : ''}${gone ? ', none left' : ''}`}
        className={`relative flex h-11 min-w-0 flex-col items-center justify-center rounded-lg border font-display text-[17px] font-bold leading-none transition-[transform,background-color] duration-75 active:scale-90 ${
          gone
            ? 'border-transparent bg-transparent text-muted/40 line-through'
            : held
              ? `border-brass bg-card ring-2 ring-brass/70 ${none ? 'opacity-60' : ''}`
              : star
                ? 'border-brass bg-card shadow-[0_0_0_1px_rgb(var(--brass)),0_4px_14px_-6px_rgb(var(--brass))]'
                : 'border-black/10 bg-card hover:brightness-95'
        } ${gone ? '' : red ? 'text-cardred' : 'text-cardblack'}`}
      >
        {label}
        {star && <Star className="absolute -right-1 -top-1 h-3.5 w-3.5 fill-brass text-brass" />}
        {held > 0 && <span className="absolute -left-1 -top-1 rounded-full bg-brass px-1 text-[9px] font-sans text-felt">{held > 1 ? held : '✓'}</span>}
        {seenN > 0 && !gone && (
          <span className="absolute bottom-0.5 flex gap-0.5">
            {Array.from({ length: seenN }, (_, i) => (
              <span key={i} className="h-1 w-1 rounded-full bg-muted" />
            ))}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-1.5">
      {[0, 1, 2, 3].map((suit) => {
        const red = suit === 1 || suit === 2;
        return (
          <div key={suit} className="grid grid-cols-7 gap-1 sm:grid-cols-14">
            <div className={`flex h-11 items-center justify-center text-[22px] ${red ? 'text-suitred' : 'text-ink'}`} aria-hidden>
              {SUIT_SYMBOLS[suit]}
            </div>
            {Array.from({ length: 13 }, (_, i) => cell(makeCard(i + 1, suit), rankLabel(i + 1), red))}
          </div>
        );
      })}
      <div className="grid grid-cols-7 gap-1 sm:grid-cols-14">
        <div className="col-span-1" />
        <div className="col-span-3">
          {cell(
            JOKER,
            <span className="flex items-center gap-1 text-brass">
              <Sparkles className="h-4 w-4" />
              <span className="text-[14px] text-cardblack">JOKER</span>
            </span>,
            false,
          )}
        </div>
        <div className="col-span-3 flex items-center pl-1 text-[11px] text-muted sm:col-span-10">
          {remaining(game, JOKER)} of {game.rules.jokers} left
        </div>
      </div>
    </div>
  );
});

/** In "I throw" mode: your 11 cards, best throw first, with what each throw leaves you. */
export function ThrowPicker({ game, report, onTap }: { game: GameState; report: Report; onTap: (c: CardType) => void }) {
  const options = report.discard ?? [...new Set(game.hand)].map((card) => ({ card, missing: -1, outs: -1 }));
  if (!game.hand.length) return <p className="py-6 text-center text-muted">Your hand is empty.</p>;
  return (
    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
      {options.map((o, i) => {
        const best = i === 0 && o.missing >= 0;
        return (
          <button
            key={o.card}
            type="button"
            onClick={() => onTap(o.card)}
            className={`flex flex-col items-center gap-1 rounded-xl border p-1.5 transition active:scale-90 ${
              best ? 'border-brass bg-raised shadow-[0_0_0_1px_rgb(var(--brass))]' : 'border-line bg-panel'
            }`}
          >
            <span className="relative">
              <PlayingCard card={o.card} size="md" />
              {best && <Star className="absolute -right-2 -top-2 h-5 w-5 fill-brass text-brass" />}
            </span>
            {o.missing >= 0 && (
              <span className="text-[10px] leading-tight text-muted tabular">
                {o.missing === 0 ? <b className="text-good">CLOSE</b> : `${o.missing} away`}
                {o.missing > 0 && o.outs >= 0 && <span className="block">{o.outs} outs</span>}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Your hand as a strip; in hand mode tapping removes a card. */
export function HandStrip({ game, dispatch }: { game: GameState; dispatch: (a: Action) => void }) {
  const sorted = [...game.hand].sort((a, b) => a - b);
  const editable = game.mode === 'hand';
  return (
    <div className="flex items-center gap-2">
      <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto py-1" aria-label="Your hand">
        {sorted.map((c, i) => (
          <button
            key={`${c}-${i}`}
            type="button"
            disabled={!editable}
            onClick={() => dispatch({ type: 'removeFromHand', card: c })}
            className={`pop shrink-0 ${editable ? 'active:scale-90' : 'cursor-default'}`}
            aria-label={editable ? 'Remove from hand' : undefined}
          >
            <PlayingCard card={c} size="xs" />
          </button>
        ))}
        {Array.from({ length: Math.max(0, HAND_SIZE - sorted.length) }, (_, i) => (
          <div key={`e${i}`} className="h-[36px] w-[26px] shrink-0 rounded-[4px] border border-dashed border-line" />
        ))}
      </div>
      <span className="font-display text-[15px] font-bold text-muted tabular">
        {game.hand.length}/{HAND_SIZE}
      </span>
    </div>
  );
}

/** Hand-entry tools: paste a whole hand, remove last, clear. */
export function HandTools({ dispatch }: { dispatch: (a: Action) => void }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const { cards, bad } = parseCards(text);
    if (bad.length) return setErr(`Didn't understand: ${bad.join(' ')}`);
    if (!cards.length) return;
    dispatch({ type: 'setHand', cards });
    setText('');
    setErr('');
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-1">
      <div className="flex gap-1.5">
        <input
          id="paste-hand"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type hand: 7h 8h 9h jk qs ks as 2c 3c 4c"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-lg border border-line bg-raised px-3 py-2 text-[13px] text-ink placeholder:text-muted/70"
        />
        <button type="submit" className="rounded-lg bg-ink px-3 text-[13px] font-semibold text-felt active:scale-95">
          Set
        </button>
        <button type="button" onClick={() => dispatch({ type: 'backspace' })} className="rounded-lg border border-line bg-panel px-2.5 text-muted active:scale-95" aria-label="Remove last card">
          <Delete className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => dispatch({ type: 'clearHand' })} className="rounded-lg border border-line bg-panel px-2.5 text-muted active:scale-95" aria-label="Clear hand">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      {err && <p className="text-[12px] text-hot">{err}</p>}
    </form>
  );
}

/** Last discards, newest first. */
export function PileStrip({ seen }: { seen: CardType[] }) {
  if (!seen.length) return null;
  const recent = seen.slice(-12).reverse();
  return (
    <div className="flex items-center gap-2 text-[11px] text-muted">
      <span className="shrink-0 font-semibold uppercase tracking-wider">Pile</span>
      <div className="flex min-w-0 gap-1 overflow-x-auto py-0.5">
        {recent.map((c, i) => (
          <PlayingCard key={i} card={c} size="xs" className={i === 0 ? '' : 'opacity-60'} />
        ))}
      </div>
      <span className="ml-auto shrink-0 tabular">{seen.length} seen</span>
    </div>
  );
}

export { MODE_HINT };
