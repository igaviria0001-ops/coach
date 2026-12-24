// Habla con el trabajador de modelos (mlworker.js). Un solo trabajador para Whisper y el analizador de sentido.
let W = null, seq = 0; const pend = new Map();
let dl = null; // quién muestra el avance de una descarga (solo la primera vez)
export const onDownload = (fn) => { dl = fn; };
const base = () => new URL('./', location.href).href;
// Cómo cargar los modelos en este equipo (lo decide asr.js según el celular y si ya se cerró antes por memoria)
let cfg = {}; export const setMlCfg = (c) => { cfg = c; };
export let memPeak = 0, memNow = 0, memLoad = 0; let memFn = null; export const onMem = (fn) => { memFn = fn; };

function worker() {
  if (W) return W;
  W = new Worker(new URL('mlworker.js', location.href), { type: 'module' });
  W.onmessage = (ev) => {
    const m = ev.data; if (m.type === 'download') { dl && dl(m.pct, m.kind); return; }
    if (m.type === 'mem') { if (m.load) memLoad = m.load; memNow = m.now; if (m.peak > memPeak) memPeak = m.peak; memFn && memFn(memNow, memPeak); return; }
    const p = pend.get(m.id); if (!p) return;
    pend.delete(m.id);
    if (m.type === 'error') p.rej(new Error(m.message)); else p.res(m);
  };
  W.onerror = (e) => { for (const [, p] of pend) p.rej(new Error(e.message || 'El trabajador de modelos falló')); pend.clear(); W = null; for (const k in loaded) loaded[k] = null; };
  return W;
}
function call(msg, transfer) {
  return new Promise((res, rej) => {
    const id = ++seq; pend.set(id, { res, rej });
    worker().postMessage({ ...msg, id, base: base(), cfg }, transfer || []);
  });
}

const loaded = {};
// Cargar un modelo con anticipación (por ejemplo, mientras la persona graba)
export function preload(kind) {
  if (!loaded[kind]) loaded[kind] = call({ cmd: 'load', kind }).then((r) => { try { const wk = cfg.wh === 'base' ? 'whb-ok' : 'wh-ok'; localStorage.setItem(kind === 'whisper' ? wk : kind === 'whenc' ? wk + '-e' : kind === 'whdec' ? wk + '-d' : 'sem-ok', '1'); } catch (e) { void e; } return r; }).catch((e) => { loaded[kind] = null; throw e; });
  return loaded[kind];
}
export async function asrChunk(pcm) {
  await preload('whisper');
  const copy = pcm.slice(); return call({ cmd: 'asr', pcm: copy }, [copy.buffer]);
}
// Whisper por mitades: primero el codificador de todos los trozos, luego (en otro trabajador) el decodificador
export async function encChunk(pcm) { await preload('whenc'); const copy = pcm.slice(); return call({ cmd: 'enc', pcm: copy }, [copy.buffer]); }
export async function decChunk(pcm, enc) { await preload('whdec'); const copy = pcm.slice(); return call({ cmd: 'dec', pcm: copy, data: enc.data, dims: enc.dims }, [copy.buffer, enc.data.buffer]); }
export async function embedTexts(texts) {
  await preload('sem');
  const r = await call({ cmd: 'embed', texts }); return r.vectors;
}
export const workerOk = () => typeof Worker !== 'undefined';
// Liberar la memoria: cerrar el trabajador entero (la memoria de WebAssembly solo se devuelve así).
// En el celular se hace después de cada modelo, para no tener los dos cargados a la vez.
export const resetPeak = () => { memPeak = 0; };
export function release() {
  if (W) { try { W.terminate(); } catch (e) { void e; } W = null; }
  for (const [, p] of pend) p.rej(new Error('cancelado')); pend.clear();
  for (const k in loaded) loaded[k] = null;
}
