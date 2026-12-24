// Funciona sin internet: guarda la app y, la primera vez que se usan, los modelos.
// Además activa el aislamiento entre orígenes para que el reconocedor use varios núcleos.
// La copia de la app se llama 'coach-shell-…' (antes 'shell-…', el mismo nombre que usaba el teleprompter: se borraban entre ellos).
// Los modelos pesados van en 'assets', compartida con el teleprompter: ninguna de las dos la borra.
const VERSION = '__VERSION__';
const SHELL = ['./', 'index.html', 'app.js', 'app.css', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'fonts/space-grotesk-latin-wght-normal.woff2', 'mlworker.js', 'fonts/manrope-latin-wght-normal.woff2'];
// ── Nunca «No se puede acceder a este sitio» (ERR_FAILED) ──
// Todas las apps de igaviria0001-ops.github.io comparten el mismo espacio de copias: cada una borra SOLO las suyas.
// Al abrir: primero la red; sin red, la copia; sin copia, espera a la red; sin nada, una página propia que se abre
// sola al volver la conexión. Si al aparato le borran la copia, se vuelve a armar sola con la siguiente visita con internet.
const SIN_RED = "<!doctype html><html lang=\"es\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"theme-color\" content=\"#05060b\"><title>Coach de oratoria</title><style>html,body{margin:0;height:100%;background:#05060b;color:#f6f2ff;font:600 17px system-ui,sans-serif;display:grid;place-items:center;text-align:center}main{padding:24px;max-width:430px}h1{font:900 30px system-ui,sans-serif;margin:0 0 14px;color:#7c5cff}p{opacity:.86;line-height:1.45;margin:8px 0}button{margin-top:16px;font:800 16px system-ui,sans-serif;color:#fff;border:0;border-radius:999px;padding:12px 28px;background:linear-gradient(90deg,#7c5cff,#ff5c8a)}</style></head><body><main><h1>Coach de oratoria</h1><p>Ahora no hay conexión, y este aparato todavía no tiene la copia para abrir Coach de oratoria sin internet.</p><p>Se abre sola apenas vuelva la conexión.</p><button onclick=\"location.reload()\">Reintentar</button></main><script>addEventListener(\"online\",function(){location.reload()});setInterval(function(){if(navigator.onLine)location.reload()},8000)</script></body></html>";
const espera = ms => new Promise(ok => setTimeout(ok, ms));
const aTiempo = (p, ms) => Promise.race([p, espera(ms).then(() => { throw new Error('lento'); })]);
const nada = p => Promise.resolve().then(() => p).catch(() => undefined); // si el almacenamiento falla, se sigue sin copia
const entrega = r => (r && r.redirected) ? Response.redirect(r.url, 302) : r; // a una navegación no se le entrega una respuesta redirigida
const sinRed = () => new Response(SIN_RED, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
// vuelve a guardar lo que falte de la lista (uno por uno; sin red se deja para la próxima)
async function reparar(cache, lista) {
  try { const c = await caches.open(cache);
    for (const f of lista) { if (await c.match(f)) continue; const r = await fetch(f, { cache: 'no-cache' }); if (r.ok && !r.redirected) await c.put(f, r); }
  } catch (e) { /* sin red o sin espacio */ }
}
async function navegar(e, { copia, guardar, arreglar, tope }) {
  const url = e.request.url, net = fetch(url, { cache: 'no-cache', credentials: 'same-origin' }); net.catch(() => {});
  let mala;
  try { const r = tope ? await aTiempo(net, tope) : await net; if (r.status < 500) { if (r.ok && !r.redirected && guardar) { const cp = r.clone(); e.waitUntil(nada(guardar(cp))); } if (arreglar) e.waitUntil(nada(arreglar())); return entrega(r); } mala = r; } catch (err) { /* sin red */ }
  const c = await nada(copia()); if (c) return c;
  if (mala) return mala;
  if (tope) try { const r = await aTiempo(net, 30000); if (r.status < 500 && arreglar) e.waitUntil(nada(arreglar())); return entrega(r); } catch (err) { /* sin red */ }
  try { await espera(1500); return entrega(await aTiempo(fetch(url, { cache: 'reload', credentials: 'same-origin' }), 20000)); } catch (err) { /* nada */ }
  return sinRed();
}
const MIA = 'coach-shell-', SHELLC = MIA + VERSION;
const esMia = async (k) => { // las copias 'shell-…' de antes no decían de qué app eran: es mía si todo lo que guarda es de esta app
  if (k.startsWith(MIA)) return k !== SHELLC;
  if (!k.startsWith('shell-')) return false;
  const ks = await (await caches.open(k)).keys(); return ks.length > 0 && ks.every((r) => r.url.startsWith(self.registration.scope));
};
self.addEventListener('install', (e) => { e.waitUntil(caches.open(SHELLC).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil((async () => { try { for (const k of await caches.keys()) if (await esMia(k)) await caches.delete(k); } catch (err) { /* nada */ } await self.clients.claim(); })()); });
const isolate = (r) => {
  if (!r || r.status === 0 || r.type === 'opaque') return r;
  const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
};
const isolateNav = (r) => (r && r.status >= 300 && r.status < 400) ? r : isolate(r);
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const heavy = /\/(models|ort|ort-tf|wllama|chunks|data)\//.test(url.pathname);
  if (heavy) {
    e.respondWith(nada(caches.open('assets')).then(async (c) => { const hit = c && await nada(c.match(e.request)); if (hit) return isolate(hit); const r = await fetch(e.request); if (r.ok && c) { const cp = r.clone(); c.put(e.request, cp).catch(() => {}); } return isolate(r); }));
    return;
  }
  if (e.request.mode === 'navigate') {
    e.respondWith(navegar(e, {
      copia: async () => (await nada(caches.match(e.request, { ignoreSearch: true }))) || caches.match('index.html'),
      guardar: (r) => caches.open(SHELLC).then((c) => c.put(e.request, r)),
      arreglar: () => reparar(SHELLC, SHELL)
    }).then(isolateNav));
    return;
  }
  // la copia se saca ANTES de aislar (aislar usa el cuerpo de la respuesta y después ya no se puede copiar)
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(SHELLC).then((c) => c.put(e.request, cp)).catch(() => {}); } return isolate(r); })
    .catch(() => nada(caches.match(e.request)).then((m) => m ? isolate(m) : Response.error())));
});
