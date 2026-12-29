// Informe técnico del equipo y rastro del último análisis (para saber dónde se cerró si el navegador lo mata).
export async function deviceInfo() {
  const n = navigator, out = {};
  out.equipo = n.userAgent;
  out.memoria = n.deviceMemory ? `${n.deviceMemory} GB (aprox.)` : 'no la informa';
  out.nucleos = n.hardwareConcurrency || '?';
  out.aislada = self.crossOriginIsolated ? 'sí' : 'no';
  try { if (performance.memory) out.limiteJS = Math.round(performance.memory.jsHeapSizeLimit / 1048576) + ' MB'; } catch (e) { void e; }
  try { if (n.userAgentData && n.userAgentData.getHighEntropyValues) { const h = await n.userAgentData.getHighEntropyValues(['bitness', 'architecture', 'model', 'platformVersion', 'fullVersionList']); out.bits = h.bitness || '?'; out.arquitectura = h.architecture || '?'; out.modelo = h.model || '?'; out.android = h.platformVersion || '?'; const ch = (h.fullVersionList || []).find((b) => /Chrome/.test(b.brand)); if (ch) out.chrome = ch.version; } } catch (e) { void e; }
  try {
    if (n.gpu) { const a = await n.gpu.requestAdapter(); if (a) { const i = a.info || (a.requestAdapterInfo ? await a.requestAdapterInfo() : {}); out.webgpu = `sí · ${[i.vendor, i.architecture, i.description].filter(Boolean).join(' ') || 'adaptador'} · buffer máx ${Math.round(a.limits.maxBufferSize / 1048576)} MB · f16 ${a.features.has('shader-f16') ? 'sí' : 'no'}`; } else out.webgpu = 'existe, pero sin adaptador'; } else out.webgpu = 'no';
  } catch (e) { out.webgpu = 'error: ' + (e && e.message); }
  try { const e = await n.storage.estimate(); out.espacio = `la app usa ${(e.usage / 1e9).toFixed(2)} GB de ${(e.quota / 1e9).toFixed(1)} GB permitidos (no es lo libre del celular)`; } catch (e) { void e; }
  try { const c = localStorage.getItem('nwh-cpu'); if (c) out.motorNativo = c; } catch (e) { void e; }
  try { out.instalada = matchMedia('(display-mode: standalone)').matches ? 'sí' : 'no'; } catch (e) { void e; }
  return out;
}
const KEY = 'diag-trail';
let last = 0, cur = null;
export function trailStart(info) { cur = { start: Date.now(), info, steps: [], done: false }; save(); }
export function trailStep(stage, mem) {
  if (!cur) return; const now = Date.now(); const s = { t: Math.round((now - cur.start) / 100) / 10, stage, ...mem };
  const prev = cur.steps[cur.steps.length - 1];
  // se guarda un paso nuevo solo si cambia la etapa (sin contar el %) o la memoria sube o baja más de 30 MB
  const key = (x) => String(x || '').replace(/\d+ ?%/g, '');
  const same = prev && key(prev.stage) === key(stage) && Math.abs((prev.wasm || 0) - (s.wasm || 0)) < 30 && Math.abs((prev.total || 0) - (s.total || 0)) < 30;
  if (same) { prev.t2 = s.t; prev.stage2 = stage; } else { cur.steps.push(s); if (cur.steps.length > 80) cur.steps.splice(1, 1); }
  last = now; save();
}
export function trailEnd(ok) { if (!cur) return; cur.done = ok ? 'bien' : 'con error'; save(); cur = null; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch (e) { void e; } };
export const lastTrail = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
// Memoria total de la página y sus trabajadores (solo si la página está aislada)
export async function totalMem() { try { if (self.crossOriginIsolated && performance.measureUserAgentSpecificMemory) { const r = await performance.measureUserAgentSpecificMemory(); return r.bytes; } } catch (e) { void e; } return 0; }
