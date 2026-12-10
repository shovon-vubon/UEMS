const cacheName = "uems-public-v5";
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll([
          "/offline.html",
          "/offline.js",
          "/theme.js",
          "/icon-192.png",
          "/icon-512.png",
        ]),
      )
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("uems-public-") && k !== cacheName)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (event) => {
  if (
    new URL(event.request.url).origin === location.origin &&
    ["/offline.html", "/offline.js", "/theme.js"].includes(
      new URL(event.request.url).pathname,
    )
  ) {
    event.respondWith(
      caches.match(event.request).then((r) => r || fetch(event.request)),
    );
    return;
  }
  if (
    event.request.mode === "navigate" &&
    new URL(event.request.url).origin === location.origin
  )
    event.respondWith(
      fetch(event.request).catch(() => caches.match("/offline.html")),
    );
});
self.addEventListener("push", (event) => {
  let id;
  try {
    id = event.data.json().id;
  } catch {
    id = undefined; // A payload-free push still opens the inbox.
  }
  event.waitUntil(
    self.registration.showNotification("11 Inf Div HQ", {
      body: "You have a workspace notification. Open 11 Inf Div HQ to view details.",
      icon: "/icon-192.png",
      tag: id,
      data: { path: "/notifications" },
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow("/notifications"));
});
