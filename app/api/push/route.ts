import { json, err, body } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { saveState } from "@/lib/store";
import { pushConfigured, removeSubscription, saveSubscription, validSubscription, vapidPublicKey } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  return json({ configured: pushConfigured(), publicKey: vapidPublicKey() || null, subscribed: !!user.pushSubscriptions?.length });
}

/** Save a subscription after the reader taps reminders on and grants permission. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  if (!pushConfigured()) return err("Web push is not set up on this deployment yet.", 503);
  const sub = validSubscription(await body(req));
  if (!sub) return err("That subscription was not valid.", 400);
  saveSubscription(user, sub);
  user.settings = { ...user.settings, reminders: true };
  await saveState();
  return json({ subscribed: true, note: "Reminders on. Lofi will nudge you here." });
}

/** Reminders off removes the subscription. */
export async function DELETE(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const b = await body(req).catch(() => ({})) as { endpoint?: string };
  removeSubscription(user, typeof b.endpoint === "string" ? b.endpoint : undefined);
  await saveState();
  return json({ subscribed: !!user.pushSubscriptions?.length, note: "Push reminders off on this device." });
}
