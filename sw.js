// Service Worker for КАРТА.СРБ (PWA + Web Push)
// Uses a lightweight network-first navigation fallback (no aggressive asset caching)
// so users always receive the latest application code and map data.

const SW_VERSION = 'karta-pwa-v2';

const OFFLINE_HTML = `<!DOCTYPE html>
<html lang="sr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Карта.СРБ — Нема везе</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #14181f;
      color: #f1f1f1;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 24px;
      text-align: center;
    }
    .card {
      max-width: 400px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(245, 166, 21, 0.45);
      border-radius: 12px;
      padding: 28px 22px;
    }
    h1 {
      margin: 0 0 10px;
      font-size: 1.35rem;
      color: #ffd54f;
    }
    p {
      margin: 0 0 20px;
      font-size: 0.95rem;
      line-height: 1.5;
      color: #d6d6d6;
    }
    button {
      background: #f5a615;
      color: #14181f;
      border: none;
      border-radius: 6px;
      padding: 10px 20px;
      font-weight: 600;
      font-size: 0.95rem;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>Нема интернет везе</h1>
    <p>КАРТА.СРБ захтијева активну интернет везу за приказ мапе и података. Провјерите везу и покушајте поново.</p>
    <button type="button" onclick="window.location.reload()">Покушај поново</button>
  </div>
</body>
</html>`;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== SW_VERSION).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') {
    return;
  }

  event.respondWith(
    fetch(event.request).catch(() => new Response(OFFLINE_HTML, {
      status: 503,
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    }))
  );
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Карта.СРБ',
    body: 'Имате ново обавјештење на платформи Карта.СРБ.',
    url: '/karta.html',
    tag: 'karta-general'
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = Object.assign(payload, parsed);
    } catch (err) {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const options = {
    body: payload.body,
    icon: payload.icon || '/slike/pwa/icon-192.png',
    badge: payload.badge || '/slike/pwa/icon-192.png',
    tag: payload.tag || 'karta-general',
    renotify: Boolean(payload.renotify),
    data: {
      url: payload.url || '/karta.html'
    }
  };

  event.waitUntil(self.registration.showNotification(payload.title || 'Карта.СРБ', options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/karta.html';
  const absoluteTarget = new URL(targetUrl, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          if (client.url !== absoluteTarget && 'navigate' in client) {
            return client.navigate(absoluteTarget)
              .then((navigated) => (navigated || client).focus())
              .catch(() => self.clients.openWindow ? self.clients.openWindow(absoluteTarget) : client.focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(absoluteTarget);
      }
      return null;
    })
  );
});
