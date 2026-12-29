import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { sendTelegramTest, telegramConfigured } from "@/lib/telegram";

export const dynamic = "force-dynamic";

/** Send one Lofi test message to the signed-in reader's connected chat. */
export async function POST() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  if (!telegramConfigured()) return err("Telegram reminders are not set up on this deployment yet.", 503);
  if (!user.telegram) return err("Connect Telegram first, then send a test.", 409);
  const accepted = await sendTelegramTest(user);
  if (!accepted) return err("Telegram did not accept that. Check the bot is not blocked, then try again.", 502);
  return json({ sent: true, note: "Test Telegram sent. Check your chat with Lofi." });
}
