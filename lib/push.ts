import { sendNotification, setVapidDetails } from "web-push";
import { env } from "./config";
import type { PushSubscriptionRecord, User } from "./store";

/** Web push. VAPID private key lives only in VAPID_PRIVATE_KEY env. */
export const vapidPublicKey = () => env("NEXT_PUBLIC_VAPID_PUBLIC_KEY") || env("VAPID_PUBLIC_KEY");
export const pushConfigured = () => !!(env("VAPID_PRIVATE_KEY") && vapidPublicKey());

export function validSubscription(input: unknown): PushSubscriptionRecord | null {
  const s = input as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof s?.endpoint !== "string" || s.endpoint.length > 2000) return null;
  let url: URL;
  try { url = new URL(s.endpoint); } catch { return null; }
  if (url.protocol !== "https:") return null;
  if (typeof s.keys?.p256dh !== "string" || typeof s.keys?.auth !== "string") return null;
  if (s.keys.p256dh.length > 500 || s.keys.auth.length > 500) return null;
  return { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth }, createdAt: new Date().toISOString() };
}

export function saveSubscription(user: User, sub: PushSubscriptionRecord) {
  user.pushSubscriptions = [...(user.pushSubscriptions ?? []).filter((x) => x.endpoint !== sub.endpoint), sub].slice(-5);
}
export function removeSubscription(user: User, endpoint?: string) {
  user.pushSubscriptions = endpoint
    ? (user.pushSubscriptions ?? []).filter((x) => x.endpoint !== endpoint)
    : [];
}

export interface PushPayload { title: string; body: string; url: string; tag: string }
type Sender = (sub: PushSubscriptionRecord, payload: string) => Promise<unknown>;

/** True only when the push service accepts. Gone subscriptions are pruned. */
export async function sendPush(user: User, payload: PushPayload, sender?: Sender): Promise<boolean> {
  if (!pushConfigured() || !user.pushSubscriptions?.length) return false;
  const send: Sender = sender ?? (async (sub, body) => {
    setVapidDetails(env("VAPID_SUBJECT") || "https://kanji-yeti.vercel.app", vapidPublicKey(), env("VAPID_PRIVATE_KEY"));
    return sendNotification(sub, body);
  });
  let accepted = false;
  const keep: PushSubscriptionRecord[] = [];
  for (const sub of user.pushSubscriptions) {
    try {
      await send(sub, JSON.stringify(payload));
      accepted = true;
      keep.push(sub);
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status !== 404 && status !== 410) keep.push(sub);
    }
  }
  user.pushSubscriptions = keep;
  return accepted;
}
