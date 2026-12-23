// Pasar la voz a texto en el propio equipo, gratis. Dos motores:
//  - Rápido (Vosk, 39 MB): va bien en celulares. Sin puntuación.
//  - Preciso (Parakeet v3, ~700 MB, se baja una vez): casi perfecto en español, con puntuación. Mejor en computador.
// Los dos devuelven palabras con su hora: [{w, start, end}].

export const ENGINES = {
  vosk: { name: 'Rápido', detail: 'Vosk · 39 MB · ideal en celular', mb: 39, punct: false },
  parakeet: { name: 'Preciso', detail: 'Parakeet v3 · unos 700 MB la primera vez · ideal en computador', mb: 700, punct: true },
  none: { name: 'Sin transcripción', detail: 'Solo ritmo, pausas, tono, volumen y "eh" por sonido', mb: 0, punct: false },
};

export const isPhone = () => /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
export function autoEngine() {
  const mem = navigator.deviceMemory || 4;
  return !isPhone() && mem >= 8 ? 'parakeet' : 'vosk';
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

// Pasa a texto con el motor elegido. Devuelve {words, engine, punct, ms}.
export async function transcribe(engine, pcm16k, { onStatus, onProgress } = {}) {
  const t0 = performance.now();
  if (engine === 'none') return { words: [], engine, punct: false, ms: 0 };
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
