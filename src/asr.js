// Pasar la voz a texto en el propio equipo, gratis. Tres motores:
//  - Rápido (Vosk, 39 MB): instantáneo, pero se equivoca mucho con micrófonos de celular o habla natural. Sin puntuación.
//  - Equilibrado (Whisper small, ~240 MB, se baja una vez): muy bueno en español y liviano para el celular. Con puntuación.
//    No escribe los "eh": esos los detecta el análisis del sonido.
//  - Preciso (Parakeet v3, ~700 MB, se baja una vez): casi perfecto en español, con puntuación y con los "eh". Mejor en computador.
// Los dos devuelven palabras con su hora: [{w, start, end}].

import { segWords } from './segwords.js';
import { preload, asrChunk, encChunk, decChunk, onDownload, workerOk, release, setMlCfg } from './ml.js';

import { fingerprint, ckGet, ckPut, ckClear } from './ckpt.js';
import { NATIVE, nativeTranscribe, nativeDownload, nativeStatus, nativeReadyCached, nativeWarm } from './native.js';
export { NATIVE };
export const ENGINES = {
  vosk: { name: 'Rápido', detail: 'Vosk · 39 MB · al instante, pero se equivoca más', mb: 39, punct: false },
  whisper: { name: 'Equilibrado', detail: 'Whisper small · unos 240 MB la primera vez · ideal en celular', mb: 240, punct: true },
  parakeet: { name: 'Preciso', detail: 'Parakeet v3 · unos 700 MB la primera vez · ideal en computador', mb: 700, punct: true },
  none: { name: 'Sin transcripción', detail: 'Solo ritmo, pausas, tono, volumen y "eh" por sonido', mb: 0, punct: false },
};

export const isPhone = () => /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || localStorage.getItem('force-phone') === '1';
// Tamaño del Whisper: small (Equilibrado) o base (Ligero, la mitad de memoria) en celulares que se quedaron sin memoria
export const whSize = () => { const v = localStorage.getItem('wh-size'); return v === 'base' || v === 'q4' ? v : 'small'; };
export const applyMlCfg = () => setMlCfg({ threads: isPhone() ? 1 : 0, lowmem: isPhone(), wh: whSize(), opt: localStorage.getItem('ml-opt') || '', noprepack: localStorage.getItem('ml-noprepack') === '1', ts: tsMode(), split: splitMode() });
// En el celular Whisper va por mitades (codificador y luego decodificador, nunca los dos cargados a la vez)
export const splitMode = () => { const v = localStorage.getItem('ml-split'); return v ? v === '1' : (isPhone() || (navigator.deviceMemory || 4) < 8); };
// Tiempos por palabra con las atenciones de Whisper cuestan ~1.300 MB extra: en el celular (o equipos con poca memoria)
// Whisper da frases con su tiempo y la app ubica cada palabra dentro de la frase según dónde suena la voz.
export const tsMode = () => localStorage.getItem('ml-ts') || ((isPhone() || (navigator.deviceMemory || 4) < 8) ? 'seg' : 'word');
applyMlCfg();
// Con la versión por mitades el Equilibrado completo ya no se queda sin memoria: si el celular había pasado solo al liviano, vuelve al completo una vez
try { if (!localStorage.getItem('mem-v3')) { if (localStorage.getItem('wh-size') === 'base' && +(localStorage.getItem('mem-crash') || 0) >= 2) { localStorage.setItem('wh-size', 'small'); localStorage.setItem('mem-back', '1'); } localStorage.removeItem('mem-crash'); localStorage.removeItem('mem-fallback'); localStorage.setItem('mem-v3', '1'); applyMlCfg(); } } catch (e) { void e; }
// Marca mientras Whisper trabaja: si al abrir de nuevo la marca sigue ahí con la app en pantalla, el navegador la cerró por memoria.
export function busyMark(on) { try { if (on) localStorage.setItem('asr-busy', JSON.stringify({ wh: whSize(), ts: tsMode(), t: Date.now(), hidden: document.visibilityState === 'hidden' })); else localStorage.removeItem('asr-busy'); } catch (e) { void e; } }
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { try { const b = JSON.parse(localStorage.getItem('asr-busy') || 'null'); if (b && document.visibilityState === 'hidden') { b.hidden = true; localStorage.setItem('asr-busy', JSON.stringify(b)); } } catch (e) { void e; } });
// Al abrir: ¿se cerró la última vez mientras escuchaba? A la segunda vez, el celular pasa al Whisper liviano.
export function checkCrash() {
  let b = null; try { b = JSON.parse(localStorage.getItem('asr-busy') || 'null'); localStorage.removeItem('asr-busy'); } catch (e) { return null; }
  if (!b || b.hidden || Date.now() - b.t > 36e5) return null;
  // si guardó avance durante esa vez, al reintentar sigue desde ahí: no hace falta pasar al liviano
  if (+(localStorage.getItem('ck-last') || 0) > b.t) return 'crash';
  const n = (+localStorage.getItem('mem-crash') || 0) + 1; localStorage.setItem('mem-crash', String(n));
  if (n >= 2 && b.wh === 'small' && isPhone()) { localStorage.setItem('wh-size', 'base'); localStorage.setItem('mem-fallback', '1'); applyMlCfg(); return 'fallback'; }
  return 'crash';
}
// Recomendado según el equipo: Equilibrado en el celular; en un computador con memoria de sobra, el Preciso.
export function autoEngine() {
  if (NATIVE) return 'whisper';
  const mem = navigator.deviceMemory || 4;
  if (!isPhone() && mem >= 8) return 'parakeet';
  return mem >= 2 ? 'whisper' : 'vosk';
}

