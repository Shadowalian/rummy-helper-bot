/**
 * Telegram bot: one live "panel" message per chat that is edited in place on
 * every tap, so the chat never scrolls and each action is a single tap.
 */

import { Bot, Context, GrammyError } from 'grammy';
import { buildReport } from './advisor.js';
import { cardLabel, parseCards } from './cards.js';
import {
  GameState,
  Mode,
  Result,
  addToHand,
  backspaceHand,
  clearHand,
  drewFromDeck,
  leaveSettings,
  logOpponentDiscard,
  myDiscard,
  newRound,
  setHand,
  setMode,
  takeLastDiscard,
  undo,
  updateRules,
} from './deckState.js';
import { buildKeyboard } from './keyboards.js';
import { renderPanel } from './render.js';
import { HAND_SIZE } from './solver.js';
import { Store } from './store.js';

try {
  process.loadEnvFile?.('.env');
} catch {
  // no .env file — rely on real environment variables
}

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error('Set BOT_TOKEN (from @BotFather) in the environment or a .env file.');
  process.exit(1);
}

const allowed = new Set(
  (process.env.ALLOWED_USERS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number),
);
const store = new Store(process.env.DATA_FILE ?? 'data/state.json');
const bot = new Bot(token);

// Private by default: when ALLOWED_USERS is set, everyone else is ignored.
bot.use(async (ctx, next) => {
  if (allowed.size && !allowed.has(ctx.from?.id ?? -1)) {
    if (ctx.message) await ctx.reply('This is a private bot.').catch(() => {});
    return;
  }
  await next();
});

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------

const isNotModified = (e: unknown) => e instanceof GrammyError && e.description.includes('message is not modified');

async function showPanel(ctx: Context, s: GameState, flash?: string, fresh = false): Promise<void> {
  const report = buildReport(s);
  const text = renderPanel(s, report, flash);
  const reply_markup = buildKeyboard(s, report);
  const chatId = ctx.chat!.id;
  const opts = { parse_mode: 'HTML' as const, reply_markup, link_preview_options: { is_disabled: true } };

  if (!fresh && s.panelMessageId) {
    try {
      await ctx.api.editMessageText(chatId, s.panelMessageId, text, opts);
      store.save();
      return;
    } catch (e) {
      if (isNotModified(e)) return;
      // panel was deleted or is too old to edit → send a new one below
    }
  }
  if (s.panelMessageId) await ctx.api.deleteMessage(chatId, s.panelMessageId).catch(() => {});
  const msg = await ctx.api.sendMessage(chatId, text, opts);
  s.panelMessageId = msg.message_id;
  store.save();
}

// ---------------------------------------------------------------------------
// Commands & typed input
// ---------------------------------------------------------------------------

const HELP = [
  '<b>Rummy helper — 10 cards, close with 3 + 3 + 4</b>',
  '',
  '1. Tap your 10 cards (or type them: <code>7h 8h 9h 10s js qs ks jk 2c 2d</code>).',
  '2. <b>👀 Opp threw</b> is the default: tap each card an opponent throws. One tap each.',
  '   If it helps you, the bot shows <b>🔥 TAKE</b> — tap it when you pick it up.',
  '3. Drew from the deck? <b>🂠 I drew</b> → tap the card.',
  '4. Then tap the card you throw (⭐ marks the best). Back to step 2 automatically.',
  '',
  '⭐ on the grid = a card that brings you closer. ·X· = all copies gone.',
  '↩️ Undo fixes any mis-tap. ⚙️ sets decks / jokers.',
  '',
  'Typing works in every mode: one card = one action, several cards in ✋ mode = whole hand.',
  'Cards: <code>a 2-10 t j q k</code> + <code>s h d c</code>, joker = <code>jk</code>.',
].join('\n');

bot.command('start', async (ctx) => {
  const s = store.get(ctx.chat.id);
  await ctx.reply(HELP, { parse_mode: 'HTML' });
  await showPanel(ctx, s, undefined, true);
});

bot.command('help', (ctx) => ctx.reply(HELP, { parse_mode: 'HTML' }));

bot.command('new', async (ctx) => {
  const s = store.get(ctx.chat.id);
  newRound(s);
  await ctx.deleteMessage().catch(() => {});
  await showPanel(ctx, s, 'New round — tap your 10 cards');
});

bot.command('panel', async (ctx) => {
  await ctx.deleteMessage().catch(() => {});
  await showPanel(ctx, store.get(ctx.chat.id), undefined, true);
});

bot.command('hand', async (ctx) => {
  const s = store.get(ctx.chat.id);
  const { cards, bad } = parseCards(ctx.match);
  const res = cards.length ? setHand(s, cards) : ({ ok: false, msg: 'Usage: /hand 7h 8h 9h …' } as Result);
  await ctx.deleteMessage().catch(() => {});
  await showPanel(ctx, s, flashFor(res, bad));
});

