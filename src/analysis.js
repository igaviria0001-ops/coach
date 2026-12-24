// Análisis completo de una toma (mono 16 kHz): pausas, ritmo, tono, volumen, "eh" por sonido, muletillas y frases.
// Funciona igual en el navegador y en Node (para las pruebas).
import { PitchDetector } from 'pitchy';
import { speechSegments, syllableNuclei } from './audio.js';
import { makeMfcc, dist } from './mfcc.js';
import { findFillers, cleanText, norm, FUNCTION_WORDS } from './fillers.js';

const SR = 16000;
const st = (hz) => 12 * Math.log2(hz / 100);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const sd = (a) => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
export const pct = (a, p) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };

// Cuadros de 10 ms: tono (Hz, 0 si no hay voz) y nivel (dB).
export function frames(pcm) {
  const W = 640, hop = 160, det = PitchDetector.forFloat32Array(W); det.minVolumeDecibels = -45;
  const F = [];
  for (let o = 0; o + W < pcm.length; o += hop) {
    const win = pcm.subarray(o, o + W); const [hz, cl] = det.findPitch(win, SR);
    let e = 0; for (let i = 0; i < W; i++) e += win[i] * win[i];
    F.push({ t: (o + W / 2) / SR, hz: cl > 0.88 && hz > 65 && hz < 450 ? hz : 0, db: 10 * Math.log10(e / W + 1e-12) });
  }
  // quitar saltos de octava: cuadros a más de 7 semitonos de la mediana de sus vecinos con voz
  const idx = F.map((f, i) => (f.hz ? i : -1)).filter((i) => i >= 0);
  const fix = idx.map((i, k) => { const w = idx.slice(Math.max(0, k - 12), k + 13).map((j) => F[j].hz).sort((a, b) => a - b); return Math.abs(12 * Math.log2(F[i].hz / w[w.length >> 1])) > 7; });
  idx.forEach((i, k) => { if (fix[k]) F[i].hz = 0; });
  return F;
}

// "eh", "mmm" o sílaba estirada: un solo sonido que no cambia de timbre durante 250 ms o más, con voz.
export function sustainedSounds(pcm, F, { minDur = 0.25, maxDist = 27, strict = 21 } = {}) {
  const mf = makeMfcc(SR); const loud = pct(F.map((f) => f.db), 0.95);
  const M = F.map((f) => (f.db > loud - 25 ? mf(pcm, Math.round(f.t * SR)) : null));
  const d = F.map((f, i) => (M[i] && M[i - 8] ? dist(M[i - 8], M[i]) : 99));
  const sm = d.map((_, i) => { const w = d.slice(Math.max(0, i - 7), i + 8).sort((a, b) => a - b); return w[w.length >> 1]; });
  const out = []; let a = -1;
  for (let i = 0; i <= F.length; i++) {
    const ok = i < F.length && sm[i] < maxDist && M[i];
    if (ok) { if (a < 0) a = i; continue; }
    if (a >= 0) {
      const t0 = F[a].t - 0.08, t1 = F[i - 1].t, vf = F.slice(a, i).filter((f) => f.hz).length / (i - a);
      if (t1 - t0 >= minDur && vf >= 0.5) {
        const sts = F.slice(a, i).filter((f) => f.hz).map((f) => st(f.hz));
        let core = 0, run = 0; for (let k = a; k < i; k++) { run = sm[k] < strict ? run + 1 : 0; if (run > core) core = run; } // el tramo más estable de verdad (mismo timbre, sin cambiar de sonido)
        out.push({ start: t0, end: t1, st: mean(sts), core: core * (F[1] ? F[1].t - F[0].t : 0.01) });
      }
      a = -1;
    }
  }
  return out;
}