// ---------- Vosk ----------
let voskModel = null;
async function loadVosk(onStatus) {
  if (voskModel) return voskModel;
  onStatus && onStatus('Cargando el reconocedor rápido…');
  const m = await import('vosk-browser');
  const V = [m, m && m.default, m && m.default && m.default.Vosk, m && m.Vosk, self.Vosk].find((c) => c && typeof c.createModel === 'function');
  if (!V) throw new Error('No pude iniciar el reconocedor de voz');
  const url = new URL('models/vosk-model-small-es-0.42.tar.gz', location.href).href;
  voskModel = await Promise.race([V.createModel(url), new Promise((_, rej) => setTimeout(() => rej(new Error('El reconocedor tardó demasiado en cargar')), 180000))]);
  return voskModel;
}
function voskRecognize(model, pcm16k, onProgress) {
  return new Promise((resolve, reject) => {
    const rec = new model.KaldiRecognizer(16000); rec.setWords(true);
    const words = []; const dur = pcm16k.length / 16000; let finished = false, deb = 0;
    const finish = () => { if (finished) return; finished = true; clearTimeout(guard); clearTimeout(deb); setTimeout(() => { try { rec.remove(); } catch (e) { /* nada */ } }, 50); resolve(words); };
    const guard = setTimeout(finish, Math.max(90000, dur * 6000));
    rec.on('result', (m) => { const list = (m.result && m.result.result) || []; for (const w of list) if (w.word !== '[unk]') words.push({ w: w.word, start: w.start, end: w.end, conf: w.conf }); const last = list[list.length - 1]; if (last) onProgress && onProgress(Math.min(0.99, last.end / dur)); });
    rec.on('error', (e) => { if (!finished) { finished = true; clearTimeout(guard); reject(e); } });
    const CH = 16000; let off = 0;
    const pump = () => {
      for (let k = 0; k < 8 && off < pcm16k.length; k++, off += CH) rec.acceptWaveformFloat(pcm16k.slice(off, off + CH), 16000);
      if (off < pcm16k.length) setTimeout(pump, 0);
      else { rec.retrieveFinalResult(); const s = new model.KaldiRecognizer(16000); s.on('result', () => { try { s.remove(); } catch (e) { /* nada */ } deb = setTimeout(finish, 80); }); s.retrieveFinalResult(); }
    };
    pump();
  });
}

