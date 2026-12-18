/* Messaging-only worker: no fetch handlers and no app-shell caches. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data?.json() ?? {}; } catch { payload = { body: event.data?.text() }; }
  event.waitUntil(self.registration.showNotification(payload.title || "Primo — Резервация", {
    body: payload.body || "Имате ново известие за резервацията си.",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    data: { url: typeof payload.url === "string" && payload.url.startsWith("/") ? payload.url : "/" },
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = event.notification.data?.url || "/";
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find(client => new URL(client.url).origin === self.location.origin);
    if (existing) { await existing.focus(); if (url !== "/" && "navigate" in existing) await existing.navigate(url); return; }
    await self.clients.openWindow(url);
  })());
});