// Guarda sesiones (medidas, texto y audio) en el propio equipo. Nada sale del teléfono.
const DB = 'coach-oratoria', V = 1;
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => { const r = indexedDB.open(DB, V); r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('sessions')) d.createObjectStore('sessions', { keyPath: 'id' }); if (!d.objectStoreNames.contains('audio')) d.createObjectStore('audio'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  return dbp;
}
const tx = async (store, mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(store, mode); const s = t.objectStore(store); const out = fn(s); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error); }); };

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
export async function savePending(meta, blobs) { for (let i = 0; i < blobs.length; i++) await tx('audio', 'readwrite', (st) => st.put(blobs[i], 'pending-' + i)); try { localStorage.setItem('coach-pending', JSON.stringify({ ...meta, n: blobs.length, date: Date.now() })); } catch (e) { void e; } }
export function pendingMeta() { try { return JSON.parse(localStorage.getItem('coach-pending') || 'null'); } catch (e) { return null; } }
export async function pendingBlobs(n) { const out = []; for (let i = 0; i < n; i++) out.push(await getAudio('pending-' + i)); return out; }
export async function clearPending() { const m = pendingMeta(); localStorage.removeItem('coach-pending'); for (let i = 0; i < ((m && m.n) || 6); i++) await tx('audio', 'readwrite', (st) => st.delete('pending-' + i)); }

const DEF = { engine: 'auto', liveFiller: 'off', fillers: {}, custom: [], minutesGoal: 10, name: '', askedPk: false, askedWh: false };
export function settings() { try { return { ...DEF, ...JSON.parse(localStorage.getItem('coach-settings') || '{}') }; } catch { return { ...DEF }; } }
export function saveSettings(s) { try { localStorage.setItem('coach-settings', JSON.stringify(s)); } catch { /* nada */ } }

export async function exportAll() { const ss = await listSessions(); return JSON.stringify({ app: 'coach-oratoria', v: 1, settings: settings(), sessions: ss }); }
export async function importAll(text) { const d = JSON.parse(text); if (d.app !== 'coach-oratoria') throw new Error('Ese archivo no es de esta app'); for (const s of d.sessions || []) await saveSession(s); if (d.settings) saveSettings({ ...settings(), ...d.settings }); return (d.sessions || []).length; }