// ---------- Parakeet ----------
let pk = null;
async function loadParakeet(onStatus) {
  if (pk) return pk;
  const { fromHub } = await import('parakeet.js');
  const ort = await import('onnxruntime-web');
  const o = ort.default || ort; o.env.wasm.wasmPaths = new URL('ort/', location.href).href;
  pk = await fromHub('parakeet-tdt-0.6b-v3', {
    backend: 'wasm', encoderQuant: 'int8', decoderQuant: 'int8', preprocessorBackend: 'js',
    progress: ({ loaded, total, file }) => onStatus && onStatus(`Bajando el reconocedor preciso (solo la primera vez): ${file.startsWith('encoder') ? 'parte grande' : 'parte chica'} ${Math.round((loaded / total) * 100)} %`),
  });
  localStorage.setItem('pk-ok', '1');
  return pk;
}
async function parakeetRecognize(model, pcm16k, onProgress) {
  const dur = pcm16k.length / 16000; const words = [];
  // trozos de 60 s cortados en silencios, para no gastar demasiada memoria
  const cuts = []; let s = 0;
  while (s < pcm16k.length) {
    let e = Math.min(pcm16k.length, s + 60 * 16000);
    if (e < pcm16k.length) { let best = e, bestE = 1e9; for (let k = e - 16000 * 5; k < e; k += 160) { let a = 0; for (let j = 0; j < 160; j++) a += pcm16k[k + j] ** 2; if (a < bestE) { bestE = a; best = k; } } e = best; }
    cuts.push([s, e]); s = e;
  }
  for (const [a, b] of cuts) {
    const r = await model.transcribe(pcm16k.subarray(a, b), 16000, { returnTimestamps: true, timeOffset: a / 16000 });
    for (const w of r.words || []) words.push({ w: w.text, start: w.start_time, end: w.end_time });
    onProgress && onProgress(b / pcm16k.length);
  }
  void dur; return words;
}

