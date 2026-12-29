import { api } from "./api";

const urlBase64ToUint8Array = (base64: string) => {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export const pushSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export const isIosNotInstalled = () =>
  typeof window !== "undefined" &&
  /iphone|ipad|ipod/i.test(navigator.userAgent) &&
  !window.matchMedia("(display-mode: standalone)").matches;

/** True only when this device itself holds a push subscription. */
export async function hasPushSubscription(): Promise<boolean> {
  if (!pushSupported()) return false;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/sw.js");
    return !!(await registration?.pushManager.getSubscription());
  } catch { return false; }
}

/** Permission is requested only here, after the reader taps reminders on. */
export async function enablePush(): Promise<string> {
  if (!pushSupported()) {
    throw new Error(isIosNotInstalled()
      ? "On iPhone, tap Share, then Add to Home Screen, open Kanji from there, and turn reminders on."
      : "This browser does not support push notifications.");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications were not allowed. You can allow them in your browser settings.");
  const { configured, publicKey } = await api.push();
  if (!configured || !publicKey) throw new Error("Web push is not set up on this deployment yet.");
  const registration = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  });
  const saved = await api.savePush(subscription.toJSON());
  return saved.note;
}

/** Reminders off removes this device subscription, server and browser. */
export async function disablePush(): Promise<string> {
  let endpoint: string | undefined;
  if (pushSupported()) {
    const registration = await navigator.serviceWorker.getRegistration("/sw.js");
    const subscription = await registration?.pushManager.getSubscription();
    endpoint = subscription?.endpoint;
    await subscription?.unsubscribe().catch(() => false);
  }
  const removed = await api.removePush(endpoint);
  return removed.note;
}
