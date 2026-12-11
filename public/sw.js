/*
 * Service worker: maakt de app offline bruikbaar.
 * Strategie: eerst het netwerk (zo krijg je updates als de server draait),
 * en als dat niet lukt de bewaarde kopie. Er wordt niets naar buiten gestuurd:
 * enkel bestanden van de app zelf (zelfde adres) worden bewaard.
 */
const CACHE = 'studietimer-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch {
        // ignoreVary: de server stuurt "Vary: Origin", maar module-scripts vragen met een Origin-header
        const opts = { ignoreSearch: true, ignoreVary: true };
        const hit = await cache.match(req, opts);
        if (hit) return hit;
        if (req.mode === 'navigate') {
          const index = (await cache.match('./', opts)) ?? (await cache.match('./index.html', opts));
          if (index) return index;
        }
        return Response.error();
      }
    })(),
  );
});

// Klik op een melding: breng de app naar voren
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const client = list[0];
      return client ? client.focus() : self.clients.openWindow('./');
    }),
  );
});
