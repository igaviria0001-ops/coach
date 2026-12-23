// Coherencia por sentido: un modelo pequeño de frases (MiniLM multilingüe, unos 120 MB, se baja una vez)
// convierte cada idea en un vector; así se mide si hablas del tema aunque uses otras palabras.
import { embedTexts, preload, onDownload, release } from './ml.js';
const phone = () => /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
export const SEM_MODEL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
export const semCached = () => localStorage.getItem('sem-ok') === '1';
export const semWarmup = () => { if (semCached() && !phone()) preload('sem').catch(() => {}); };

export async function embed(texts, onStatus) {
  onDownload((pct) => onStatus && onStatus(`Descargando el analizador de sentido (solo esta vez): ${pct} %`));
  try { const V = await embedTexts(texts); return V.map((v) => v.map((x) => Math.round(x * 1e4) / 1e4)); } finally { onDownload(null); if (phone()) release(); }
}
export const cos = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

// Ideas: frases (punto o pausa larga) unidas hasta tener al menos 7 palabras y como mucho unas 30.
export function semUnits(a) {
  const W = a.words || []; if (W.length < 6) return [];
  const longGap = new Set(); for (const p of a.pauses || []) if (p.len >= 0.6) { let j = -1; for (let i = 0; i < W.length; i++) { if (W[i].s < p.at - 0.05) j = i; else break; } if (j >= 0) longGap.add(j); }
  const raw = []; let s0 = 0;
  for (let i = 0; i < W.length; i++) { const gap = i + 1 < W.length ? W[i + 1].s - W[i].e : 9; if (/[.?!…]$/.test(W[i].w) || longGap.has(i) || gap >= 0.6 || i === W.length - 1) { raw.push([s0, i]); s0 = i + 1; } }
  const out = []; let cur = null;
  for (const [f, t] of raw) {
    if (!cur) cur = [f, t]; else cur[1] = t;
    const n = cur[1] - cur[0] + 1;
    if (n >= 7 || (n >= 4 && /[.?!]$/.test(W[cur[1]].w))) { while (cur[1] - cur[0] + 1 > 34) { out.push([cur[0], cur[0] + 24]); cur[0] += 25; } out.push(cur); cur = null; }
  }
  if (cur) { if (out.length && cur[1] - cur[0] + 1 < 4) out[out.length - 1][1] = cur[1]; else out.push(cur); }
  return out.map(([from, to]) => ({ from, to, t0: W[from].s, t1: W[to].e, text: W.slice(from, to + 1).map((w) => w.w).join(' ') }));
}

// Vectores de las ideas de una toma (se guardan con la toma) y del tema.
export async function semAnalyze(a, topic, onStatus) {
  const units = semUnits(a); if (units.length < 1) return null;
  const all = a.words.map((w) => w.w).join(' ');
  const texts = [...units.map((u) => u.text), all]; if (topic) texts.push(topic);
  const V = await embed(texts, onStatus);
  units.forEach((u, k) => { u.v = V[k]; });
  return { model: SEM_MODEL, units, allV: V[units.length], topic: topic || '', topicV: topic ? V[units.length + 1] : null };
}

// Bajar el analizador de sentido por adelantado
export async function prepareSem(onPct) {
  onDownload((pct) => onPct && onPct(pct));
  try { await preload('sem'); } finally { onDownload(null); if (phone()) release(); }
}
