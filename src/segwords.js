import { syllables } from './align.js';
// Ubica cada palabra de una frase de Whisper en el tiempo: reparte la voz (no los silencios) según las sílabas.
export function segWords(segs, pcm, off) {
  const SR = 16000, hop = 160, nF = Math.floor(pcm.length / hop); if (!nF) return [];
  const e = new Float32Array(nF);
  for (let f = 0; f < nF; f++) { let a = 0; for (let k = f * hop, K = k + hop; k < K; k++) a += pcm[k] * pcm[k]; e[f] = Math.sqrt(a / hop); }
  const so = Float32Array.from(e).sort(); const floor = so[Math.floor(nF * 0.2)] || 0, hi = so[Math.floor(nF * 0.95)] || 1e-6;
  const thr = Math.max(floor * 2.5, floor + (hi - floor) * 0.12);
  const v = new Uint8Array(nF); for (let f = 0; f < nF; f++) v[f] = e[f] > thr ? 1 : 0;
  // huecos de menos de 80 ms dentro de una palabra (consonantes) no son pausas
  for (let f = 0, last = -1; f < nF; f++) if (v[f]) { if (last >= 0 && f - last > 1 && f - last <= 8) for (let g = last + 1; g < f; g++) v[g] = 1; last = f; }
  const out = []; const dur = pcm.length / SR;
  segs.forEach((sg, k) => {
    const words = String(sg.text || '').trim().split(/\s+/).filter(Boolean); if (!words.length) return;
    const ts = sg.timestamp || []; const nxt = segs[k + 1] && segs[k + 1].timestamp ? segs[k + 1].timestamp[0] : null;
    let a = Math.max(0, Math.min(dur, ts[0] ?? (out.length ? out[out.length - 1].end - off : 0)));
    let b = Math.max(a, Math.min(dur, ts[1] ?? nxt ?? dur)); if (b - a < 0.15 * words.length) b = Math.min(dur, a + 0.3 * words.length);
    const vf = []; for (let f = Math.floor(a * SR / hop); f < Math.min(nF, Math.ceil(b * SR / hop)); f++) if (v[f]) vf.push(f);
    const wts = words.map((w) => syllables(w) || 1); const W = wts.reduce((x, y) => x + y, 0);
    if (vf.length < W * 3) { let c = 0; words.forEach((w, i) => { const st = a + (b - a) * (c / W), en = a + (b - a) * ((c + wts[i]) / W); c += wts[i]; out.push({ approx: 1, w, start: st + off, end: Math.max(st + 0.05, en) + off }); }); return; }
    // islas de voz separadas por silencios de 150 ms o más: una pausa nunca queda dentro de una palabra
    const isl = [[vf[0]]]; for (let i = 1; i < vf.length; i++) { if (vf[i] - vf[i - 1] > 15) isl.push([]); isl[isl.length - 1].push(vf[i]); }
    const V = vf.length; const cum = []; let acc = 0; for (const g of isl) { cum.push(acc); acc += g.length; }
    const groups = isl.map(() => []); let c = 0;
    words.forEach((w, i) => { const mid = ((c + wts[i] / 2) / W) * V; c += wts[i]; let k = 0; while (k + 1 < isl.length && cum[k + 1] <= mid) k++; groups[k].push(i); });
    groups.forEach((ix, k) => {
      if (!ix.length) return; const fr = isl[k]; const S = ix.reduce((x, i) => x + wts[i], 0); let cc = 0;
      for (const i of ix) { const i0 = Math.min(fr.length - 1, Math.round((cc / S) * fr.length)); const i1 = Math.max(i0, Math.round(((cc + wts[i]) / S) * fr.length) - 1); cc += wts[i]; const st = fr[i0] * hop / SR, en = (fr[Math.min(fr.length - 1, i1)] + 1) * hop / SR; out.push({ approx: 1, w: words[i], start: st + off, end: Math.max(st + 0.05, en) + off }); }
    });
  });
  return out;
}
