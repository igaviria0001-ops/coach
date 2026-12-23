// Guarda sesiones (medidas, texto y audio) en el propio equipo. Nada sale del teléfono.
const DB = 'coach-oratoria', V = 1;
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => { const r = indexedDB.open(DB, V); r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('sessions')) d.createObjectStore('sessions', { keyPath: 'id' }); if (!d.objectStoreNames.contains('audio')) d.createObjectStore('audio'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  return dbp;
}
const tx = async (store, mode, fn, strict) => { const d = await db(); return new Promise((res, rej) => { let t; try { t = d.transaction(store, mode, strict ? { durability: 'strict' } : undefined); } catch (e) { t = d.transaction(store, mode); } const s = t.objectStore(store); const out = fn(s); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error); }); };

export const saveSession = (s) => tx('sessions', 'readwrite', (st) => st.put(s));
export const deleteSession = async (id) => { await tx('sessions', 'readwrite', (st) => st.delete(id)); await tx('audio', 'readwrite', (st) => st.delete(id)); };
export async function listSessions() { const all = await tx('sessions', 'readonly', (st) => st.getAll()); return (all || []).sort((a, b) => a.date - b.date); }
export const getSession = (id) => tx('sessions', 'readonly', (st) => st.get(id));
export async function saveAudio(id, blob) {
  await tx('audio', 'readwrite', (st) => st.put(blob, id));
  // solo guardo el audio de las últimas 30 tomas, para no llenar el teléfono
  const keys = await tx('audio', 'readonly', (st) => st.getAllKeys());
  if (keys && keys.length > 30) { const ss = await listSessions(); const keep = new Set(ss.slice(-30).map((s) => s.id)); for (const k of keys) if (!keep.has(k) && !String(k).startsWith('pending')) await tx('audio', 'readwrite', (st) => st.delete(k)); }
}
export const getAudio = (id) => tx('audio', 'readonly', (st) => st.get(id));
// Toma pendiente: se guarda antes de analizar, así nunca se pierde aunque el navegador se cierre
// La toma que aún no se ha analizado: audio y datos van juntos en IndexedDB, escritos a disco de una (durability strict),
// para que sobreviva aunque el navegador se cierre a la fuerza. localStorage solo es un aviso rápido.
let pend = null;
export async function savePending(meta, blobs) {
  const m = { ...meta, n: blobs.length, date: Date.now() };
  await tx('audio', 'readwrite', (st) => st.put({ meta: m, blobs }, 'pending-take'), true);
  pend = m; try { localStorage.setItem('coach-pending', JSON.stringify(m)); } catch (e) { void e; }
}
// Al abrir: lo que diga el disco manda (por si localStorage no alcanzó a guardarse antes del cierre)
export async function loadPending() {
  try { const r = await getAudio('pending-take'); pend = r && r.meta ? r.meta : null; } catch (e) { pend = pendingLS(); }
  try { if (pend) localStorage.setItem('coach-pending', JSON.stringify(pend)); else localStorage.removeItem('coach-pending'); } catch (e) { void e; }
  return pend;
}
const pendingLS = () => { try { return JSON.parse(localStorage.getItem('coach-pending') || 'null'); } catch (e) { return null; } };
export function pendingMeta() { return pend || pendingLS(); }
export async function pendingBlobs() { const r = await getAudio('pending-take'); if (r && r.blobs) return r.blobs; const m = pendingLS(); const out = []; for (let i = 0; i < ((m && m.n) || 0); i++) out.push(await getAudio('pending-' + i)); return out; }
export async function clearPending() { pend = null; localStorage.removeItem('coach-pending'); await tx('audio', 'readwrite', (st) => st.delete('pending-take')); for (let i = 0; i < 6; i++) await tx('audio', 'readwrite', (st) => st.delete('pending-' + i)); }

const DEF = { engine: 'auto', liveFiller: 'off', fillers: {}, custom: [], minutesGoal: 10, name: '', askedPk: false, askedWh: false };
export function settings() { try { return { ...DEF, ...JSON.parse(localStorage.getItem('coach-settings') || '{}') }; } catch { return { ...DEF }; } }
export function saveSettings(s) { try { localStorage.setItem('coach-settings', JSON.stringify(s)); } catch { /* nada */ } }

export async function exportAll() { const ss = await listSessions(); return JSON.stringify({ app: 'coach-oratoria', v: 1, settings: settings(), sessions: ss }); }
export async function importAll(text) { const d = JSON.parse(text); if (d.app !== 'coach-oratoria') throw new Error('Ese archivo no es de esta app'); for (const s of d.sessions || []) await saveSession(s); if (d.settings) saveSettings({ ...settings(), ...d.settings }); return (d.sessions || []).length; }