function flashFor(res: Result, bad: string[] = []): string | undefined {
  const parts: string[] = [];
  if (!res.ok) parts.push(`⚠️ ${res.msg}`);
  else if (res.msg) parts.push(res.msg);
  if (bad.length) parts.push(`⚠️ Didn't understand: ${bad.join(' ')}`);
  return parts.join(' · ') || undefined;
}

bot.on('message:text', async (ctx) => {
  const s = store.get(ctx.chat.id);
  const { cards, bad } = parseCards(ctx.message.text);
  await ctx.deleteMessage().catch(() => {});
  if (!cards.length) {
    await showPanel(ctx, s, bad.length ? `⚠️ Didn't understand: ${bad.join(' ')}` : undefined, !s.panelMessageId);
    return;
  }
  let res: Result = { ok: true };
  if (s.mode === 'hand' && cards.length > 1) {
    // A full hand typed at once replaces; a few cards top up what's there.
    res = setHand(s, cards.length >= HAND_SIZE ? cards : [...s.hand, ...cards]);
  } else {
    for (const c of cards) {
      res = applyCard(s, c);
      if (!res.ok) break;
    }
  }
  await showPanel(ctx, s, flashFor(res, bad));
});

// ---------------------------------------------------------------------------
// Taps
// ---------------------------------------------------------------------------

function applyCard(s: GameState, t: number): Result {
  switch (s.mode) {
    case 'hand':
      return addToHand(s, t);
    case 'opp':
      return logOpponentDiscard(s, t);
    case 'draw':
      return drewFromDeck(s, t);
    case 'discard':
      return myDiscard(s, t);
    default:
      return { ok: false, msg: 'Close ⚙️ first' };
  }
}

bot.on('callback_query:data', async (ctx) => {
  const s = store.get(ctx.chat!.id);
  // Taps on an old panel act on the current one.
  const msgId = ctx.callbackQuery.message?.message_id;
  if (msgId && s.panelMessageId !== msgId) s.panelMessageId = msgId;

  const [kind, a, b] = ctx.callbackQuery.data.split(':');
  let res: Result = { ok: true };
  let toast: string | undefined;

  if (kind === 'c') {
    const t = Number(a);
    const modeBefore = s.mode;
    res = applyCard(s, t);
    if (res.ok && modeBefore === 'opp') {
      const r = buildReport(s);
      toast = r.take?.verdict === 'take' ? `🔥 ${cardLabel(t)} — TAKE IT!` : `${cardLabel(t)} logged`;
    } else if (res.ok && modeBefore === 'discard' && s.hand.length === HAND_SIZE) {
      toast = `Threw ${cardLabel(t)}`;
    }
  } else if (kind === 'm') {
    setMode(s, a as Mode);
  } else if (kind === 'x') {
    if (a === 'take') res = takeLastDiscard(s);
    else if (a === 'undo') res = undo(s);
    else if (a === 'new') res = newRound(s);
    else if (a === 'bs') res = backspaceHand(s);
    else if (a === 'clear') res = clearHand(s);
    else if (a === 'set') setMode(s, 'settings');
    else if (a === 'back') leaveSettings(s);
  } else if (kind === 's') {
    const v = Number(b);
    if (a === 'd') res = updateRules(s, { decks: v === 2 ? 2 : 1 });
    else if (a === 'j') res = updateRules(s, { jokers: v });
    else if (a === 'c') res = updateRules(s, { jokerCap: v });
  }

  await ctx.answerCallbackQuery(res.ok ? { text: toast ?? res.msg } : { text: `⚠️ ${res.msg}`, show_alert: false }).catch(() => {});
  await showPanel(ctx, s, res.ok ? undefined : `⚠️ ${res.msg}`);
});

bot.catch((err) => console.error('bot error', err.error));

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.once(sig, () => {
    store.flush();
    bot.stop();
  });
}

try {
  await bot.api.getMe();
} catch (e) {
  console.error(e instanceof GrammyError && e.error_code === 401 ? 'BOT_TOKEN was rejected by Telegram — copy it again from @BotFather.' : e);
  process.exit(1);
}

await bot.api.setMyCommands([
  { command: 'start', description: 'Show the panel + how to use' },
  { command: 'new', description: 'New round' },
  { command: 'hand', description: 'Set hand: /hand 7h 8h 9h …' },
  { command: 'panel', description: 'Bring the panel to the bottom' },
  { command: 'help', description: 'How it works' },
]);
console.log('Rummy helper bot running…');
await bot.start({ drop_pending_updates: true });