// ---------- Whisper (transformers.js) ----------
let wh = null;
async function loadWhisper(onStatus) {
  if (wh) return wh;
  onStatus && onStatus('Preparando el reconocedor equilibrado…');
  const T = await import('@huggingface/transformers');
  T.env.allowLocalModels = false;
  T.env.backends.onnx.wasm.wasmPaths = new URL('ort-tf/', location.href).href;
  const seen = {};
  wh = await T.pipeline('automatic-speech-recognition', 'Xenova/whisper-small', {
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, device: 'wasm',
    progress_callback: (p) => {
      if (p.status !== 'progress' || !p.total) return; if (!seen[p.file] && p.loaded < p.total) seen._fresh = [0, 0]; seen[p.file] = [p.loaded, p.total]; if (!seen._fresh) return;
      const tot = Object.values(seen).reduce((a, x) => a + x[1], 0), got = Object.values(seen).reduce((a, x) => a + x[0], 0);
      if (tot > 5e6) onStatus && onStatus(`Bajando el reconocedor equilibrado (solo la primera vez): ${Math.round((got / tot) * 100)} %`);
    },
  });
  localStorage.setItem('wh-ok', '1');
  return wh;
}
// trozos de 12 a 20 s cortados en el silencio más hondo: Whisper trabaja con ventanas de 30 s y se confunde menos con trozos cortos
function silenceCuts(pcm, minS = 12, maxS = 20) {
  const SR = 16000, win = 320, e = [];
  for (let i = 0; i + win <= pcm.length; i += win) { let a = 0; for (let k = 0; k < win; k++) a += pcm[i + k] * pcm[i + k]; e.push(a); }
  const cuts = [0]; let last = 0;
  while (pcm.length - last > (maxS + 2) * SR) {
    const lo = Math.floor((last + minS * SR) / win), hi = Math.floor((last + maxS * SR) / win); let best = lo;
    for (let j = lo; j < hi; j++) if (e[j] < e[best]) best = j;
    last = best * win; cuts.push(last);
  }
  cuts.push(pcm.length); return cuts;
}
// Whisper a veces repite una frase en bucle: se quita lo que se repite más de 2 veces seguidas
function dropLoops(words) {
  const out = [];
  for (const w of words) {
    out.push(w);
    for (let n = 1; n <= 6; n++) {
      if (out.length < n * 3) continue;
      const k = out.length; const key = (i) => out.slice(i, i + n).map((x) => x.w.toLowerCase()).join(' ');
      if (key(k - n) === key(k - 2 * n) && key(k - n) === key(k - 3 * n)) { out.splice(k - n, n); break; }
    }
  }
  return out;
}
// Whisper en el trabajador aparte: la pantalla sigue fluida y la barra avanza según lo que tarda cada trozo en este equipo.
// Por mitades: primero el codificador de todos los trozos, se libera esa memoria, y luego el decodificador.
async function whisperSplit(pcm16k, onProgress, onStatus) {
  const cuts = silenceCuts(pcm16k, 18, 27); const n = cuts.length - 1;
  const tickFor = (est, len, at) => { const t0 = performance.now(); const expect = est * (0.55 + 0.45 * Math.min(1, len / 25)); return setInterval(() => { const f = 1 - Math.exp(-(performance.now() - t0) / expect * 1.6); at(Math.min(0.97, f)); }, 150); };
  let ee = +localStorage.getItem('wh-ms-e') || 16000, ed = +localStorage.getItem('wh-ms-d') || 11000;
  const E = Math.min(0.75, Math.max(0.3, ee / (ee + ed))); // parte de la barra para el oído, según lo que tardó la vez anterior
  const encs = []; const fp = `s|${whSize()}|${tsMode()}|${fingerprint(pcm16k)}|`; const done = [];
  let resumed = 0;
  for (let c = 0; c < n; c++) {
    // avance guardado de una vez anterior que no alcanzó a terminar
    const dw = await ckGet(fp + 'd' + c); if (dw) { done[c] = dw.v; encs.push(null); resumed++; onProgress && onProgress(E * (c + 1) / n); continue; }
    const ew = await ckGet(fp + 'e' + c); if (ew) { encs.push(ew.v); resumed++; onProgress && onProgress(E * (c + 1) / n); continue; }
    if (resumed && onStatus) { onStatus('Sigo desde donde había quedado…'); resumed = 0; }
    const len = (cuts[c + 1] - cuts[c]) / 16000; const t0 = performance.now();
    const tk = tickFor(ee, len, (f) => onProgress && onProgress(E * (c + f) / n));
    try { const en = await encChunk(pcm16k.subarray(cuts[c], cuts[c + 1])); encs.push(en); await ckPut(fp + 'e' + c, { data: en.data.slice(), dims: en.dims }); } finally { clearInterval(tk); }
    // medido: la 1ª pasada del codificador no pide memoria extra, pero la 2ª en el mismo trabajador pide ~1.400 MB.
    // Por eso cada trozo usa un trabajador nuevo (recargar el codificador tarda unos segundos y la memoria queda en ~200 MB).
    if (c < n - 1) release();
    if (c > 0 || n === 1) ee = Math.round(ee * 0.4 + (performance.now() - t0) * 0.6 / (0.55 + 0.45 * Math.min(1, len / 25)));
    onProgress && onProgress(E * (c + 1) / n);
  }
  release(); // se libera el codificador antes de cargar el decodificador
  let words = [];
  for (let c = 0; c < n; c++) {
    if (done[c]) { words.push(...done[c]); onProgress && onProgress(E + (1 - E) * (c + 1) / n); continue; }
    const len = (cuts[c + 1] - cuts[c]) / 16000; const off = cuts[c] / 16000; const t0 = performance.now();
    const tk = tickFor(ed, len, (f) => onProgress && onProgress(E + (1 - E) * (c + f) / n));
    let r; try { r = await decChunk(pcm16k.subarray(cuts[c], cuts[c + 1]), encs[c]); } finally { clearInterval(tk); }
    encs[c] = null; const cw = segWords(r.chunks || [], pcm16k.subarray(cuts[c], cuts[c + 1]), off); words.push(...cw);
    await ckPut(fp + 'd' + c, cw);
    if (c > 0 || n === 1) ed = Math.round(ed * 0.4 + (performance.now() - t0) * 0.6 / (0.55 + 0.45 * Math.min(1, len / 25)));
    onProgress && onProgress(E + (1 - E) * (c + 1) / n);
  }
  try { localStorage.setItem('wh-ms-e', String(ee)); localStorage.setItem('wh-ms-d', String(ed)); } catch (e) { void e; }
  release(); await ckClear(fp);
  return dropLoops(words);
}
async function whisperWorker(pcm16k, onProgress) {
  const cuts = silenceCuts(pcm16k, 18, 27); const n = cuts.length - 1; let words = [];
  let est = +localStorage.getItem('wh-ms') || (isPhone() ? 14000 : 7000);
  const fp = `w|${whSize()}|${tsMode()}|${fingerprint(pcm16k)}|`;
  for (let c = 0; c < n; c++) {
    const dw = await ckGet(fp + c); if (dw) { words.push(...dw.v); onProgress && onProgress((c + 1) / n); continue; }
    const off = cuts[c] / 16000; const w0 = words.length; const t0 = performance.now(); const len = (cuts[c + 1] - cuts[c]) / 16000;
    const expect = est * (0.55 + 0.45 * Math.min(1, len / 25));
    const tick = setInterval(() => { const f = 1 - Math.exp(-(performance.now() - t0) / expect * 1.6); onProgress && onProgress((c + Math.min(0.97, f)) / n); }, 150);
    let r; try { r = await asrChunk(pcm16k.subarray(cuts[c], cuts[c + 1])); } finally { clearInterval(tick); }
    if (r.seg) words.push(...segWords(r.chunks || [], pcm16k.subarray(cuts[c], cuts[c + 1]), off));
    else for (const ch of r.chunks || []) { const t = (ch.text || '').trim(); if (!t) continue; const a = ch.timestamp[0] ?? 0, b = ch.timestamp[1] ?? a + 0.3; words.push({ w: t, start: a + off, end: Math.max(a + 0.05, b) + off }); }
    const took = performance.now() - t0; est = Math.round(est * 0.4 + took * 0.6 / (0.55 + 0.45 * Math.min(1, len / 25)));
    try { localStorage.setItem('wh-ms', String(est)); } catch (e) { void e; }
    await ckPut(fp + c, words.slice(w0));
    onProgress && onProgress((c + 1) / n);
  }
  await ckClear(fp);
  return dropLoops(words);
}
async function whisperRecognize(asr, pcm16k, onProgress) {
  const cuts = silenceCuts(pcm16k); let words = [];
  for (let c = 0; c < cuts.length - 1; c++) {
    const off = cuts[c] / 16000;
    const r = await asr(pcm16k.subarray(cuts[c], cuts[c + 1]), { language: 'spanish', task: 'transcribe', return_timestamps: 'word' });
    for (const ch of r.chunks || []) { const t = (ch.text || '').trim(); if (!t) continue; const a = ch.timestamp[0] ?? 0, b = ch.timestamp[1] ?? a + 0.3; words.push({ w: t, start: a + off, end: Math.max(a + 0.05, b) + off }); }
    onProgress && onProgress(cuts[c + 1] / pcm16k.length);
  }
  words = dropLoops(words);
  return words;
}

