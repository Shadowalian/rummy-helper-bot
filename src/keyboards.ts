/**
 * Inline keyboards. Every action is one tap:
 *   c:<type>  card tapped (meaning depends on mode)
 *   m:<mode>  switch mode
 *   x:<cmd>   take | undo | new | bs | clear | set | back
 *   s:<k>:<v> rule change (d = decks, j = jokers, c = jokers per meld)
 */

import { InlineKeyboard } from 'grammy';
import { CardType, JOKER, cardLabel, makeCard } from './cards.js';
import { Report } from './advisor.js';
import { GameState, Mode, remaining } from './deckState.js';
import { HAND_SIZE } from './solver.js';

const TABS: [Mode, string][] = [
  ['hand', '✋ Hand'],
  ['opp', '👀 Opp threw'],
  ['draw', '🂠 I drew'],
  ['discard', '🗑 I throw'],
];

function tabsRow(kb: InlineKeyboard, s: GameState): void {
  for (const [mode, label] of TABS) kb.text(s.mode === mode ? `• ${label} •` : label, `m:${mode}`);
  kb.row();
}

function cardGrid(kb: InlineKeyboard, s: GameState, stars: Set<CardType>): void {
  const btn = (t: CardType) => {
    const label = cardLabel(t);
    const gone = remaining(s, t) <= 0;
    const text = gone ? `·${label}·` : stars.has(t) ? `⭐${label}` : label;
    kb.text(text, `c:${t}`);
  };
  for (let suit = 0; suit < 4; suit++) {
    for (let r = 1; r <= 7; r++) btn(makeCard(r, suit));
    kb.row();
    for (let r = 8; r <= 13; r++) btn(makeCard(r, suit));
    if (suit === 3) btn(JOKER);
    kb.row();
  }
}

function controls(kb: InlineKeyboard, s: GameState): void {
  if (s.mode === 'hand') kb.text('⌫ Remove last', 'x:bs').text('🧹 Clear hand', 'x:clear').row();
  kb.text('↩️ Undo', 'x:undo').text('🆕 New round', 'x:new').text('⚙️ Rules', 'x:set');
}

export function buildKeyboard(s: GameState, r: Report): InlineKeyboard {
  const kb = new InlineKeyboard();

  if (s.mode === 'settings') {
    const rules = s.rules;
    const pick = (on: boolean, label: string) => (on ? `✅ ${label}` : label);
    kb.text(pick(rules.decks === 1, '1 deck'), 's:d:1').text(pick(rules.decks === 2, '2 decks'), 's:d:2').row();
    for (const j of [0, 2, 4]) kb.text(pick(rules.jokers === j, `${j} jokers`), `s:j:${j}`);
    kb.row();
    kb.text(pick(rules.jokerCap >= 4, 'Any jokers/meld'), 's:c:4').text(pick(rules.jokerCap === 1, 'Max 1 per meld'), 's:c:1').row();
    kb.text('⬅️ Back', 'x:back');
    return kb;
  }

  tabsRow(kb, s);

  // Big, obvious pick-up button when the top discard is worth it (or at least available).
  if (s.lastDiscard !== null && s.hand.length === HAND_SIZE && s.mode === 'opp') {
    const verdict = r.take?.verdict;
    const icon = verdict === 'take' ? '🔥 TAKE' : verdict === 'maybe' ? '🤔 Take' : '⬆️ I took';
    kb.text(`${icon} ${cardLabel(s.lastDiscard)} from pile`, 'x:take').row();
  }

  if (s.mode === 'discard') {
    const order = r.discard?.map((o) => o.card) ?? [...new Set(s.hand)];
    const best = r.discard?.[0]?.card;
    order.forEach((t, i) => {
      kb.text(t === best ? `⭐ ${cardLabel(t)}` : cardLabel(t), `c:${t}`);
      if (i % 4 === 3) kb.row();
    });
    kb.row();
  } else {
    const stars = new Set<CardType>(s.mode === 'opp' || s.mode === 'draw' ? r.outs.map((o) => o.card) : []);
    cardGrid(kb, s, stars);
  }

  controls(kb, s);
  return kb;
}
