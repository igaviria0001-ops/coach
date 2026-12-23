// Funciona sin internet: guarda la app y, la primera vez que se usan, los modelos.
// Además activa el aislamiento entre orígenes para que el reconocedor use varios núcleos.
const VERSION = '__VERSION__';
const SHELL = ['./', 'index.html', 'app.js', 'app.css', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'fonts/space-grotesk-latin-wght-normal.woff2', 'mlworker.js', 'fonts/manrope-latin-wght-normal.woff2'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open('shell-' + VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('shell-') && k !== 'shell-' + VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
const isolate = (r) => {
  if (!r || r.status === 0 || r.type === 'opaque') return r;
  const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
};
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const heavy = /\/(models|ort|ort-tf|wllama|chunks|data)\//.test(url.pathname);
  if (heavy) {
    e.respondWith(caches.open('assets').then(async (c) => { const hit = await c.match(e.request); if (hit) return isolate(hit); const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return isolate(r); }));
    return;
  }
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) caches.open('shell-' + VERSION).then((c) => c.put(e.request, r.clone())); return isolate(r); }).catch(() => caches.match(e.request).then((m) => isolate(m || caches.match('index.html')))));
});
