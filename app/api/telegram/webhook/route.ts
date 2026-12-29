import { timingSafeEqual } from "crypto";
import { json, err, body } from "@/lib/http";
import { env } from "@/lib/config";
import { getState, saveState } from "@/lib/store";
import { consumeTelegramLink, disconnectTelegramChat, sendTelegramMessage } from "@/lib/telegram";

export const dynamic = "force-dynamic";

/**
 * Telegram bot webhook. Set with setWebhook using
 * TELEGRAM_WEBHOOK_SECRET as secret_token; requests without that
 * header are refused. Handles /start <one-time token> and /stop.
 */
export async function POST(req: Request) {
  const secret = env("TELEGRAM_WEBHOOK_SECRET");
  const given = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    return err("Not allowed", 401);
  }
  const update = await body(req) as { message?: { chat?: { id?: number | string }; text?: string } };
  const chatId = update.message?.chat?.id;
  const text = (update.message?.text ?? "").trim();
  if (chatId === undefined || !text) return json({ ok: true });
  const chat = String(chatId);
  const state = await getState();
  if (text === "/stop" || text.startsWith("/stop@")) {
    const user = disconnectTelegramChat(state, chat);
    await saveState();
    await sendTelegramMessage(chat, user
      ? "Done. No more reminders from me here. The trail will keep. You can reconnect any time in Kanji Settings."
      : "No Kanji account is connected to this chat, so there is nothing to stop.");
    return json({ ok: true });
  }
  if (text === "/start" || text.startsWith("/start ") || text.startsWith("/start@")) {
    const token = text.split(/\s+/)[1] ?? "";
    const user = token ? consumeTelegramLink(state, token, chat) : null;
    await saveState();
    await sendTelegramMessage(chat, user
      ? `Connected, ${user.name}. I will nudge you here on reading days and when a camp is close. Send /stop any time to turn these off.`
      : "That connect link has expired or was already used. Open Kanji Settings and tap Connect Telegram for a fresh one.");
    return json({ ok: true });
  }
  await sendTelegramMessage(chat, "I only send reading reminders here. Send /stop to turn them off.");
  return json({ ok: true });
}
