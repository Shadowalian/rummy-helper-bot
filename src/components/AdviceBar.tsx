import { ArrowDownToLine, Flame, Hand, Trophy } from 'lucide-react';
import { Report } from '../core/advisor.js';
import { GameState } from '../core/deckState.js';
import { HAND_SIZE } from '../core/solver.js';
import { CardText } from './PlayingCard.js';
import type { Action } from '../useGame.js';

/** One line that says what to do right now. The take button lives here. */
export function AdviceBar({ game, report, dispatch }: { game: GameState; report: Report; dispatch: (a: Action) => void }) {
  const n = game.hand.length;

  // 11 cards: close or throw
  if (report.discard?.length) {
    const best = report.discard[0];
    if (best.missing === 0) {
      return (
        <Banner tone="win" icon={<Trophy className="h-5 w-5" />}>
          <b>Close now.</b> Throw <CardText card={best.card} plain /> and lay down.
        </Banner>
      );
    }
    return (
      <Banner tone="info" icon={<ArrowDownToLine className="h-5 w-5 rotate-180" />}>
        Throw <CardText card={best.card} /> → {best.missing} away, {best.outs} outs
      </Banner>
    );
  }

  if (n < HAND_SIZE) {
    return (
      <Banner tone="info" icon={<Hand className="h-5 w-5" />}>
        Tap {HAND_SIZE - n} more card{HAND_SIZE - n === 1 ? '' : 's'} for your hand.
      </Banner>
    );
  }

  if (report.canClose) {
    return (
      <Banner tone="win" icon={<Trophy className="h-5 w-5" />}>
        <b>Ready.</b> Lay down on your turn.
      </Banner>
    );
  }

  const t = report.take;
  if (t && game.lastDiscard !== null) {
    const hot = t.verdict === 'take';
    return (
      <button
        type="button"
        onClick={() => dispatch({ type: 'take' })}
        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition active:scale-[0.98] ${
          hot ? 'bg-hot text-onhot shadow-[0_6px_20px_-8px_rgb(var(--hot))]' : 'border border-line bg-panel text-ink'
        }`}
      >
        {hot ? <Flame className="h-5 w-5 shrink-0" /> : <ArrowDownToLine className="h-5 w-5 shrink-0 text-muted" />}
        <span className="min-w-0 flex-1 leading-tight">
          {hot ? (
            <>
              <b className="font-display text-lg uppercase tracking-wide">Take <CardText card={game.lastDiscard} plain /></b>
              <span className="block text-[12px] opacity-90">
                {t.missingAfter === 0 ? 'You can close' : `${t.missingAfter} away`}
                {t.discardAfter !== null && (
                  <>
                    , then throw <CardText card={t.discardAfter} plain />
                  </>
                )}
              </span>
            </>
          ) : t.verdict === 'maybe' ? (
            <>
              <b>Maybe take {label(game.lastDiscard)}</b>
              <span className="block text-[12px] text-muted">
                Same distance, outs {t.outsNow} → {t.outsAfter}
              </span>
            </>
          ) : (
            <>
              <span>
                Skip {label(game.lastDiscard)}. Draw from the deck.
              </span>
              <span className="block text-[12px] text-muted">Tap here if you picked it up anyway</span>
            </>
          )}
        </span>
      </button>
    );
  }

  return (
    <Banner tone="info" icon={<Hand className="h-5 w-5" />}>
      Tap each card an opponent throws. On your turn, switch to <b>I drew</b>.
    </Banner>
  );
}

const label = (c: number) => <CardText card={c} />;

function Banner({ tone, icon, children }: { tone: 'info' | 'win'; icon: React.ReactNode; children: React.ReactNode }) {
  const cls = tone === 'win' ? 'bg-good text-ongood' : 'border border-line bg-panel text-ink';
  return (
    <div className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${cls}`} role="status">
      <span className={tone === 'win' ? '' : 'text-brass'}>{icon}</span>
      <span className="min-w-0 flex-1 leading-tight">{children}</span>
    </div>
  );
}
