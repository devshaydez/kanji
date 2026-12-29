import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { createTelegramLink, disconnectTelegram, telegramConfigured } from "@/lib/telegram";

export const dynamic = "force-dynamic";

/** Telegram reminder link state for Settings. Chat id stays server-side. */
export async function GET() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  return json({ configured: telegramConfigured(), connected: !!user.telegram });
}

/** Mint a one-time bot link tying the chat to this account. */
export async function POST() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  if (!telegramConfigured()) return err("Telegram reminders are not set up on this deployment yet.", 503);
  const state = await getState();
  const link = createTelegramLink(state, user);
  await saveState();
  return json({ link, note: "Open the bot and tap Start. The link works once and expires in 30 minutes." });
}

export async function DELETE() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  disconnectTelegram(state, user);
  await saveState();
  return json({ connected: false, note: "Telegram reminders disconnected." });
}
