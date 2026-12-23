// Compara lo que dijiste con un texto, palabra por palabra (distancia de edición).
import { norm } from './fillers.js';
export const tokens = (text) => text.replace(/[/]+/g, ' ').split(/\s+/).map((w) => ({ raw: w, n: norm(w) })).filter((w) => w.n);
// Devuelve ops: {op:'ok'|'cambio'|'falta'|'sobra', ref, hyp, hi}
export function alignWords(refText, words) {
  const R = tokens(refText), H = words.map((w, i) => ({ raw: w.w, n: norm(w.w), i })).filter((w) => w.n);
  const n = R.length, m = H.length, D = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = 0; i <= n; i++) D[i][0] = i; for (let j = 0; j <= m; j++) D[0][j] = j;
  const sim = (a, b) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b.slice(0, -1)) || b.startsWith(a.slice(0, -1))));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (sim(R[i - 1].n, H[j - 1].n) ? 0 : 1));
  const ops = []; let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + (sim(R[i - 1].n, H[j - 1].n) ? 0 : 1)) { ops.push({ op: sim(R[i - 1].n, H[j - 1].n) ? 'ok' : 'cambio', ref: R[i - 1].raw, hyp: H[j - 1].raw, hi: H[j - 1].i, ri: i - 1 }); i--; j--; }
    else if (i > 0 && D[i][j] === D[i - 1][j] + 1) { ops.push({ op: 'falta', ref: R[i - 1].raw, ri: i - 1 }); i--; }
    else { ops.push({ op: 'sobra', hyp: H[j - 1].raw, hi: H[j - 1].i }); j--; }
  }
  ops.reverse();
  const ok = ops.filter((o) => o.op === 'ok').length;
  return { ops, accuracy: n ? ok / n : 0, refCount: n };
}
// Sílabas aproximadas de una palabra en español (para el ritmo guía).
export function syllables(word) {
  const w = (word || '').toLowerCase().replace(/[^a-záéíóúüñ]/g, '').replace(/([qg])u(?=[eiéí])/g, '$1');
  if (!w) return 0;
  const groups = w.match(/[aeiouáéíóúü]+/g) || [];
  let n = 0;
  for (const g of groups) { const strong = (g.match(/[aeoáéíóú]/g) || []).length; n += strong || 1; }
  return Math.max(1, n);
}