// Antes de reconocer: quita el zumbido grave y sube el volumen si la grabación quedó baja (no cambia el audio guardado ni las medidas)
export function forAsr(pcm) {
  const out = new Float32Array(pcm.length); let y1 = 0, x1 = 0; const a = Math.exp(-2 * Math.PI * 70 / 16000);
  for (let i = 0; i < pcm.length; i++) { const y = a * (y1 + pcm[i] - x1); x1 = pcm[i]; y1 = y; out[i] = y; }
  const abs = Float32Array.from(out, Math.abs).sort(); const pk = abs[Math.floor(abs.length * 0.999)] || 1e-6;
  const g = Math.min(20, 0.5 / pk); if (g > 1.05) for (let i = 0; i < out.length; i++) out[i] *= g;
  return out;
}

// App de Android: escuchar por partes MIENTRAS grabas. Cada ~25 s se corta en el silencio más hondo y el teléfono
// pasa ese trozo a texto; al terminar solo queda el último trozo, así el análisis de una toma larga sale casi de una.
const lives = new Map();
export function liveStart(rec) {
  if (!NATIVE || !nativeReadyCached()) return null;
  const L = { upTo: 0, words: [], busy: null, stopped: false, failed: false };
  L.timer = setInterval(() => liveStep(L, rec), 2000);
  return L;
}
function liveStep(L, rec) {
  if (L.busy || L.stopped || L.failed || rec.len - L.upTo < 30 * 16000) return;
  const seg = rec.range(L.upTo, L.upTo + 28 * 16000);
  // el punto más silencioso (ventanas de 100 ms) entre los 18 y los 28 s del trozo
  const W = 1600; let cut = seg.length, bv = Infinity;
  for (let s = 18 * 16000; s + W <= seg.length; s += 800) { let e = 0; for (let i = s; i < s + W; i += 4) e += seg[i] * seg[i]; if (e < bv) { bv = e; cut = s + W / 2; } }
  const piece = seg.subarray(0, cut); const off = L.upTo / 16000;
  L.busy = nativeTranscribe(forAsr(piece), null, 3)
    .then((ws) => { if (L.failed) return; for (const w of ws) L.words.push({ ...w, start: w.start + off, end: w.end + off }); L.upTo += cut; })
    .catch(() => { L.failed = true; })
    .finally(() => { L.busy = null; });
}
// Al terminar la grabación: deja lo escuchado listo para el análisis de esa misma grabación
export function liveStop(L, pcm) {
  if (!L) return; clearInterval(L.timer); L.stopped = true;
  if (!L.failed && (L.upTo || L.busy)) { lives.set(fingerprint(pcm), L); if (lives.size > 6) lives.delete(lives.keys().next().value); }
}
export const liveDrop = (L) => { if (L) { clearInterval(L.timer); L.stopped = true; L.failed = true; } };

