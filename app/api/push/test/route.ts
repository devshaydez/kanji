import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { saveState } from "@/lib/store";
import { sendPush } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function POST() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  if (!user.pushSubscriptions?.length) return err("Turn reminders on first, then send a test.", 409);
  const accepted = await sendPush(user, {
    title: "Lofi the Yeti",
    body: "Test nudge received. A few pages is plenty when you are ready.",
    url: "/dashboard",
    tag: "kanji-test",
  });
  await saveState();
  if (!accepted) return err("The push service did not accept that. Try turning reminders off and on again.", 502);
  return json({ sent: true, note: "Test notification sent." });
}
