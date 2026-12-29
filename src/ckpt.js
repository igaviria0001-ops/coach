// Avance guardado mientras Whisper escucha: cada trozo ya escuchado queda en el equipo.
// Si el navegador cierra la app por memoria (pasa en iPhone y en algunos Android), al volver a analizar
// la misma grabación sigue desde el trozo donde quedó, en vez de empezar de cero.
const DB = 'coach-avance';
let dbp = null;
function db() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('sin indexedDB'));
  if (!dbp) dbp = new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  return dbp;
}
const op = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('p', mode); const r = fn(t.objectStore('p')); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); };
// Huella de la grabación (ya preparada para el reconocedor): largo y una muestra de los valores
export function fingerprint(pcm) {
  let h = 2166136261 >>> 0; const step = Math.max(1, Math.floor(pcm.length / 4096));
  for (let i = 0; i < pcm.length; i += step) { h ^= Math.round(pcm[i] * 32767) & 0xffff; h = Math.imul(h, 16777619) >>> 0; }
  return pcm.length.toString(36) + '-' + h.toString(36);
}
export async function ckGet(key) { try { return await op('readonly', (s) => s.get(key)); } catch (e) { return undefined; } }
export async function ckPut(key, val) {
  try { await op('readwrite', (s) => s.put({ v: val, t: Date.now() }, key)); localStorage.setItem('ck-last', String(Date.now())); } catch (e) { void e; }
}
// Borra el avance de una grabación ya terminada, y cualquier avance de más de 3 días
export async function ckClear(prefix) {
  try {
    const keys = (await op('readonly', (s) => s.getAllKeys())) || []; const old = Date.now() - 3 * 864e5;
    for (const k of keys) { const v = String(k).startsWith(prefix) ? null : await ckGet(k); if (String(k).startsWith(prefix) || !v || v.t < old) await op('readwrite', (s) => s.delete(k)); }
  } catch (e) { void e; }
}
