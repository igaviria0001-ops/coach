// Trabajador aparte para los modelos pesados (Whisper y el analizador de sentido): así la pantalla no se congela
// y la barra de progreso avanza de verdad mientras el modelo piensa.
import { pipeline, env } from '@huggingface/transformers';

let base = '';
const models = {};
const hc = self.navigator && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 2;

function setup(b) {
  if (base) return; base = b;
  env.allowLocalModels = false;
  env.backends.onnx.wasm.wasmPaths = new URL('ort-tf/', base).href;
  // varios hilos solo si la página está aislada (el service worker pone COOP/COEP); si no, uno
  const phone = /Android|iPhone|iPad|Mobile/i.test(self.navigator ? navigator.userAgent : '');
  env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(phone ? 2 : 4, hc - 1)) : 1;
}

const FILES = { whisper: ['Xenova/whisper-small', ['onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx']], sem: ['Xenova/paraphrase-multilingual-MiniLM-L12-v2', ['onnx/model_quantized.onnx']] };
// ¿Ya está guardado en el equipo? Así nunca se muestra "descargando" cuando solo se está leyendo del disco.
async function cached(kind) {
  try { const c = await caches.open(env.cacheKey || 'transformers-cache'); const [name, files] = FILES[kind]; for (const f of files) if (!(await c.match(`https://huggingface.co/${name}/resolve/main/${f}`, { ignoreVary: true, ignoreSearch: true }))) return false; return true; } catch (e) { return false; }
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
  const opts = kind === 'whisper'
    ? { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, device: 'wasm', progress_callback }
    : { dtype: 'q8', device: 'wasm', progress_callback };
  const name = kind === 'whisper' ? 'Xenova/whisper-small' : 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
  const task = kind === 'whisper' ? 'automatic-speech-recognition' : 'feature-extraction';
  models[kind] = await pipeline(task, name, opts);
  return models[kind];
}

self.onmessage = async (ev) => {
  const { id, cmd, base: b } = ev.data; setup(b);
  try {
    if (cmd === 'load') { await load(ev.data.kind, id); postMessage({ id, type: 'done', threads: env.backends.onnx.wasm.numThreads }); return; }
    if (cmd === 'asr') {
      const m = await load('whisper', id); const t0 = performance.now();
      const r = await m(ev.data.pcm, { language: 'spanish', task: 'transcribe', return_timestamps: 'word' });
      postMessage({ id, type: 'done', chunks: r.chunks || [], ms: performance.now() - t0 });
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
