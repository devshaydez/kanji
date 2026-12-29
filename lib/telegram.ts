import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { env } from "./config";
import type { State, User } from "./store";

/**
 * Telegram reminders. The bot token lives only in TELEGRAM_BOT_TOKEN
 * (deployment env, never repo or chat). A reader connects from
 * Settings: we mint a one-time link token, store only its hash, and
 * the bot's /start <token> ties that chat to the account. /stop in
 * Telegram, or Disconnect in Settings, removes the link.
 */
export const telegramConfigured = () => !!(env("TELEGRAM_BOT_TOKEN") && env("TELEGRAM_BOT_USERNAME"));
export const telegramBotUsername = () => env("TELEGRAM_BOT_USERNAME").replace(/^@/, "");
export const appUrl = () => (env("NEXT_PUBLIC_APP_URL") || "https://kanji-yeti.vercel.app").replace(/\/$/, "");

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Mint a one-time connect link. Only the hash is stored. */
export function createTelegramLink(state: State, user: User, now = Date.now()) {
  if (!telegramConfigured()) return null;
  const token = randomBytes(24).toString("base64url");
  state.telegramLinkTokens = (state.telegramLinkTokens ?? []).filter(
    (t) => t.userId !== user.id && Date.parse(t.expiresAt) > now,
  );
  state.telegramLinkTokens.push({
    tokenHash: hashToken(token),
    userId: user.id,
    expiresAt: new Date(now + 30 * 60_000).toISOString(),
  });
  return `https://t.me/${telegramBotUsername()}?start=${token}`;
}

/** Consume a /start token once and tie the chat to its account. */
export function consumeTelegramLink(state: State, token: string, chatId: string, now = Date.now()): User | null {
  const wanted = Buffer.from(hashToken(token));
  const tokens = state.telegramLinkTokens ?? [];
  const index = tokens.findIndex((t) => {
    const got = Buffer.from(t.tokenHash);
    return got.length === wanted.length && timingSafeEqual(got, wanted);
  });
  if (index < 0) return null;
  const [record] = tokens.splice(index, 1);
  state.telegramLinkTokens = tokens;
  if (Date.parse(record.expiresAt) <= now) return null;
  const user = state.users.find((u) => u.id === record.userId);
  if (!user) return null;
  // One chat, one account: connecting elsewhere moves the link.
  for (const other of state.users) if (other.telegram?.chatId === chatId) delete other.telegram;
  user.telegram = { chatId, connectedAt: new Date(now).toISOString() };
  return user;
}

export function disconnectTelegram(state: State, user: User) {
  delete user.telegram;
  state.telegramLinkTokens = (state.telegramLinkTokens ?? []).filter((t) => t.userId !== user.id);
}

export function disconnectTelegramChat(state: State, chatId: string): User | null {
  const user = state.users.find((u) => u.telegram?.chatId === chatId) ?? null;
  if (user) disconnectTelegram(state, user);
  return user;
}

type FetchLike = (url: string, init: RequestInit) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

/**
 * Send one message. Returns true only when Telegram accepts it, so a
 * reminder is marked sent only after acceptance. The token is used
 * in the request URL and never logged or returned.
 */
export async function sendTelegramMessage(
  chatId: string,
  text: string,
  fetchImpl: FetchLike = fetch as never,
): Promise<boolean> {
  const token = env("TELEGRAM_BOT_TOKEN");
  if (!token) return false;
  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: unknown };
    return data.ok === true;
  } catch {
    return false;
  }
}

/** Lofi test message for Settings, to the reader's connected chat only. */
export async function sendTelegramTest(user: User, fetchImpl?: FetchLike): Promise<boolean> {
  if (!user.telegram) return false;
  const text = `Psst, ${user.name || "Reader"}. Test nudge received. I saved you a warm spot at camp. A few pages is plenty when you are ready. ${appUrl()}/dashboard\nSend /stop any time to turn these off.`;
  return fetchImpl ? sendTelegramMessage(user.telegram.chatId, text, fetchImpl) : sendTelegramMessage(user.telegram.chatId, text);
}