// Pasa a texto con el motor elegido. Devuelve {words, engine, punct, ms}.
export async function transcribe(engine, pcm16k, { onStatus, onProgress } = {}) {
  const t0 = performance.now();
  if (engine === 'none') return { words: [], engine, punct: false, ms: 0 };
  if (engine === 'whisper' && NATIVE) {
    // App de Android: Whisper dentro del teléfono. Si se fue escuchando mientras grababas, solo falta el último trozo.
    if (!nativeReadyCached()) { const st = await nativeStatus(); if (!st.modelReady) { onStatus && onStatus('Descargando el motor (solo esta vez)…'); await nativeDownload((pct) => onStatus && onStatus(`Descargando el motor (solo esta vez): ${pct} %`)); } }
    const key = fingerprint(pcm16k); const L = lives.get(key); lives.delete(key);
    let pre = [], from = 0;
    if (L && !L.failed) {
      if (L.busy) { onStatus && onStatus('Terminando lo que ya iba escuchando…'); await L.busy; }
      if (!L.failed) { pre = L.words; from = L.upTo; }
    }
    onStatus && onStatus(from ? 'Escuchando el final…' : 'Escuchando lo que dijiste…');
    const tail = pcm16k.subarray(from); const off = from / 16000; let tw = [];
    if (tail.length > 8000) tw = (await nativeTranscribe(forAsr(tail), onProgress)).map((w) => ({ ...w, start: w.start + off, end: w.end + off }));
    return { words: dropLoops([...pre, ...tw]), engine, punct: true, ms: performance.now() - t0 };
  }
  pcm16k = forAsr(pcm16k);
  if (engine === 'whisper' && workerOk()) {
    try {
      onStatus && onStatus(whisperCached() ? 'Preparando el motor…' : 'Preparando el motor equilibrado…');
      onDownload((pct) => onStatus && onStatus(`Descargando el motor equilibrado (solo esta vez): ${pct} %`));
      busyMark(true);
      await preload(splitMode() ? 'whenc' : 'whisper');
      onDownload(null);
      onStatus && onStatus('Escuchando lo que dijiste…');
      if (splitMode()) onDownload((pct) => onStatus && onStatus(`Descargando la segunda parte del motor (solo esta vez): ${pct} %`));
      const words = splitMode() ? await whisperSplit(pcm16k, onProgress, onStatus) : await whisperWorker(pcm16k, onProgress);
      onDownload(null);
      busyMark(false);
      if (isPhone()) release(); // en el celular se libera Whisper antes del analizador de sentido
      return { words, engine, punct: true, ms: performance.now() - t0 };
    } catch (e) { busyMark(false); console.warn('Trabajador de Whisper falló', e); onDownload(null); release(); if (isPhone()) throw e; }
  }
  if (engine === 'whisper') {
    const m = await loadWhisper(onStatus); onStatus && onStatus('Escuchando lo que dijiste…');
    const words = await whisperRecognize(m, pcm16k, onProgress);
    return { words, engine, punct: true, ms: performance.now() - t0 };
  }
  if (engine === 'parakeet') {
    const m = await loadParakeet(onStatus); onStatus && onStatus('Escuchando lo que dijiste…');
    const words = await parakeetRecognize(m, pcm16k, onProgress);
    return { words, engine, punct: true, ms: performance.now() - t0 };
  }
  const m = await loadVosk(onStatus); onStatus && onStatus('Escuchando lo que dijiste…');
  const words = await voskRecognize(m, pcm16k, onProgress);
  return { words, engine: 'vosk', punct: false, ms: performance.now() - t0 };
}

