const CACHE_NAME = 'duocards-v6';
const STATIC_ASSETS = [
  '/',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/logo.png',
  '/apple-icon.png',
];

// Install: cache static assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

// Activate: clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Fetch strategy
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET and cross-origin requests
  if (request.method !== 'GET' || url.origin !== location.origin) return;

  // API routes: network-first, silent fail on offline
  if (url.pathname.startsWith('/api')) {
    event.respondWith(
      fetch(request).catch(() =>
        new Response(JSON.stringify({ error: 'offline' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );
    return;
  }

  // HTML pages and Next.js RSC payloads: network-first with cache fallback
  const isHtml = request.headers.get('accept')?.includes('text/html');
  const isRsc = request.headers.get('RSC') === '1' || request.headers.get('Next-Router-State-Tree');

  if (isHtml || isRsc) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          return response;
        })
        .catch(async () => {
          // Try exact cache match
          const cached = await caches.match(request);
          if (cached) return cached;

          // For RSC payloads, try the HTML version
          if (isRsc) {
            const htmlReq = new Request(request.url, { headers: { accept: 'text/html' } });
            const htmlCached = await caches.match(htmlReq);
            if (htmlCached) return htmlCached;
          }

          // Fallback: serve the cached root page (client-side routing will handle it)
          const rootCached = await caches.match('/');
          if (rootCached) return rootCached;

          // Last resort: a minimal offline response
          return new Response(
            '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Duocards</title></head><body><div style="display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;text-align:center;padding:24px"><div><h2>📡 Carregando...</h2><p>Recarregue a página para usar o modo offline.</p><button onclick="location.reload()" style="margin-top:16px;padding:12px 24px;border-radius:16px;border:none;background:#58CC02;color:white;font-weight:bold;font-size:16px;cursor:pointer">Recarregar</button></div></div></body></html>',
            { status: 200, headers: { 'Content-Type': 'text/html' } }
          );
        })
    );
    return;
  }

  // Static assets (JS, CSS, images, fonts): cache-first
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => {
          // For font requests that fail offline, return empty response
          if (url.pathname.includes('fonts')) {
            return new Response('', { status: 200 });
          }
          return new Response('', { status: 503 });
        });
    })
  );
});

// Handle Push Notifications
self.addEventListener('push', function (event) {
  let data = {};
  try {
    data = event.data.json();
  } catch (e) {
    data = { title: 'Duocards', body: 'Hora de estudar!' };
  }

  const options = {
    body: data.body,
    icon: data.icon || '/icons/icon-192.png',
    badge: data.badge || '/icons/icon-192.png',
    data: { url: data.url || '/' },
    vibrate: [200, 100, 200, 100, 200, 100, 200],
    requireInteraction: true,
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i++) {
        let client = clientList[i];
        if (client.url.includes(event.notification.data.url) && 'focus' in client)
          return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(event.notification.data.url);
    })
  );
});