export function analyze(pcm, words = null, opts = {}) {
  const { punct = false, fillerConfig = {} } = opts;
  words = (words || []).filter((w) => w && w.w && isFinite(w.start));
  const dur = pcm.length / SR;
  const F = frames(pcm);
  const voiced = F.filter((f) => f.hz);
  const med = voiced.length ? pct(voiced.map((f) => f.hz), 0.5) : 0;
  // ruido: nivel de los cuadros más bajos frente a los de voz
  const dbs = F.map((f) => f.db); const noiseDb = pct(dbs, 0.1), voiceDb = pct(dbs, 0.9);
  const snr = voiceDb - noiseDb;
  const segs = speechSegments(pcm, SR, { minSpeech: 0.1, minGap: 0.2 });
  const speechTime = segs.reduce((a, x) => a + x.end - x.start, 0) || 0.001;
  const talkStart = segs.length ? segs[0].start : 0, talkEnd = segs.length ? segs[segs.length - 1].end : dur;
  const talkDur = Math.max(1, talkEnd - talkStart);
  // sílabas y ritmo
  const nuc = syllableNuclei(pcm, SR);
  const sps = nuc.length / talkDur, art = nuc.length / speechTime;
  const wpm = words.length ? (words.length / talkDur) * 60 : 0;
  // muletillas por palabra
  const fil = words.length ? findFillers(words, { enabled: fillerConfig.enabled, custom: fillerConfig.custom || [], punct }) : [];
  // sonidos sostenidos: relleno si no hay palabra encima (o la palabra es un "eh"), si no, sílaba estirada
  const sus = sustainedSounds(pcm, F);
  const approxT = words.some((x) => x.approx); // en el celular los tiempos de cada palabra son aproximados
  const acoustic = [];
  for (const s of sus) {
    const w = words.find((x) => x.start < s.end - 0.05 && x.end > s.start + 0.1);
    const already = fil.find((f) => f.id === 'eh' && f.t < s.end && f.end > s.start);
    if (already) continue;
    // Vosk escribe un "eh" largo como "es", "el", "en" o "e": si el sonido sostenido cubre casi toda esa palabra corta, es un relleno
    const wi = w ? words.indexOf(w) : -1;
    const masked = w && ['e', 'es', 'el', 'en', 'ah', 'a'].includes(norm(w.w)) && s.end - s.start >= 0.3 &&
      Math.min(s.end, w.end) - Math.max(s.start, w.start) >= 0.6 * (w.end - w.start) && !fil.some((f) => wi >= f.i && wi < f.i + f.n);
    if (!w || masked || ['eh', 'em', 'mm', 'mmm', 'ehm'].includes(norm(w.w))) {
      if (fillerConfig.enabled && fillerConfig.enabled.eh === false) continue;
      acoustic.push({ i: masked ? wi : -1, n: masked ? 1 : 0, id: 'eh', label: 'eh/mmm', kind: 'relleno', t: s.start, end: s.end, byEar: true });
    } else {
      // Sílaba estirada: solo si el sonido dura bastante más de lo que dura una vocal normal en esa posición.
      // Al final de una frase es normal alargar la última sílaba; en "y", "que", "de"... a mitad de frase, un sonido largo es duda.
      const ov = (x) => Math.max(0, Math.min(s.end, x.end) - Math.max(s.start, x.start)), len = s.end - s.start;
      const near = words.filter((x) => ov(x) > 0).sort((p, q) => ov(q) - ov(p)); const ww = near[0] || w, k = words.indexOf(ww), nx = words[k + 1];
      const between = near.length >= 2 && ov(near[1]) >= 0.35 * len; // el sonido cae entre dos palabras: suele ser la unión de dos vocales
      const final = /[.?!…,;:]$/.test(ww.w) || !nx || nx.start - ww.end >= 0.35;
      const fn = FUNCTION_WORDS.has(norm(ww.w)) || ['y', 'que', 'pero', 'porque', 'pues', 'como'].includes(norm(ww.w));
      const need = final ? 0.65 : between ? 0.6 : fn ? 0.38 : 0.48;
      if (len >= need && s.core >= Math.min(0.3, need * 0.55)) acoustic.push({ i: k, n: 0, id: 'stretch', label: `${approxT ? 'sonido alargado cerca de' : 'estirada en'} "${ww.w.replace(/[^\p{L}]/gu, '')}"`, kind: 'estirada', t: s.start, end: s.end });
    }
  }
  // Sin puntuación (Vosk), un "eh" o "mmm" sale escrito como "es", "el", "en"... sueltos entre silencios.
  // Una palabra corta aislada que dura demasiado, o varias seguidas sin palabra de contenido, cuentan como relleno.
  // silencio medido en el audio después de cada palabra (más fiable que los tiempos del reconocedor)
  const gapAfter = new Float32Array(words.length);
  for (let k = 1; k < segs.length; k++) {
    const at = segs[k - 1].end, len = segs[k].start - at; if (len < 0.15) continue;
    let idx = -1; for (let m = 0; m < words.length; m++) { if (words[m].start < at - 0.05) idx = m; else break; }
    if (idx >= 0) gapAfter[idx] = Math.max(gapAfter[idx], len);
  }
  if (!punct && !(fillerConfig.enabled && fillerConfig.enabled.eh === false)) {
    const SHORT = new Set(['e', 'es', 'el', 'en', 'a', 'ah', 'eh', 'em', 'y', 'un', 'mm']), LONE = new Set(['e', 'es', 'el', 'en', 'eh', 'em', 'ah', 'mm']);
    const used = new Set(); for (const f of fil) if (f.kind !== 'repeticion') for (let k = 0; k < f.n; k++) used.add(f.i + k);
    for (let i = 0; i < words.length; i++) {
      if (!SHORT.has(norm(words[i].w)) || used.has(i)) continue;
      let maxJ = i; while (maxJ + 1 < words.length && SHORT.has(norm(words[maxJ + 1].w)) && !used.has(maxJ + 1) && words[maxJ + 1].start - words[maxJ].end < 0.25) maxJ++;
      const before = i ? Math.max(words[i].start - words[i - 1].end, gapAfter[i - 1]) : 1;
      let hit = -1;
      if (before >= 0.15) for (let j = i; j <= maxJ && hit < 0; j++) {
        const after = j + 1 < words.length ? Math.max(words[j + 1].start - words[j].end, gapAfter[j]) : 1;
        const runDur = words[j].end - words[i].start, n = j - i + 1;
        const overlap = sus.some((x) => x.start < words[j].end && x.end > words[i].start);
        if (after >= 0.15 && ((n >= 2 && runDur >= 0.3) || runDur >= 0.28 || overlap || (n === 1 && before >= 0.25 && after >= 0.25 && LONE.has(norm(words[j].w))))) hit = j;
      }
      if (hit < 0) { i = maxJ; continue; }
      const t0 = words[i].start, t1 = words[hit].end;
      for (let k = acoustic.length - 1; k >= 0; k--) if (acoustic[k].t < t1 && acoustic[k].end > t0) acoustic.splice(k, 1);
      for (let k = fil.length - 1; k >= 0; k--) if (fil[k].kind === 'repeticion' && fil[k].i >= i && fil[k].i <= hit) fil.splice(k, 1);
      acoustic.push({ i, n: hit - i + 1, id: 'eh', label: 'eh/mmm', kind: 'relleno', t: t0, end: t1, byEar: true });
      i = hit;
    }
  }
  const allFillers = [...fil, ...acoustic].sort((a, b) => a.t - b.t);
  // pausas: silencios de 0,25 s o más entre tramos con voz
  const pauses = [];
  // Una pausa de verdad es silencio: el volumen baja casi hasta el ruido de fondo durante 0,25 s o más.
  // Un hueco entre tramos de voz puede ser solo una consonante suave ("s", "f", "p") o una sílaba floja: eso no es pausa.
  const dbz = F.map((f) => f.db).sort((x, y) => x - y); const nfl = dbz[Math.floor(dbz.length * 0.1)] ?? -80, lfl = dbz[Math.floor(dbz.length * 0.95)] ?? -20;
  const silThr = nfl + Math.max(6, Math.min(10, (lfl - nfl) * 0.2)); const fstep = F[1] ? F[1].t - F[0].t : 0.01;
  const silentRun = (g0, g1) => { let best = null, st = -1; for (let k = Math.max(0, Math.floor(g0 / fstep) - 2); k < F.length && F[k].t <= g1 + 0.02; k++) { if (F[k].t < g0 - 0.02) continue; if (F[k].db < silThr) { if (st < 0) st = k; const len = F[k].t - F[st].t + fstep; if (!best || len > best.len) best = { at: F[st].t - fstep / 2, len }; } else st = -1; } return best; };
  for (let i = 1; i < segs.length; i++) {
    const g0 = segs[i - 1].end, g1 = segs[i].start; if (g1 - g0 < 0.25) continue;
    const run = silentRun(g0, g1); if (!run || run.len < 0.25) continue;
    const g = run.len, at = run.at; let prev = null, next = null;
    for (const w of words) { if (w.start < at - 0.05) prev = w; else if (!next && w.start >= at - 0.05) next = w; }
    let kind = 'entre ideas';
    if (prev) {
      const pn = norm(prev.w), punctOk = /[.,;:?!…]$/.test(prev.w);
      const isFiller = allFillers.some((f) => f.t <= prev.start + 0.01 && f.end >= prev.end - 0.01);
      if (FUNCTION_WORDS.has(pn) && !punctOk) kind = 'a mitad de frase';
      else if (punct && !punctOk && g >= 0.45 && !isFiller) kind = 'a mitad de frase';
      else if (isFiller) kind = 'de duda';
    }
    pauses.push({ at, len: g, kind, after: prev ? prev.w : '' });
  }
  // frases: por puntuación si la hay; si no, por pausas de 0,5 s o más
  const sentences = []; let cur = [];
  words.forEach((w, i) => {
    cur.push(i);
    const next = words[i + 1];
    const endP = punct ? /[.?!…]$/.test(w.w) : (!next || next.start - w.end >= 0.5);
    if (endP || !next) { sentences.push(cur); cur = []; }
  });
  const sentInfo = sentences.map((ix) => {
    const ws = ix.map((i) => words[i]); const t0 = ws[0].start, t1 = ws[ws.length - 1].end;
    const v = F.filter((f) => f.hz && f.t >= t0 && f.t <= t1).map((f) => st(f.hz));
    const nf = allFillers.filter((f) => f.t >= t0 - 0.05 && f.t <= t1 + 0.05).length;
    const np = pauses.filter((p) => p.at > t0 && p.at < t1 && p.kind !== 'entre ideas').length;
    // final: tono de la última palabra (últimos 400 ms con voz)
    const last = ws[ws.length - 1]; const lv = F.filter((f) => f.hz && f.t >= last.start && f.t <= last.end + 0.05);
    let fin = null; if (lv.length >= 8) { const k = Math.min(5, lv.length >> 1); fin = mean(lv.slice(-k).map((f) => st(f.hz))) - mean(lv.slice(0, k).map((f) => st(f.hz))); }
    // volumen: ¿se apaga al final?
    const wdb = (w) => { const q = F.filter((f) => f.hz && f.t >= w.start && f.t <= w.end); return q.length ? mean(q.map((f) => f.db)) : null; };
    const d = ws.map(wdb).filter((x) => x != null); const drop = d.length > 3 ? d[d.length - 1] - mean(d.slice(0, -1)) : null;
    const question = /\?$/.test(last.w) || /^¿/.test(ws[0].w);
    return { from: ix[0], to: ix[ix.length - 1], t0, t1, text: ws.map((w) => w.w).join(' '), sdSt: sd(v), fillers: nf, hesit: np, fin, drop, question };
  });
  const sts = voiced.map((f) => st(f.hz));
  // velocidad a lo largo de la toma (sílabas por segundo en ventanas de 4 s cada 2 s, solo contando el tiempo con voz)
  const paceLine = [];
  for (let t = talkStart; t + 3 <= talkEnd; t += 2) {
    const t1 = Math.min(talkEnd, t + 4); const n = nuc.filter((x) => x.t >= t && x.t < t1).length;
    const sp = segs.reduce((acc, g) => acc + Math.max(0, Math.min(g.end, t1) - Math.max(g.start, t)), 0);
    if (sp > 1.2) paceLine.push([+(t + (t1 - t) / 2).toFixed(1), +(n / (t1 - t)).toFixed(2), +(n / sp).toFixed(2)]);
  }
  // tramos de voz plana: 6 s seguidos con poca variación de tono
  const flat = [];
  for (let t = talkStart; t + 6 <= talkEnd; t += 3) {
    const v = F.filter((f) => f.hz && f.t >= t && f.t < t + 6).map((f) => st(f.hz));
    if (v.length > 120 && sd(v) < 1.3) { const last = flat[flat.length - 1]; if (last && t <= last.t1) last.t1 = t + 6; else flat.push({ t0: +t.toFixed(1), t1: +(t + 6).toFixed(1), sd: +sd(v).toFixed(2) }); }
  }
  // volumen por tercios (¿se va apagando?) y velocidad por tercios (¿se acelera al final?)
  const third = (talkEnd - talkStart) / 3;
  const thirds = [0, 1, 2].map((k) => { const a0 = talkStart + k * third, a1 = a0 + third; const v = F.filter((f) => f.hz && f.t >= a0 && f.t < a1); const n = nuc.filter((x) => x.t >= a0 && x.t < a1).length; return { db: v.length ? +mean(v.map((f) => f.db)).toFixed(1) : null, sps: +(n / Math.max(0.5, third)).toFixed(2) }; });
  const minutes = talkDur / 60;
  const count = (k) => allFillers.filter((f) => f.kind === k).length;
  const statements = sentInfo.filter((s) => !s.question && s.fin != null);
  const result = {
    v: 1, dur, talkDur, speechTime, snr,
    words: words.map((w) => ({ w: w.w, s: +w.start.toFixed(2), e: +w.end.toFixed(2) })),
    hasWords: words.length > 0, punct,
    rate: { wpm: Math.round(wpm), sps: +sps.toFixed(2), art: +art.toFixed(2), syllables: nuc.length },
    pitch: { median: Math.round(med), rangeSt: +(pct(sts, 0.95) - pct(sts, 0.05)).toFixed(1), sdSt: +sd(sts).toFixed(2), voicedShare: +(voiced.length / Math.max(1, F.length)).toFixed(2) },
    loud: { voiceDb: +voiceDb.toFixed(1), varDb: +sd(F.filter((f) => f.hz).map((f) => f.db)).toFixed(1), dropAvg: +(mean(sentInfo.map((s) => s.drop).filter((x) => x != null)) || 0).toFixed(1) },
    fillers: allFillers.map((f) => ({ i: f.i, n: f.n, id: f.id, label: f.label, kind: f.kind, t: +f.t.toFixed(2), end: +f.end.toFixed(2), byEar: !!f.byEar })),
    counts: { muletillas: count('muletilla') + count('cierre') + count('conector'), rellenos: count('relleno'), estiradas: count('estirada'), repeticiones: count('repeticion') },
    perMin: {
      muletillas: +((count('muletilla') + count('cierre') + count('conector')) / minutes).toFixed(1),
      rellenos: +(count('relleno') / minutes).toFixed(1),
      pausasDuda: +(pauses.filter((p) => p.kind !== 'entre ideas').length / minutes).toFixed(1),
      repeticiones: +(count('repeticion') / minutes).toFixed(1),
    },
    pauses: pauses.map((p) => ({ at: +p.at.toFixed(2), len: +p.len.toFixed(2), kind: p.kind, after: p.after })),
    longestPause: +(Math.max(0, ...pauses.map((p) => p.len))).toFixed(2),
    sentences: sentInfo.map((s) => ({ ...s, sdSt: +s.sdSt.toFixed(2), fin: s.fin == null ? null : +s.fin.toFixed(1), drop: s.drop == null ? null : +s.drop.toFixed(1) })),
    paceLine, flat, thirds, segs: segs.map((g) => [+g.start.toFixed(2), +g.end.toFixed(2)]),
    finals: { statements: statements.length, rising: statements.filter((s) => s.fin > 1.5).length, falling: statements.filter((s) => s.fin < -1).length },
    contour: F.filter((_, i) => i % 5 === 0).map((f) => [+(f.t).toFixed(2), f.hz ? +st(f.hz).toFixed(1) : null, +f.db.toFixed(0)]),
    clean: words.length ? cleanText(punct ? words : words.map((x, k) => ({ ...x, gap: gapAfter[k] })), [...fil, ...acoustic.filter((f) => f.n > 0)], punct) : '',
  };
  return result;
}
