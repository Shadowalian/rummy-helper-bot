import { Sparkles } from 'lucide-react';
import { CardType, JOKER, SUIT_SYMBOLS, rankLabel, rankOf, suitOf } from '../core/cards.js';

export const isRed = (c: CardType) => c !== JOKER && (suitOf(c) === 1 || suitOf(c) === 2);

const SIZES = {
  xs: 'w-[26px] h-[36px] text-[11px] rounded-[4px]',
  sm: 'w-[38px] h-[52px] text-[15px] rounded-[6px]',
  md: 'w-[46px] h-[64px] text-[18px] rounded-[7px]',
} as const;

const SUIT_SIZE = { xs: 'text-[12px]', sm: 'text-[18px]', md: 'text-[22px]' } as const;

export type CardSize = keyof typeof SIZES;

/** A small ivory card face: rank in the corner, suit in the middle. */
export function PlayingCard({ card, size = 'sm', className = '' }: { card: CardType; size?: CardSize; className?: string }) {
  const base = `${SIZES[size]} relative shrink-0 select-none bg-card border border-black/10 shadow-[0_1px_0_rgba(0,0,0,0.18)] font-display font-bold leading-none ${className}`;
  if (card === JOKER) {
    return (
      <div className={`${base} flex flex-col items-center justify-center gap-0.5 text-brass`} aria-label="Joker">
        <Sparkles className={size === 'xs' ? 'h-3 w-3' : 'h-4 w-4'} strokeWidth={2.5} />
        {size !== 'xs' && <span className="text-[9px] tracking-wider text-cardblack">JKR</span>}
      </div>
    );
  }
  const color = isRed(card) ? 'text-cardred' : 'text-cardblack';
  const rank = rankLabel(rankOf(card));
  const suit = SUIT_SYMBOLS[suitOf(card)];
  if (size === 'xs') {
    return (
      <div className={`${base} ${color} flex flex-col items-center justify-center`} aria-label={rank + suit}>
        <span>{rank}</span>
        <span className="-mt-px text-[10px]">{suit}</span>
      </div>
    );
  }
  return (
    <div className={`${base} ${color}`} aria-label={rank + suit}>
      <span className="absolute left-[4px] top-[4px] tracking-tight">{rank}</span>
      <span className={`absolute bottom-[3px] right-[4px] ${SUIT_SIZE[size]}`}>{suit}</span>
    </div>
  );
}

/** Dashed empty slot in a meld. */
export function GhostSlot({ size = 'sm' }: { size?: CardSize }) {
  return (
    <div
      className={`${SIZES[size]} shrink-0 border-[1.5px] border-dashed border-muted/60 bg-felt/40 flex items-center justify-center text-muted font-display`}
      aria-label="missing card"
    >
      ?
    </div>
  );
}

/** Inline "9♥" label with suit color, for chips and text. */
export function CardText({ card, struck = false, plain = false }: { card: CardType; struck?: boolean; plain?: boolean }) {
  if (card === JOKER)
    return (
      <span className={`inline-flex items-center gap-0.5 font-semibold ${plain ? '' : 'text-brass'} ${struck ? 'line-through opacity-50' : ''}`}>
        <Sparkles className="h-3 w-3" />
        JKR
      </span>
    );
  const color = plain ? '' : isRed(card) ? 'text-suitred' : 'text-ink';
  return (
    <span className={`font-semibold ${color} ${struck ? 'line-through opacity-50' : ''}`}>
      {rankLabel(rankOf(card))}
      {SUIT_SYMBOLS[suitOf(card)]}
    </span>
  );
}
