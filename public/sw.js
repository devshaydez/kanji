/* Kanji web push service worker. Shows Lofi reminders; tap opens the book. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data ? event.data.text() : "" }; }
  const title = data.title || "Lofi the Yeti";
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || "A few pages is plenty. I saved you a warm spot.",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: data.tag || "kanji-reminder",
    data: { url: data.url || "/dashboard" },
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/dashboard";
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of clients) {
      if ("focus" in client) { await client.focus(); if ("navigate" in client) await client.navigate(url); return; }
    }
    await self.clients.openWindow(url);
  })());
});
