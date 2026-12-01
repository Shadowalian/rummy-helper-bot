/** Mock round through the same actions the buttons trigger. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCards, cardLabel } from '../src/cards.js';
import { buildReport } from '../src/advisor.js';
import { addToHand, drewFromDeck, logOpponentDiscard, myDiscard, newGame, takeLastDiscard, undo } from '../src/deckState.js';
import { renderPanel } from '../src/render.js';
import { buildKeyboard } from '../src/keyboards.js';

const c = (s: string) => parseCards(s).cards[0];
const plain = (html: string) => html.replace(/<[^>]+>/g, '');

test('mock round: deal, opp discards, take, throw, draw, close', () => {
  const s = newGame({ decks: 1, jokers: 2, jokerCap: 4 });
  for (const t of parseCards('7h 8h 9h jk 9s 9d jc qc kc 2d').cards) assert.ok(addToHand(s, t).ok);
  assert.equal(s.mode, 'opp', 'auto-switch after 10 cards');

  let r = buildReport(s);
  assert.equal(r.missing, 1);
  if (process.env.SHOW) console.log(plain(renderPanel(s, r)));

  // Opponent throws 4♠: useless
  assert.ok(logOpponentDiscard(s, c('4s')).ok);
  r = buildReport(s);
  assert.equal(r.take?.verdict, 'skip');

  // Opponent throws 9♣: completes the 9s set → TAKE
  assert.ok(logOpponentDiscard(s, c('9c')).ok);
  r = buildReport(s);
  assert.equal(r.take?.verdict, 'take');
  assert.equal(r.take?.missingAfter, 0);
  const kb = buildKeyboard(s, r).inline_keyboard.flat().map((b) => b.text);
  assert.ok(kb.some((t) => t.includes('TAKE 9♣')), 'take button shown');
  if (process.env.SHOW) console.log(plain(renderPanel(s, r)));

  assert.ok(takeLastDiscard(s).ok);
  assert.equal(s.mode, 'discard');
  r = buildReport(s);
  assert.equal(cardLabel(r.discard![0].card), '2♦');
  assert.equal(r.discard![0].missing, 0);
  if (process.env.SHOW) console.log(plain(renderPanel(s, r)));

  // Mis-tap and undo
  assert.ok(myDiscard(s, c('7h')).ok);
  assert.ok(undo(s).ok);
  assert.equal(s.hand.length, 11);

  assert.ok(myDiscard(s, c('2d')).ok);
  assert.equal(s.mode, 'opp');
  r = buildReport(s);
  assert.ok(r.canClose);
  if (process.env.SHOW) console.log(plain(renderPanel(s, r)));
});

test('draw flow and impossible cards', () => {
  const s = newGame({ decks: 1, jokers: 2, jokerCap: 4 });
  for (const t of parseCards('ah 2h 3h qs ks as 4c 4d 4s 9d').cards) addToHand(s, t);
  assert.equal(s.mode, 'opp');
  assert.equal(logOpponentDiscard(s, c('ah')).ok, false, 'single deck: A♥ is in your hand');
  assert.ok(drewFromDeck(s, c('4h')).ok);
  const r = buildReport(s);
  assert.equal(s.mode, 'discard');
  assert.equal(cardLabel(r.discard![0].card), '9♦');
  assert.ok(r.ms < 50);
});
