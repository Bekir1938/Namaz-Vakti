self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {
    title: "Namaza Doğru Pro",
    body: "Namaz vakti girdi."
  };

  try {
    if (event.data) {
      data = event.data.json();
    }
  } catch (e) {}

  event.waitUntil(
    self.registration.showNotification(data.title || "Namaza Doğru Pro", {
      body: data.body || "Namaz vakti girdi.",
      tag: data.tag || "namaza-dogru-vakit",
      renotify: true,
      icon: "https://cdn-icons-png.flaticon.com/512/2917/2917242.png"
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) return client.focus();
      }
      return clients.openWindow("/");
    })
  );
});
