import { X } from 'lucide-react';
import { Rules } from '../core/solver.js';
import type { Action } from '../useGame.js';

function Choice<T extends number>({ value, options, onPick }: { value: T; options: { v: T; label: string }[]; onPick: (v: T) => void }) {
  return (
    <div className="grid gap-1 rounded-lg border border-line bg-felt p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onPick(o.v)}
          className={`rounded-md py-2 text-[13px] font-semibold transition active:scale-95 ${value === o.v ? 'bg-ink text-felt' : 'text-muted'}`}
          aria-pressed={value === o.v}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SettingsSheet({ rules, dispatch, onClose }: { rules: Rules; dispatch: (a: Action) => void; onClose: () => void }) {
  const set = (patch: Partial<Rules>) => dispatch({ type: 'rules', patch });
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose} role="dialog" aria-modal="true" aria-label="House rules">
      <div
        className="w-full max-w-md rounded-t-2xl border border-line bg-panel p-4 pb-[max(16px,env(safe-area-inset-bottom,0px))] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-xl font-bold uppercase tracking-wide">House rules</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-muted active:scale-90" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex flex-col gap-3 text-[13px]">
          <div className="flex flex-col gap-1">
            <span className="font-semibold">Decks shuffled together</span>
            <Choice value={rules.decks} options={[{ v: 1, label: '1 deck' }, { v: 2, label: '2 decks (3–4 players)' }]} onPick={(v) => set({ decks: v as 1 | 2 })} />
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-semibold">Jokers in the deck</span>
            <Choice value={rules.jokers} options={[0, 1, 2, 3, 4].map((v) => ({ v, label: String(v) }))} onPick={(v) => set({ jokers: v })} />
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-semibold">Jokers allowed in one meld</span>
            <Choice value={rules.jokerCap >= 4 ? 4 : rules.jokerCap} options={[{ v: 4, label: 'Any' }, { v: 1, label: 'Max 1' }]} onPick={(v) => set({ jokerCap: v })} />
          </div>
          <p className="text-[12px] text-muted">
            Sets need different suits. Runs are one suit in order; A-2-3 and Q-K-A count, K-A-2 doesn't. You close with 3 + 3 + 4.
          </p>
        </div>
      </div>
    </div>
  );
}
