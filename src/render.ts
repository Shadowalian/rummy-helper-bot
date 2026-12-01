/**
 * Visual hand breakdown as Telegram HTML.
 *
 *   ✅ 7♥ 8♥ 9♥ 🃏   Run ♥ 7–10
 *   ⏳ 9♠ 9♦ ⬚       Set 9 → 9♥ 9♣×2 🃏
 *   ✅ J♣ Q♣ K♣      Run ♣ J–K
 *   🗑 2♦
 */

import { CardType, JOKER, cardLabel, sortCards } from './cards.js';
import { Report } from './advisor.js';
import { GameState, Mode } from './deckState.js';
import { HAND_SIZE } from './solver.js';

const EMPTY_SLOT = '⬚';

const MODE_PROMPT: Record<Mode, string> = {
  hand: '✋ <b>Tap your cards</b> (or type them: <code>7h 8h 9h jk qs…</code>)',
  opp: '👀 <b>Tap each card an opponent throws</b> · ⭐ = helps you',
  draw: '🂠 <b>Tap the card you drew</b>',
  discard: '🗑 <b>Tap the card to throw</b> · ⭐ = best',
  settings: '⚙️ <b>House rules</b>',
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function liveTag(card: CardType, live: number[]): string {
  const n = live[card];
  const label = cardLabel(card);
  if (n <= 0) return `<s>${label}</s>`;
  return n > 1 ? `${label}×${n}` : label;
}

function progressBar(missing: number): string {
  const done = Math.max(0, HAND_SIZE - missing);
  return '▰'.repeat(done) + '▱'.repeat(HAND_SIZE - done);
}

function pct(p: number): string {
  if (p >= 0.995) return '99%+';
  if (p > 0 && p < 0.01) return '<1%';
  return `${Math.round(p * 100)}%`;
}

function distanceText(missing: number): string {
  if (missing === 0) return '🏆 <b>READY TO CLOSE</b>';
  if (missing === 1) return '🔥 <b>1 card away</b>';
  return `<b>${missing} cards away</b>`;
}

export function renderPanel(s: GameState, r: Report, flash?: string): string {
  const lines: string[] = [];
  const rules = s.rules;
  lines.push(MODE_PROMPT[s.mode]);
  if (flash) lines.push(`<i>${esc(flash)}</i>`);
  lines.push('');

  if (s.mode === 'settings') {
    lines.push(`Decks: <b>${rules.decks}</b> · Jokers in shoe: <b>${rules.jokers}</b> · Jokers per meld: <b>${rules.jokerCap >= 4 ? 'any' : rules.jokerCap}</b>`);
    lines.push('Two decks is usual for 3–4 players.');
    return lines.join('\n');
  }

  const hand = s.hand;
  lines.push(`🃏 <b>Hand ${hand.length}/${HAND_SIZE}</b>  ${hand.length ? sortCards(hand).map(cardLabel).join(' ') : '—'}`);
  if (!hand.length) {
    lines.push('', 'Deal yourself in: tap 10 cards below.');
    lines.push(`<i>Rules: ${rules.decks} deck${rules.decks > 1 ? 's' : ''}, ${rules.jokers} jokers · change in ⚙️</i>`);
    return lines.join('\n');
  }

  const g = r.grouping;
  if (hand.length >= HAND_SIZE) lines.push(`${distanceText(g.missing)}  ${progressBar(g.missing)}`);
  else lines.push(`<i>${HAND_SIZE - hand.length} more to enter</i>`);
  lines.push('━━━━━━━━━━━━━━━');

  for (const slot of g.slots) {
    const sh = slot.shape;
    if (sh.size === 0) {
      lines.push(`▫️ ${Array(sh.target).fill(EMPTY_SLOT).join(' ')}  <i>open ${sh.target}-meld</i>`);
      continue;
    }
    const cards = sh.layout.map((c) => (c === null ? EMPTY_SLOT : cardLabel(c))).join(' ');
    if (sh.missing === 0) {
      lines.push(`✅ ${cards}  <i>${esc(sh.title)}</i>`);
    } else {
      // Cards you already hold elsewhere aren't worth listing; seen-dead ones are struck through.
      const shownNeeds = sh.needs.filter((c) => !s.hand.includes(c));
      const needs = sh.needs.length > 8 ? 'anything' : shownNeeds.map((c) => liveTag(c, r.live)).join(' ');
      const joker = sh.jokerHelps && r.live[JOKER] > 0 ? ` ${liveTag(JOKER, r.live)}` : '';
      const dead = sh.needs.every((c) => r.live[c] <= 0) && !joker;
      lines.push(`${dead ? '☠️' : '⏳'} ${cards}  <i>${esc(sh.title)}</i> → ${needs}${joker}${dead ? ' <b>(dead)</b>' : ''}`);
    }
  }
  if (g.looseCards.length) lines.push(`🗑 ${sortCards(g.looseCards).map(cardLabel).join(' ')}  <i>loose</i>`);
  lines.push('━━━━━━━━━━━━━━━');

  // 11 cards: what to throw
  if (r.discard && r.discard.length) {
    const best = r.discard[0];
    if (best.missing === 0) {
      lines.push(`🏆 <b>CLOSE NOW — throw ${cardLabel(best.card)} and lay down!</b>`);
    } else {
      lines.push(`⭐ <b>Throw ${cardLabel(best.card)}</b> → ${best.missing} away, ${best.outs} outs`);
      const alts = r.discard.slice(1, 3).filter((o) => o.missing === best.missing);
      if (alts.length) lines.push(`   also ok: ${alts.map((o) => `${cardLabel(o.card)} (${o.outs})`).join(', ')}`);
    }
  }

  // 10 cards: outs and odds
  if (hand.length === HAND_SIZE && g.missing > 0) {
    if (r.outsTotal > 0) {
      const shown = r.outs
        .slice()
        .sort((a, b) => b.live - a.live || a.card - b.card)
        .slice(0, 16)
        .map((o) => liveTag(o.card, r.live))
        .join(' ');
      const more = r.outs.length > 16 ? ` +${r.outs.length - 16} more` : '';
      lines.push(`🎯 <b>${r.outsTotal} outs</b> / ${r.unseen} unseen: ${shown}${more}`);
      lines.push(`📈 Next draw <b>${pct(r.odds[0].p)}</b> · 3 draws ${pct(r.odds[1].p)} · 5 draws ${pct(r.odds[2].p)}`);
    } else {
      lines.push('☠️ <b>No live outs</b> — rebuild around different cards.');
    }
  }

  if (r.take) {
    const t = r.take;
    const c = cardLabel(t.card);
    if (t.verdict === 'take') {
      lines.push(`🔥 <b>TAKE ${c}</b> → ${t.missingAfter === 0 ? 'you can CLOSE' : `${t.missingAfter} away`}${t.discardAfter !== null ? `, then throw ${cardLabel(t.discardAfter)}` : ''}`);
    } else if (t.verdict === 'maybe') {
      lines.push(`🤔 ${c} on the pile: same distance but outs ${t.outsNow} → ${t.outsAfter}`);
    } else {
      lines.push(`🕓 Top discard ${c} — skip it, draw from the deck`);
    }
  } else if (r.canClose && hand.length === HAND_SIZE) {
    lines.push('🏆 Lay down when it\'s your turn!');
  }

  lines.push(`<i>${rules.decks}D·${rules.jokers}🃏 · seen ${s.seen.length} · ${r.ms.toFixed(1)}ms</i>`);
  return lines.join('\n');
}