export const parakeetCached = () => localStorage.getItem('pk-ok') === '1';
export const whisperCached = () => { if (NATIVE) return nativeReadyCached(); const k = whSize() === 'base' ? 'whb-ok' : 'wh-ok'; return localStorage.getItem(k) === '1' || (localStorage.getItem(k + '-e') === '1' && localStorage.getItem(k + '-d') === '1'); };
// ¿El rápido entendió mal? Vosk da una confianza por palabra; si muchas salen bajas, conviene otro motor.
export function voskDoubt(words) {
  const c = words.filter((w) => typeof w.conf === 'number'); if (c.length < 6) return false;
  const low = c.filter((w) => w.conf < 0.6).length / c.length; const avg = c.reduce((a, w) => a + w.conf, 0) / c.length;
  return low > 0.2 || avg < 0.8;
}

// Mientras la persona graba, el motor ya se va cargando: al terminar, el análisis arranca de una.
export function warmup(engine) { if (NATIVE) { if (engine === 'whisper') nativeWarm(); return; } if (engine === 'whisper' && whisperCached() && workerOk()) preload(splitMode() ? 'whenc' : 'whisper').catch(() => {}); }

// Bajar un motor por adelantado (desde "Preparar la app"). En el celular se libera la memoria al terminar.
export async function prepareEngine(engine, onStatus) {
  if (engine === 'whisper' && NATIVE) { await nativeDownload((pct) => onStatus && onStatus(pct)); return; }
  if (engine === 'whisper') {
    if (workerOk() && splitMode()) { try { onDownload((pct) => onStatus && onStatus(Math.round(pct / 2))); await preload('whenc'); release(); onDownload((pct) => onStatus && onStatus(50 + Math.round(pct / 2))); await preload('whdec'); } finally { onDownload(null); release(); } return; }
    if (workerOk()) { onDownload((pct) => onStatus && onStatus(pct)); try { await preload('whisper'); } finally { onDownload(null); if (isPhone()) release(); } return; }
    await loadWhisper(() => {}); return;
  }
  if (engine === 'parakeet') { await loadParakeet((m) => { const x = /(\d+) %/.exec(m); if (x && onStatus) onStatus(+x[1]); }); return; }
  if (engine === 'vosk') await loadVosk(() => {});
}
