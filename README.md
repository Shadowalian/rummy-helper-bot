# Rummy Helper Bot

A private Telegram bot for 10-card rummy where you close with **3 + 3 + 4**.
It shows your best grouping, the cards that would complete each meld and your odds.
It also tells you when an opponent's discard is worth taking.

Each action is **one tap** on a single panel message. The bot edits that message in place, so the chat never scrolls.

```
🔥 1 card away  ▰▰▰▰▰▰▰▰▰▱
━━━━━━━━━━━━━━━
✅ 9♠ 9♥ 9♦  Set 9
✅ J♣ Q♣ K♣  Run ♣ J–K
⏳ 7♥ 8♥ 🃏 ⬚  Run ♥ 7–10 → 5♥ 6♥ 10♥ 🃏
🗑 2♦  loose
━━━━━━━━━━━━━━━
🎯 7 outs / 44 unseen: 5♥ 6♥ 10♥ A♣ 9♣ 10♣ 🃏
📈 Next draw 16% · 3 draws 41% · 5 draws 60%
🔥 TAKE 9♣ → you can CLOSE, then throw 2♦
```

## How to play with it

1. **✋ Hand**: tap your 10 cards, or type them, e.g. `7h 8h 9h jk 9s 9d jc qc kc 2d`.
2. **👀 Opp threw** (default mode): tap each card an opponent throws.
   - ⭐ on the grid marks cards that help you.
   - If the top discard helps, a **🔥 TAKE** button appears. Tap it when you pick the card up.
3. **🂠 I drew**: tap the card you drew from the deck.
4. Tap the card you throw. ⭐ marks the best one. The bot then goes back to step 2.

**↩️ Undo** reverses any mis-tap. **⚙️ Rules** sets 1 or 2 decks, 0/2/4 jokers and jokers per meld.
`/panel` moves the panel to the bottom of the chat.

Card typing: rank `a 2–10 t j q k` + suit `s h d c`, joker `jk`. Suit symbols such as `Q♦` also work.

## Rules implemented

| Rule | Default |
|---|---|
| Hand / close | 10 cards: one 4-meld + two 3-melds. You may close with an 11th card to throw. |
| Set | Same rank, all suits different (two-deck twins can't share a set) |
| Run | Same suit, consecutive. A-2-3 and Q-K-A are legal; K-A-2 isn't |
| Jokers | 2 in the shoe, any number per meld (⚙️ can set max 1) |
| Decks | 1 (switch to 2 for 3–4 players in ⚙️) |

## How the solver works

- `src/solver.ts`: every subset of up to 4 hand cards is checked once to see whether it can still become a legal meld (with jokers).
  - Results are memoised per card multiset.
  - A search then picks three disjoint subsets for the 4, 3 and 3 slots that cover the most cards.
  - Overlapping melds (9♥ fits a heart run *and* a set of 9s) are handled because every way of placing a card is enumerated.
  - Ties go to the grouping whose missing cards are still live.
- `src/probability.ts`: counts unseen cards (shoe − your hand − every discard seen) and computes hypergeometric draw odds.
  - **Outs are exact**: each live card is tested by re-solving hand + that card.
  - Re-solving is incremental: only the new card's subsets are analysed.
- `src/deckState.ts`: per-chat state, tap actions and undo.
- `src/advisor.ts`: discard ranking and the take/skip verdict.

The full advice for a tap takes under ~12 ms even with cold caches (`npm run bench`), and about 1 ms when memoised.

## Run it

```bash
npm install
cp .env.example .env   # put your BOT_TOKEN in it
npm run build
npm start
```

For development: `npm run dev`. Tests: `npm test`. They include brute-force cross-checks of the solver against an independent reference implementation.
