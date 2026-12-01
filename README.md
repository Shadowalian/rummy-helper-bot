# Meld Radar

**Live: https://shadowalian.github.io/rummy-helper-bot/**

A fast web app for 10-card rummy where you close with **3 + 3 + 4**.
You tap cards on screen, and it shows:

- your best grouping
- the "out" cards that complete each meld
- your odds of drawing one
- what to throw
- whether an opponent's discard is worth taking

Built with React, TypeScript, Tailwind and Lucide. Everything runs in the browser.

## Using it at the table

The mode bar decides what a tap means:

| Mode | A tap on a card means |
|---|---|
| **My hand** | Add it to your hand. Tap a card in the hand strip to remove it. You can also type the hand: `7h 8h 9h jk qs ks as 2c 3c 4c`. |
| **Opp threw** (default) | An opponent threw it. ★ marks cards that help you. If it helps, a big **TAKE** button appears. |
| **I drew** | You drew it from the deck. The app switches to **I throw**. |
| **I throw** | Your hand, best throw first (★), with how far each throw leaves you. Then it's back to **Opp threw**. |

- **Undo** reverses any mis-tap.
- **New** needs a second tap to confirm.
- The rules chip opens the house rules: 1 or 2 decks, 0–4 jokers, and how many jokers a meld may hold.
- On a keyboard, type `7h`, `10s`, `qd` or `jk` to tap that card. Backspace undoes.

State is saved in the browser, so a reload keeps your round.

## Rules implemented

| Rule | Default |
|---|---|
| Hand / close | 10 cards: one 4-meld + two 3-melds. You may close holding an 11th card to throw. |
| Set | Same rank, all suits different (two-deck twins can't share a set) |
| Run | Same suit, consecutive. A-2-3 and Q-K-A are legal; K-A-2 isn't |
| Jokers | 2 in the deck, any number per meld (can be set to max 1) |
| Decks | 1 (switch to 2 for 3–4 players) |

## Code

```
src/core/          pure TypeScript, no UI
  cards.ts         card model + parser ("7h", "10♥", "jk")
  solver.ts        3+3+4 partition solver
  probability.ts   unseen-card counting, exact outs, hypergeometric odds
  deckState.ts     game state, tap actions, undo
  advisor.ts       throw ranking, take/skip verdict
src/components/    UI (breakdown, advice bar, card picker, rules sheet)
src/useGame.ts     reducer, browser storage, keyboard entry
```

**Solver.**
- Every subset of up to 4 hand cards is checked once to see if it can still become a legal meld (jokers included). Results are cached per card multiset.
- A search then picks three disjoint subsets for the 4, 3 and 3 slots that cover the most cards.
- Overlapping melds are handled because every way of placing a card is enumerated. Example: 9♥ fits a heart run *and* a set of 9s.
- Ties go to the grouping whose missing cards are still live.

**Outs are exact.** Each live card is tested by re-solving your hand plus that card.
- Only the new card's subsets are analysed.
- One drawn card can raise the count by at most one, so each test checks a single level.
- Cards unrelated to your hand all behave the same, so one probe covers them.

**Speed.** The full advice for a tap takes ≤ 12 ms with cold caches (`npm run bench`). The screen updates on the next frame (~14 ms tap to paint).

**Tests.** `npm test` runs the solver, outs and draw-throw flow tests. They include brute-force cross-checks against an independent reference implementation.

## Run it

```bash
npm install
npm run dev            # http://localhost:5173, also reachable from your phone on the same Wi-Fi
npm run build          # static site in dist/ (pushing to main deploys it to GitHub Pages)
npm run build:artifact # single-file page in dist-artifact/
```
