/**
 * Per-chat state in memory, saved to a JSON file so a restart mid-game
 * doesn't lose your hand.
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { GameState, newGame } from './deckState.js';

export class Store {
  private games = new Map<number, GameState>();
  private timer: NodeJS.Timeout | null = null;

  constructor(private file: string) {
    try {
      const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, GameState>;
      for (const [id, g] of Object.entries(raw)) this.games.set(Number(id), { ...newGame(), ...g, history: [] });
    } catch {
      // first run or unreadable file → start empty
    }
  }

  get(chatId: number): GameState {
    let g = this.games.get(chatId);
    if (!g) {
      g = newGame();
      this.games.set(chatId, g);
    }
    return g;
  }

  /** Debounced write (history is not persisted). */
  save(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, 1000);
  }

  flush(): void {
    const out: Record<string, Omit<GameState, 'history'>> = {};
    for (const [id, g] of this.games) {
      const { history: _h, ...rest } = g;
      out[id] = rest;
    }
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      writeFileSync(tmp, JSON.stringify(out));
      renameSync(tmp, this.file);
    } catch (e) {
      console.error('state save failed', e);
    }
  }
}
