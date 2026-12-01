import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, SlidersHorizontal, Sparkles, Undo2 } from 'lucide-react';
import { CardType } from './core/cards.js';
import { HAND_SIZE } from './core/solver.js';
import { AdviceBar } from './components/AdviceBar.js';
import { Breakdown } from './components/Breakdown.js';
import { CardGrid, HandStrip, HandTools, MODE_HINT, ModeTabs, PileStrip, ThrowPicker } from './components/Picker.js';
import { SettingsSheet } from './components/SettingsSheet.js';
import { Flash, useGame } from './useGame.js';

export default function App() {
  const { game, report, flash, example, dispatch, tap } = useGame();
  const [settings, setSettings] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);

  useEffect(() => {
    if (!confirmNew) return;
    const t = setTimeout(() => setConfirmNew(false), 2500);
    return () => clearTimeout(t);
  }, [confirmNew]);

  // Stars on the grid: cards that bring you closer (opp threw / I drew modes).
  const stars = useMemo(() => {
    if (game.mode !== 'opp' && game.mode !== 'draw') return new Set<CardType>();
    return new Set(report.outs.map((o) => o.card));
  }, [game.mode, report.outs]);

  const missing = report.missing;
  const full = game.hand.length >= HAND_SIZE;

  return (
    <div className="mx-auto flex min-h-full max-w-6xl flex-col gap-3 gutter pt-3 pb-[max(16px,env(safe-area-inset-bottom,0px))]">
      {/* Header: distance to closing is the headline */}
      <header className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            <Sparkles className="h-3.5 w-3.5 text-brass" />
            Meld Radar
            <button
              type="button"
              onClick={() => setSettings(true)}
              className="ml-1 whitespace-nowrap rounded-md border border-line px-1.5 py-0.5 normal-case tracking-normal text-muted hover:text-ink"
            >
              {game.rules.decks} deck{game.rules.decks > 1 ? 's' : ''} · {game.rules.jokers} jokers
            </button>
          </div>
          <div className="mt-0.5 flex items-end gap-3">
            <h1 className="font-display text-[30px] font-bold uppercase leading-none tracking-wide">
              {!full ? `${game.hand.length} / ${HAND_SIZE} cards` : missing === 0 ? 'Ready to close' : missing === 1 ? '1 card away' : `${missing} cards away`}
            </h1>
          </div>
          {full && (
            <div className="mt-1.5 flex gap-1" aria-hidden>
              {Array.from({ length: HAND_SIZE }, (_, i) => (
                <span key={i} className={`h-1.5 flex-1 rounded-full ${i < HAND_SIZE - missing ? (missing === 0 ? 'bg-good' : 'bg-brass') : 'bg-line'}`} />
              ))}
            </div>
          )}
        </div>
        <div className="flex shrink-0 gap-1.5">
          <IconButton label="Undo" onClick={() => dispatch({ type: 'undo' })} disabled={!game.history.length}>
            <Undo2 className="h-5 w-5" />
          </IconButton>
          <IconButton label="House rules" onClick={() => setSettings(true)}>
            <SlidersHorizontal className="h-5 w-5" />
          </IconButton>
          <button
            type="button"
            onClick={() => {
              if (confirmNew) {
                dispatch({ type: 'newRound' });
                setConfirmNew(false);
              } else setConfirmNew(true);
            }}
            className={`flex h-10 items-center gap-1 rounded-xl px-2.5 text-[12px] font-semibold transition active:scale-95 ${
              confirmNew ? 'bg-hot text-onhot' : 'border border-line bg-panel text-muted'
            }`}
            aria-label="New round"
          >
            <RotateCcw className="h-4 w-4" />
            {confirmNew ? 'Tap again' : 'New'}
          </button>
        </div>
      </header>

      {example && (
        <div className="flex items-center gap-2 rounded-xl border border-dashed border-brass/60 px-3 py-2 text-[12px]">
          <span className="min-w-0 flex-1">This is an example hand. Start a round to enter yours.</span>
          <button type="button" onClick={() => dispatch({ type: 'newRound' })} className="shrink-0 rounded-lg bg-brass px-2.5 py-1 font-semibold text-felt active:scale-95">
            Start my round
          </button>
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start">
        {/* Left: what you have */}
        <div className="flex min-w-0 flex-col gap-3">
          <Breakdown report={report} hand={game.hand} />
          <AdviceBar game={game} report={report} dispatch={dispatch} />
        </div>

        {/* Right: what you tap */}
        <div className="flex min-w-0 flex-col gap-2.5">
          <ModeTabs mode={game.mode} dispatch={dispatch} />
          <HandStrip game={game} dispatch={dispatch} />
          <p className="text-[12px] text-muted">{MODE_HINT[game.mode]}</p>
          {game.mode === 'hand' && <HandTools dispatch={dispatch} />}
          {game.mode === 'discard' ? <ThrowPicker game={game} report={report} onTap={tap} /> : <CardGrid game={game} stars={stars} onTap={tap} />}
          <PileStrip seen={game.seen} />
          <p className="hidden text-[11px] text-muted lg:block">
            Keyboard: type a card like <kbd>7h</kbd>, <kbd>10s</kbd>, <kbd>qd</kbd> or <kbd>jk</kbd>. Backspace undoes.
          </p>
        </div>
      </div>

      {settings && <SettingsSheet rules={game.rules} dispatch={dispatch} onClose={() => setSettings(false)} />}
      <Toast flash={flash} />
    </div>
  );
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-panel text-ink transition active:scale-90 disabled:opacity-35"
    >
      {children}
    </button>
  );
}

function Toast({ flash }: { flash: Flash | null }) {
  const [shown, setShown] = useState<Flash | null>(null);
  useEffect(() => {
    if (!flash) return;
    setShown(flash);
    const t = setTimeout(() => setShown(null), flash.tone === 'error' ? 2600 : 1600);
    return () => clearTimeout(t);
  }, [flash]);
  if (!shown) return null;
  const tone = shown.tone === 'error' ? 'bg-hot text-onhot' : shown.tone === 'hot' ? 'bg-brass text-felt' : 'bg-ink text-felt';
  return (
    <div
      key={shown.id}
      role="status"
      className={`pop pointer-events-none fixed left-1/2 z-40 -translate-x-1/2 rounded-full px-4 py-2 text-[13px] font-semibold shadow-lg ${tone}`}
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
    >
      {shown.text}
    </div>
  );
}
