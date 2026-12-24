// Trabajador aparte para los modelos pesados (Whisper y el analizador de sentido): así la pantalla no se congela
// y la barra de progreso avanza de verdad mientras el modelo piensa.
import { wasmBytes } from './memhook.js';
import { pipeline, env } from '@huggingface/transformers';

let base = '', cfg = {};
const models = {};
let peak = 0; const tick = () => { const b = wasmBytes(); if (b > peak) peak = b; return b; };
setInterval(() => { const b = tick(); if (b) postMessage({ type: 'mem', now: b, peak }); }, 400);
const hc = self.navigator && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 2;

function setup(b, c) {
  if (base) return; base = b; cfg = c || {};
  env.allowLocalModels = false;
  env.backends.onnx.wasm.wasmPaths = new URL('ort-tf/', base).href;
  // varios hilos solo si la página está aislada (el service worker pone COOP/COEP); si no, uno
  // en el celular, un solo hilo: cada hilo suma memoria y el navegador cierra la página si se pasa
  env.backends.onnx.wasm.numThreads = cfg.threads || (self.crossOriginIsolated ? Math.max(1, Math.min(4, hc - 1)) : 1);
}

const WH = () => (cfg.wh === 'base' ? 'Xenova/whisper-base' : cfg.wh === 'q4' ? 'onnx-community/whisper-small' : 'Xenova/whisper-small');
const FILES = { whisper: [null, null], sem: ['Xenova/paraphrase-multilingual-MiniLM-L12-v2', ['onnx/model_quantized.onnx']] };
// ¿Ya está guardado en el equipo? Así nunca se muestra "descargando" cuando solo se está leyendo del disco.
async function cached(kind) {
  try { const c = await caches.open(env.cacheKey || 'transformers-cache'); const [n0, f0] = FILES[kind]; const name = n0 || WH(); const files = f0 || (cfg.wh === 'q4' ? ['onnx/encoder_model_q4.onnx', 'onnx/decoder_model_merged_q4.onnx'] : ['onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx']); for (const f of files) if (!(await c.match(`https://huggingface.co/${name}/resolve/main/${f}`, { ignoreVary: true, ignoreSearch: true }))) return false; return true; } catch (e) { return false; }
}
async function load(kind, id) {
  if (models[kind]) return models[kind];
  const seen = {}; const fresh = !(await cached(kind));
  const progress_callback = (p) => {
    if (!fresh || p.status !== 'progress' || !p.total) return;
    seen[p.file] = [p.loaded, p.total];
    const tot = Object.values(seen).reduce((a, x) => a + x[1], 0), got = Object.values(seen).reduce((a, x) => a + x[0], 0);
    if (tot > 5e6) postMessage({ id, type: 'download', kind, pct: Math.min(99, Math.round((got / tot) * 100)) });
  };
  // poca memoria: sin la reserva grande de ONNX (arena) ni los planes de memoria por adelantado
  let session_options = cfg.lowmem ? { enableCpuMemArena: false, enableMemPattern: false } : {};
  if (cfg.opt) session_options.graphOptimizationLevel = cfg.opt;
  if (cfg.noprepack) session_options.extra = { session: { disable_prepacking: '1' } };
  if (!Object.keys(session_options).length) session_options = undefined;
  const opts = kind === 'whisper'
    ? { dtype: cfg.wh === 'q4' ? { encoder_model: 'q4', decoder_model_merged: 'q4' } : { encoder_model: 'q8', decoder_model_merged: 'q8' }, device: 'wasm', progress_callback, session_options }
    : { dtype: 'q8', device: 'wasm', progress_callback, session_options };
  const name = kind === 'whisper' ? WH() : 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
  const task = kind === 'whisper' ? 'automatic-speech-recognition' : 'feature-extraction';
  models[kind] = await pipeline(task, name, opts);
  return models[kind];
}

self.onmessage = async (ev) => {
  const { id, cmd, base: b, cfg: c } = ev.data; setup(b, c);
  try {
    if (cmd === 'load') { await load(ev.data.kind, id); tick(); postMessage({ type: 'mem', now: wasmBytes(), peak, load: peak }); postMessage({ id, type: 'done', threads: env.backends.onnx.wasm.numThreads }); return; }
    if (cmd === 'asr') {
      const m = await load('whisper', id); const t0 = performance.now();
      const r = await m(ev.data.pcm, { language: 'spanish', task: 'transcribe', return_timestamps: cfg.ts === 'seg' ? true : 'word' });
      tick(); postMessage({ id, type: 'done', chunks: r.chunks || [], seg: cfg.ts === 'seg', ms: performance.now() - t0, peak });
      return;
    }
    if (cmd === 'embed') {
      const m = await load('sem', id);
      const out = await m(ev.data.texts, { pooling: 'mean', normalize: true });
      postMessage({ id, type: 'done', vectors: out.tolist() });
      return;
    }
  } catch (e) { postMessage({ id, type: 'error', message: String(e && e.message || e) }); }
};
