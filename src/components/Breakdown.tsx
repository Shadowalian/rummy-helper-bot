import { CheckCircle2, CircleDashed, Skull } from 'lucide-react';
import { Report } from '../core/advisor.js';
import { CardType, JOKER, sortCards } from '../core/cards.js';
import { Slot } from '../core/solver.js';
import { CardText, GhostSlot, PlayingCard } from './PlayingCard.js';

function NeedChips({ needs, live, jokerHelps, hand }: { needs: CardType[]; live: number[]; jokerHelps: boolean; hand: CardType[] }) {
  if (needs.length > 8) return <span className="text-muted">any card</span>;
  const shown = needs.filter((c) => !hand.includes(c));
  const items = jokerHelps && live[JOKER] > 0 ? [...shown, JOKER] : shown;
  if (!items.length) return <span className="text-muted">no cards left</span>;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
      {items.map((c) => (
        <span key={c} className="inline-flex items-baseline gap-0.5 whitespace-nowrap">
          <CardText card={c} struck={live[c] <= 0} />
          {live[c] > 0 && <span className="text-[10px] text-muted tabular">×{live[c]}</span>}
        </span>
      ))}
    </span>
  );
}

function MeldRow({ slot, live, hand }: { slot: Slot; live: number[]; hand: CardType[] }) {
  const sh = slot.shape;
  const complete = sh.missing === 0;
  const dead = !complete && sh.needs.every((c) => live[c] <= 0) && !(sh.jokerHelps && live[JOKER] > 0);
  const Icon = complete ? CheckCircle2 : dead ? Skull : CircleDashed;
  const iconColor = complete ? 'text-good' : dead ? 'text-hot' : 'text-brass';

  return (
    <div className="flex items-center gap-3 py-1.5">
      <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} strokeWidth={2.5} aria-hidden />
      <div className="flex shrink-0 gap-1">
        {sh.layout.map((c, i) => (c === null ? <GhostSlot key={i} /> : <PlayingCard key={i} card={c} />))}
      </div>
      <div className="min-w-0 flex-1 text-[12px] leading-snug">
        <div className="font-display text-[13px] font-semibold uppercase tracking-wide text-muted">
          {sh.size === 0 ? `Open ${sh.target}-meld` : sh.title}
        </div>
        {complete ? (
          <div className="font-medium text-good">Complete</div>
        ) : dead ? (
          <div className="font-medium text-hot">Dead: every card it needs is gone</div>
        ) : (
          <NeedChips needs={sh.needs} live={live} jokerHelps={sh.jokerHelps} hand={hand} />
        )}
      </div>
    </div>
  );
}

function pct(p: number) {
  if (p >= 0.995) return '99%';
  if (p > 0 && p < 0.01) return '<1%';
  return `${Math.round(p * 100)}%`;
}

export function Breakdown({ report, hand }: { report: Report; hand: CardType[] }) {
  const g = report.grouping;
  const full = hand.length >= 10;

  if (!hand.length) {
    return (
      <div className="rounded-xl border border-line bg-panel px-4 py-6 text-center text-muted">
        <p className="font-display text-lg font-semibold uppercase tracking-wide text-ink">Deal yourself in</p>
        <p className="mt-1">Tap your 10 cards below, or paste them: 7h 8h 9h jk…</p>
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-line bg-panel px-3 py-1.5" aria-label="Best grouping">
      <div className="divide-y divide-line">
        {g.slots.map((slot, i) => (
          <MeldRow key={i} slot={slot} live={report.live} hand={hand} />
        ))}
        {g.looseCards.length > 0 && (
          <div className="flex items-center gap-3 py-1.5">
            <span className="w-4 shrink-0" />
            <div className="flex flex-wrap gap-1">
              {sortCards(g.looseCards).map((c, i) => (
                <PlayingCard key={i} card={c} size="xs" className="opacity-80" />
              ))}
            </div>
            <span className="font-display text-[13px] font-semibold uppercase tracking-wide text-muted">Loose</span>
          </div>
        )}
      </div>

      {full && g.missing > 0 && hand.length === 10 && (
        <div className="mt-1 grid grid-cols-4 gap-2 border-t border-line pt-2 pb-1 text-center tabular">
          <Stat label="outs" value={String(report.outsTotal)} sub={`of ${report.unseen}`} strong />
          {report.odds.map((o) => (
            <Stat key={o.draws} label={o.draws === 1 ? 'next draw' : `${o.draws} draws`} value={pct(o.p)} bar={o.p} />
          ))}
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, sub, strong, bar }: { label: string; value: string; sub?: string; strong?: boolean; bar?: number }) {
  return (
    <div className="min-w-0">
      <div className={`font-display text-[22px] font-bold leading-none ${strong ? 'text-brass' : 'text-ink'}`}>
        {value}
        {sub && <span className="ml-1 text-[11px] font-semibold text-muted">{sub}</span>}
      </div>
      {bar !== undefined && (
        <div className="mx-auto mt-1 h-1 w-full overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-brass" style={{ width: `${Math.round(bar * 100)}%` }} />
        </div>
      )}
      <div className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-muted">{label}</div>
    </div>
  );
}
