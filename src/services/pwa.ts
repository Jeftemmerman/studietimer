/**
 * Registreert de service worker en bewaart de bestanden van de app,
 * zodat ze ook werkt als de lokale server niet draait (offline).
 */
const CACHE = 'studietimer-v1';

export async function registerPwa(): Promise<void> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('./sw.js');
    await new Promise((r) => setTimeout(r, 1500)); // laat de worker-chunk eerst laden
    const own = (u: string) => {
      try {
        return new URL(u, location.href).origin === location.origin;
      } catch {
        return false;
      }
    };
    const urls = new Set<string>([new URL('./', location.href).href]);
    document.querySelectorAll<HTMLLinkElement>('link[href]').forEach((l) => own(l.href) && urls.add(l.href));
    document.querySelectorAll<HTMLScriptElement>('script[src]').forEach((s) => own(s.src) && urls.add(s.src));
    for (const e of performance.getEntriesByType('resource')) if (own(e.name)) urls.add(e.name.split('#')[0]);
    ['icons/icon-192.png', 'icons/icon-512.png', 'icons/icon.svg', 'manifest.webmanifest'].forEach((p) =>
      urls.add(new URL(p, location.href).href),
    );
    urls.forEach((u) => u.endsWith('/sw.js') && urls.delete(u));

    const cache = await caches.open(CACHE);
    await cache.addAll([...urls]);
    // oude versies van de bestanden opruimen
    for (const req of await cache.keys()) {
      if (req.url.includes('/assets/') && !urls.has(req.url)) await cache.delete(req);
    }
  } catch (e) {
    console.warn('Offline-modus niet volledig ingesteld', e);
  }
}
