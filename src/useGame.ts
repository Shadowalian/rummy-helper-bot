import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { buildReport } from './core/advisor.js';
import { CardType, cardLabel, parseCards } from './core/cards.js';
import {
  GameState,
  Mode,
  Result,
  addToHand,
  backspaceHand,
  clearHand,
  drewFromDeck,
  logOpponentDiscard,
  myDiscard,
  newGame,
  newRound,
  setHand,
  setMode,
  takeLastDiscard,
  undo,
  updateRules,
} from './core/deckState.js';
import { HAND_SIZE, Rules } from './core/solver.js';

export type Action =
  | { type: 'card'; card: CardType }
  | { type: 'removeFromHand'; card: CardType }
  | { type: 'mode'; mode: Mode }
  | { type: 'take' }
  | { type: 'undo' }
  | { type: 'newRound' }
  | { type: 'backspace' }
  | { type: 'clearHand' }
  | { type: 'setHand'; cards: CardType[] }
  | { type: 'rules'; patch: Partial<Rules> }
  | { type: 'dismissExample' };

export interface Flash {
  id: number;
  text: string;
  tone: 'info' | 'error' | 'hot';
}

interface Store {
  game: GameState;
  flash: Flash | null;
  example: boolean;
}

const STORAGE_KEY = 'meld-radar-v1';
const EXAMPLE_HAND = '7h 8h 9h jk 9s 9d jc qc kc 2d';
const EXAMPLE_SEEN = '4s 10d 9c';

function clone(g: GameState): GameState {
  return { ...g, rules: { ...g.rules }, hand: [...g.hand], seen: [...g.seen], history: [...g.history] };
}

function exampleGame(): GameState {
  const g = newGame({ decks: 1, jokers: 2, jokerCap: 4 });
  g.hand = parseCards(EXAMPLE_HAND).cards;
  g.seen = parseCards(EXAMPLE_SEEN).cards;
  g.lastDiscard = g.seen[g.seen.length - 1];
  g.mode = 'opp';
  return g;
}

function load(): Store {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as { game: GameState; example?: boolean };
      if (saved?.game?.rules && Array.isArray(saved.game.hand)) {
        const game = { ...newGame(), ...saved.game, history: [] };
        if (game.mode === 'settings') game.mode = 'opp';
        return { game, flash: null, example: !!saved.example };
      }
    }
  } catch {
    // storage blocked or corrupt → fall through to the example
  }
  return { game: exampleGame(), flash: null, example: true };
}

let flashId = 0;
const flash = (text: string, tone: Flash['tone'] = 'info'): Flash => ({ id: ++flashId, text, tone });

function applyCard(g: GameState, card: CardType): Result {
  switch (g.mode) {
    case 'hand':
      return addToHand(g, card);
    case 'opp':
      return logOpponentDiscard(g, card);
    case 'draw':
      return drewFromDeck(g, card);
    case 'discard':
      return myDiscard(g, card);
    default:
      return { ok: false, msg: 'Pick a mode first' };
  }
}

function reducer(state: Store, action: Action): Store {
  const g = clone(state.game);
  let res: Result = { ok: true };
  let example = state.example;
  let tone: Flash['tone'] = 'info';

  switch (action.type) {
    case 'card': {
      const before = g.mode;
      res = applyCard(g, action.card);
      if (res.ok && before === 'opp') {
        // Instant verdict on the card that just hit the pile.
        const r = buildReport(g);
        if (r.take?.verdict === 'take') {
          res = { ok: true, msg: `${cardLabel(action.card)} helps you. Take it!` };
          tone = 'hot';
        }
      }
      break;
    }
    case 'removeFromHand': {
      if (g.mode === 'discard') res = myDiscard(g, action.card);
      else {
        // Remove one copy (editing your hand).
        const i = g.hand.lastIndexOf(action.card);
        if (i >= 0) {
          g.history.push({ hand: [...g.hand], seen: [...g.seen], lastDiscard: g.lastDiscard, mode: g.mode });
          g.hand.splice(i, 1);
          if (g.hand.length < HAND_SIZE) g.mode = 'hand';
        }
      }
      break;
    }
    case 'mode':
      setMode(g, action.mode);
      break;
    case 'take':
      res = takeLastDiscard(g);
      break;
    case 'undo':
      res = undo(g);
      break;
    case 'newRound':
      res = newRound(g);
      example = false;
      break;
    case 'backspace':
      res = backspaceHand(g);
      break;
    case 'clearHand':
      res = clearHand(g);
      break;
    case 'setHand':
      res = setHand(g, action.cards);
      example = false;
      break;
    case 'rules':
      res = updateRules(g, action.patch);
      break;
    case 'dismissExample':
      example = false;
      break;
  }

  if (!res.ok) return { ...state, flash: flash(res.msg, 'error') };
  return { game: g, example, flash: res.msg ? flash(res.msg, tone) : state.flash };
}

export function useGame() {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  const report = useMemo(() => buildReport(state.game), [state.game]);

  // Save after each change (history stays in memory only).
  useEffect(() => {
    try {
      const { history: _h, ...game } = state.game;
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ game, example: state.example }));
    } catch {
      // private mode / blocked storage: the app still works for this session
    }
  }, [state.game, state.example]);

  const tap = useCallback((card: CardType) => {
    try {
      navigator.vibrate?.(8);
    } catch {
      /* no haptics */
    }
    dispatch({ type: 'card', card });
  }, []);

  useKeyboardCards(state.game.mode, tap, dispatch);

  return { game: state.game, report, flash: state.flash, example: state.example, dispatch, tap };
}

/**
 * Desktop speed: type a card ("7h", "10s", "qd", "jk") to tap it.
 * Backspace or Ctrl/Cmd+Z undoes.
 */
function useKeyboardCards(mode: Mode, tap: (c: CardType) => void, dispatch: (a: Action) => void) {
  const buf = useRef('');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        dispatch({ type: 'undo' });
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        buf.current = '';
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        buf.current = '';
        dispatch({ type: 'undo' });
        return;
      }
      const k = e.key.toLowerCase();
      if (!/^[0-9atjqkshdc]$/.test(k)) return;
      const next = (buf.current + k).slice(-3);
      if (next.endsWith('jk')) {
        buf.current = '';
        tap(52);
        return;
      }
      if (/[shdc]$/.test(next)) {
        const m = next.match(/(10|[a2-9tjqk])[shdc]$/);
        buf.current = '';
        if (m) {
          const card = parseCards(m[0]).cards[0];
          if (card !== undefined) tap(card);
        }
        return;
      }
      buf.current = next;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, tap, dispatch]);
}
