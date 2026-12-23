// Análisis del lenguaje de una toma: vocabulario, repeticiones, conectores, registro, claridad, estructura y coherencia.
// Trabaja sobre las palabras con sus tiempos (a.words) y sus frases (a.sentences). Sin IA: reglas y conteos.
import { norm } from './fillers.js';
import { STOP, stem, CONNECTORS, INFORMAL, INFORMAL_PHRASES, VULGAR, FORMAL, VAGUE, VAGUE_PHRASES, INTENS, HEDGES, APOLOGIES, AUDIENCE, INVITE, WEAK_OPEN, HOOKS, CLOSE_MARK, CALL, WEAK_CLOSE, SYN, TYPES, GRAMMAR, CONN_PAIRS, BAD_OPENERS, freqRank, hasFreq } from './lexicon.js';
import { cos } from './sem.js';

const NUMW = new Set(['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'quince', 'veinte', 'treinta', 'cuarenta', 'cincuenta', 'cien', 'ciento', 'doscientos', 'quinientos', 'mil', 'millon', 'millones', 'porcentaje', 'mitad', 'tercio', 'cuarto', 'doble', 'triple']);
const REFER = new Set(['esto', 'eso', 'ello', 'este', 'esta', 'estos', 'estas', 'ese', 'esa', 'asi', 'tambien', 'ademas', 'ahi', 'alli', 'aquello']);

// Busca frases (en norm, separadas por espacio) dentro de la lista de palabras. Devuelve [{i, n, p}] sin solaparse.
export function findPhrases(N, phrases, skip = new Set()) {
  const ps = phrases.map((p) => ({ p, t: p.split(' ') })).sort((a, b) => b.t.length - a.t.length);
  const out = []; const used = new Set();
  for (let i = 0; i < N.length; i++) {
    if (used.has(i) || skip.has(i)) continue;
    for (const { p, t } of ps) {
      let ok = true; for (let k = 0; k < t.length; k++) if (N[i + k] !== t[k] || skip.has(i + k)) { ok = false; break; }
      if (ok) { out.push({ i, n: t.length, p }); for (let k = 0; k < t.length; k++) used.add(i + k); break; }
    }
  }
  return out;
}

export function analyzeLanguage(a, ctx = {}) {
  const type = TYPES[ctx.type] ? ctx.type : 'general'; const T = TYPES[type];
  const W = a.words || []; const nW = W.length;
  const empty = { ok: false, type, nWords: nW };
  if (nW < 8) return empty;
  const fillerIdx = new Set(); for (const f of a.fillers || []) if (f.i >= 0 && f.kind !== 'estirada') for (let k = 0; k < Math.max(1, f.n); k++) fillerIdx.add(f.i + k);
  const N = W.map((w) => norm(w.w));
  const raw = W.map((w) => w.w);
  const low = W.map((w) => w.w.toLowerCase().replace(/[^a-zñáéíóúü0-9]/gi, ''));
  const content = N.map((n, i) => !fillerIdx.has(i) && n.length > 2 && !STOP.has(n) && !/^\d+$/.test(n));
  const S = N.map((n) => stem(n));
  const at = (i) => (W[i] ? W[i].s : 0), end = (i) => (W[i] ? W[i].e : 0);
  const mom = (i, n = 1, label = '') => ({ t0: at(i), t1: end(Math.min(nW - 1, i + n - 1)), i, n, label: label || raw.slice(i, i + n).join(' ').replace(/[.,;:…]+$/, '') });
  const ci = N.map((_, i) => i).filter((i) => content[i]);
  const nContent = ci.length;

  // ---------- frases y cláusulas ----------
  // unidades de frase: punto final o una pausa de 0,6 s o más (al hablar, la pausa larga también cierra la idea)
  const longGap = new Set(); for (const p of a.pauses || []) if (p.len >= 0.6) { let j = -1; for (let i = 0; i < nW; i++) { if (W[i].s < p.at - 0.05) j = i; else break; } if (j >= 0) longGap.add(j); }
  const sents = []; let s0 = 0;
  for (let i = 0; i < nW; i++) {
    const gap = i + 1 < nW ? W[i + 1].s - W[i].e : 9;
    if (/[.?!…]$/.test(raw[i]) || longGap.has(i) || gap >= 0.6 || i === nW - 1) { const len = i - s0 + 1; sents.push({ from: s0, to: i, t0: W[s0].s, t1: W[i].e, text: raw.slice(s0, i + 1).join(' '), len, question: /\?$/.test(raw[i]) || /^¿/.test(raw[s0]) }); s0 = i + 1; }
  }
  const clauses = []; let c0 = 0;
  for (let i = 0; i < nW; i++) {
    const gap = i + 1 < nW ? W[i + 1].s - W[i].e : 9;
    const cut = a.punct ? /[,;:.?!…]$/.test(raw[i]) : gap >= 0.3;
    if (cut || i === nW - 1) { clauses.push([c0, i]); c0 = i + 1; }
  }

  // ---------- anáfora (repetir el comienzo a propósito: "me veo..., me veo..., me veo...") ----------
  const startKey = ([s0, s1]) => { let i = s0; while (i <= s1 && fillerIdx.has(i)) i++; if (i > s1) return null; const k2 = i + 1 <= s1 ? N[i] + ' ' + N[i + 1] : null; return { i, k1: N[i], k2 }; };
  const anaphora = []; const anaIdx = new Set();
  for (let c = 0; c < clauses.length;) {
    const k = startKey(clauses[c]); if (!k || !k.k2) { c++; continue; }
    let d = c + 1; while (d < clauses.length) { const k2 = startKey(clauses[d]); if (!k2 || k2.k2 !== k.k2) break; d++; }
    if (d - c >= 3) { const starts = []; for (let x = c; x < d; x++) { const s = startKey(clauses[x]); starts.push(s.i); anaIdx.add(s.i); anaIdx.add(s.i + 1); } anaphora.push({ phrase: raw[k.i].replace(/[^\p{L}]/gu, '') + ' ' + raw[k.i + 1].replace(/[^\p{L}]/gu, ''), count: d - c, moments: starts.map((i) => mom(i, 2)) }); }
    c = Math.max(d, c + 1);
  }

  {
    const toks = N.map((n, i) => ({ n, i })).filter((x) => !fillerIdx.has(x.i));
    const big = {}; for (let k = 0; k + 1 < toks.length; k++) { const key = toks[k].n + ' ' + toks[k + 1].n; if (STOP.has(toks[k].n) && STOP.has(toks[k + 1].n)) continue; (big[key] = big[key] || []).push(k); }
    for (const [key, ks] of Object.entries(big)) {
      if (ks.length < 3) continue;
      for (let x = 0; x + 2 < ks.length; x++) {
        const run = [ks[x]]; for (let y = x + 1; y < ks.length && ks[y] - run[0] <= 35; y++) if (ks[y] - run[run.length - 1] >= 3) run.push(ks[y]);
        if (run.length >= 3) { const idx = run.map((k) => toks[k].i); if (idx.some((i) => anaIdx.has(i))) break; idx.forEach((i) => { anaIdx.add(i); anaIdx.add(toks[toks.findIndex((t) => t.i === i) + 1].i); }); anaphora.push({ phrase: key.split(' ').map((_, q) => raw[idx[0] + q] || '').join(' ').replace(/[^\p{L} ]/gu, '').toLowerCase(), count: run.length, moments: idx.map((i) => mom(i, 2)) }); break; }
      }
    }
  }

  // ---------- vocabulario ----------
  const stems = ci.map((i) => S[i]);
  const uniq = new Set(stems);
  let mattr = uniq.size / Math.max(1, stems.length);
  const win = 25;
  if (stems.length > win) { let tot = 0, n = 0; for (let i = 0; i + win <= stems.length; i++) { tot += new Set(stems.slice(i, i + win)).size / win; n++; } mattr = tot / n; }
  const density = nContent / Math.max(1, nW - fillerIdx.size);
  const rich = []; const richSeen = new Set();
  const rankOf = (w) => { const g = [w, w.replace(/(me|te|se|nos|les|los|las|lo|la|le)$/, ''), w.replace(/es$/, ''), w.replace(/s$/, ''), w.replace(/a$/, 'o'), w.replace(/as$/, 'o'), w.replace(/os$/, 'o')]; const deacc = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/n\u0303/g, 'ñ'); return Math.min(...g.flatMap((x) => [freqRank(x), freqRank(deacc(x))])); };
  if (hasFreq()) for (const i of ci) { const r = rankOf(low[i]); if (r > 6000 && N[i].length >= 5 && !richSeen.has(S[i])) { richSeen.add(S[i]); rich.push({ w: raw[i].replace(/[^\p{L}]/gu, ''), rank: r, ...mom(i) }); } }
  const richShare = uniq.size ? rich.length / uniq.size : 0;
  const avgLen = nContent ? ci.reduce((x, i) => x + N[i].length, 0) / nContent : 0;

  // ---------- conectores ----------
  const connectors = [];
  const allConn = Object.entries(CONNECTORS).flatMap(([t, c]) => c.list.map((p) => ({ p, t })));
  for (const f of findPhrases(N, allConn.map((x) => x.p), fillerIdx)) connectors.push({ ...f, type: allConn.find((x) => x.p === f.p).t, ...mom(f.i, f.n) });
  const connTypes = {}; for (const c of connectors) connTypes[c.type] = (connTypes[c.type] || 0) + 1;
  const connWords = {}; for (const c of connectors) connWords[c.p] = (connWords[c.p] || 0) + 1;
  const topConn = Object.entries(connWords).sort((x, y) => y[1] - x[1])[0] || null;
  const connIdx = new Set(); for (const c of connectors) for (let k = 0; k < c.n; k++) connIdx.add(c.i + k);

  // ---------- frases encadenadas con "y" y frases muy largas ----------
  const yChains = []; const longSents = [];
  for (const s of sents) {
    const ys = []; for (let i = s.from; i <= s.to; i++) if (N[i] === 'y' || N[i] === 'e') ys.push(i);
    if (ys.length >= 4) yChains.push({ count: ys.length, ...mom(s.from, s.len, s.text) });
    if (s.len > 32) longSents.push({ len: s.len, ...mom(s.from, s.len, s.text) });
  }
  const sentLens = sents.map((s) => s.len);

  // ---------- repeticiones ----------
  const topicStems = new Set((ctx.topic || '').split(/\s+/).map(norm).filter((n) => n.length > 2 && !STOP.has(n)).map(stem));
  const stemCount = {}; const stemPos = {};
  for (const i of ci) { if (anaIdx.has(i)) continue; stemCount[S[i]] = (stemCount[S[i]] || 0) + 1; (stemPos[S[i]] = stemPos[S[i]] || []).push(i); }
  // palabras clave: frecuentes y repartidas a lo largo de la toma
  const nSeg = Math.max(2, Math.min(6, Math.round(nW / 30)));
  const segOf = (i) => Math.min(nSeg - 1, Math.floor((i / nW) * nSeg));
  const keyScore = Object.entries(stemPos).map(([st, pos]) => ({ st, n: pos.length, spread: new Set(pos.map(segOf)).size, form: raw[pos[0]].replace(/[^\p{L}]/gu, '').toLowerCase() }))
    .filter((k) => k.n >= 2).map((k) => ({ ...k, score: k.n * k.spread + (topicStems.has(k.st) ? 4 : 0) })).sort((x, y) => y.score - x.score);
  const keywords = keyScore.slice(0, 6);
  const keySet = new Set(keywords.map((k) => k.st));
  const repeated = Object.entries(stemPos).filter(([, pos]) => pos.length >= 3 && (pos.length >= 4 || pos.length / Math.max(1, nContent) >= 0.04))
    .map(([st, pos]) => ({ st, count: pos.length, form: raw[pos[0]].replace(/[^\p{L}]/gu, '').toLowerCase(), isKey: keySet.has(st) || topicStems.has(st), syn: SYN[st] || SYN[norm(raw[pos[0]])] || SYN[st + 'ar'] || SYN[st + 'er'] || SYN[st + 'o'] || null, moments: pos.map((i) => mom(i)) }))
    .sort((x, y) => y.count - x.count);
  const closeRep = [];
  for (const [st, pos] of Object.entries(stemPos)) for (let k = 1; k < pos.length; k++) { const ca = pos[k - 1], cb = pos[k]; const between = ci.filter((i) => i > ca && i < cb).length; if (between <= 4 && !topicStems.has(st)) closeRep.push({ st, form: raw[cb].replace(/[^\p{L}]/gu, '').toLowerCase(), t0: at(ca), t1: end(cb), moments: [mom(ca), mom(cb)] }); }
  // la misma frase dicha otra vez (4 palabras seguidas iguales)
  const clean = N.map((n, i) => ({ n, i })).filter((x) => !fillerIdx.has(x.i));
  const seen = new Map(); const ngramRep = []; const repUsed = new Set();
  for (let k = 0; k + 4 <= clean.length; k++) {
    const g = clean.slice(k, k + 4); if (g.every((x) => STOP.has(x.n))) continue;
    const key = g.map((x) => x.n).join(' ');
    if (seen.has(key)) { const first = seen.get(key); if (g[0].i - first > 6 && !repUsed.has(first) && !anaIdx.has(g[0].i)) { ngramRep.push({ phrase: g.map((x) => raw[x.i]).join(' ').replace(/[.,;:?!¿¡]/g, ''), first: mom(first, 4), again: mom(g[0].i, 4) }); repUsed.add(first); } }
    else seen.set(key, g[0].i);
  }

  // ---------- claridad y seguridad ----------
  const vague = [];
  for (const f of findPhrases(N, VAGUE_PHRASES, fillerIdx)) vague.push({ ...f, ...mom(f.i, f.n) });
  for (let i = 0; i < nW; i++) if (!fillerIdx.has(i) && VAGUE.has(N[i]) && !vague.some((v) => i >= v.i && i < v.i + v.n)) {
    // "esto/eso" al inicio de frase refiriéndose a lo anterior está bien; cuenta como vago solo en "una cosa", "algo así", "eso" suelto al final
    if ((N[i] === 'esto' || N[i] === 'eso' || N[i] === 'algo' || N[i] === 'tema' || N[i] === 'aspecto' || N[i] === 'varios' || N[i] === 'varias') && !(N[i + 1] === 'asi' || (i + 1 < nW && /[.?!]$/.test(raw[i])))) continue;
    vague.push({ i, n: 1, p: N[i], ...mom(i) });
  }
  const intens = []; for (let i = 0; i < nW; i++) if (INTENS.has(N[i]) && !fillerIdx.has(i)) intens.push({ i, n: 1, p: N[i], ...mom(i) });
  const intensCount = {}; for (const x of intens) intensCount[x.p] = (intensCount[x.p] || 0) + 1;
  const hedges = findPhrases(N, HEDGES).map((f) => ({ ...f, ...mom(f.i, f.n) }));
  const apologies = findPhrases(N, APOLOGIES).map((f) => ({ ...f, ...mom(f.i, f.n) }));

  // ---------- registro ----------
  const informal = []; const vulgar = [];
  for (let i = 0; i < nW; i++) { if (VULGAR.has(N[i])) vulgar.push({ i, n: 1, p: N[i], ...mom(i) }); else if (INFORMAL.has(N[i]) && !fillerIdx.has(i)) informal.push({ i, n: 1, p: N[i], ...mom(i) }); }
  for (const f of findPhrases(N, INFORMAL_PHRASES, fillerIdx)) informal.push({ ...f, ...mom(f.i, f.n) });
  const formal = findPhrases(N, FORMAL).map((f) => ({ ...f, ...mom(f.i, f.n) }));
  const per100 = (n) => (n * 100) / Math.max(1, nW);
  const fillerRate = per100(fillerIdx.size);
  let formality = 55 + per100(formal.length) * 7 - per100(informal.length) * 9 - vulgar.length * 15 - Math.max(0, fillerRate - 2) * 1.5 + (avgLen - 6) * 4 + (richShare - 0.08) * 60;
  formality = Math.max(0, Math.min(100, Math.round(formality)));
  const regLabel = formality < 25 ? 'muy informal' : formality < 45 ? 'coloquial' : formality < 65 ? 'neutro' : formality < 80 ? 'formal' : 'muy formal';
  const regFit = formality < T.register[0] ? 'bajo' : formality > T.register[1] ? 'alto' : 'ok';

  // ---------- conexión con el público ----------
  let you = 0, we = 0, me = 0;
  for (let i = 0; i < nW; i++) { const n = N[i]; if (['ustedes', 'les', 'usted', 'vosotros', 'tu', 'ti'].includes(n)) you++; else if (['nosotros', 'nosotras', 'nos', 'nuestro', 'nuestra', 'nuestros', 'nuestras'].includes(n)) we++; else if (['yo', 'me', 'mi', 'mis', 'conmigo'].includes(n)) me++; }
  void AUDIENCE;
  const invites = findPhrases(N, INVITE).map((f) => ({ ...f, ...mom(f.i, f.n) }));
  const questions = sents.filter((s) => s.question).map((s) => mom(s.from, s.len, s.text));

  // ---------- estructura ----------
  const sInfo = (s) => ({ raw: s.text, n: ' ' + W.slice(s.from, s.to + 1).map((w) => norm(w.w)).join(' ') + ' ' });
  const first = sents[0], last = sents[sents.length - 1];
  let firstWordIdx = 0; while (firstWordIdx < nW && fillerIdx.has(firstWordIdx)) firstWordIdx++;
  const openSlice = N.slice(firstWordIdx, firstWordIdx + 6).join(' ');
  const startedWithFiller = firstWordIdx > 0;
  const weakOpen = WEAK_OPEN.find((p) => openSlice.startsWith(p + ' ') || openSlice === p) || (startedWithFiller ? N[0] : null);
  const openSents = sents.slice(0, Math.min(2, sents.length)).map((s) => ({ ...sInfo(s), s }));
  const hookTypes = Object.entries(HOOKS).filter(([, h]) => openSents.some((o) => h.test(o))).map(([k]) => k);
  const closeFrom = last ? Math.max(0, (sents.length >= 2 ? sents[sents.length - 2].from : last.from)) : nW - 1;
  const closeN = N.slice(closeFrom);
  const has = (arr, list) => findPhrases(arr, list).length > 0;
  const closing = { marker: has(closeN, CLOSE_MARK), call: has(closeN, CALL), weak: WEAK_CLOSE.find((p) => closeN.slice(-4).join(' ').includes(p)) || null, thanks: closeN.includes('gracias'), from: closeFrom };
  const signposts = connectors.filter((c) => c.type === 'orden');
  const examples = connectors.filter((c) => c.type === 'ejemplo');
  const data = []; for (let i = 0; i < nW; i++) if (/\d/.test(raw[i]) || NUMW.has(N[i]) || (N[i] === 'ciento' && N[i - 1] === 'por')) data.push(mom(i));
  const story = findPhrases(N, ['una vez', 'cuando tenia', 'recuerdo que', 'recuerdo cuando', 'el dia que', 'la primera vez', 'hace unos', 'hace un', 'me paso', 'les cuento']).map((f) => mom(f.i, f.n));

  // ---------- coherencia ----------
  const segs = []; for (let k = 0; k < nSeg; k++) { const from = Math.floor((k * nW) / nSeg), to = Math.floor(((k + 1) * nW) / nSeg) - 1; const st = ci.filter((i) => i >= from && i <= to).map((i) => S[i]); const hitKey = st.filter((s) => keySet.has(s)).length; const hitTopic = st.filter((s) => topicStems.has(s)).length; segs.push({ from, to, t0: at(from), t1: end(to), nContent: st.length, hitKey, hitTopic }); }
  const csents = a.punct && (a.sentences || []).length >= 2 ? a.sentences.map((x) => ({ from: x.from, to: x.to, text: x.text, len: x.to - x.from + 1 })) : sents;
  const firstReal = (from, to) => { let j = from; while (j <= to && fillerIdx.has(j)) j++; return j; };
  const lexLinked = (k) => {
    const A = new Set(ci.filter((i) => i >= csents[k - 1].from && i <= csents[k - 1].to).map((i) => S[i]));
    const B = ci.filter((i) => i >= csents[k].from && i <= csents[k].to).map((i) => S[i]);
    const share = B.some((s) => A.has(s) || keySet.has(s) || topicStems.has(s));
    const j = firstReal(csents[k].from, csents[k].to);
    return share || connIdx.has(j) || REFER.has(N[j]) || REFER.has(N[j + 1]);
  };
  // --- por sentido (si el analizador de sentido corrió): entiende el tema aunque uses otras palabras ---
  const sem = ctx.sem && ctx.sem.units && ctx.sem.units.length ? ctx.sem : null;
  let semRes = null;
  if (sem) {
    const U = sem.units.filter((u) => u.v && u.v.length);
    const dim = U[0] ? U[0].v.length : 0;
    const cen = new Array(dim).fill(0); for (const u of U) for (let d = 0; d < dim; d++) cen[d] += u.v[d];
    const centralOf = (k) => { const c = cen.map((x, d) => x - U[k].v[d]); const nrm = Math.hypot(...c) || 1; return cos(U[k].v, c.map((x) => x / nrm)); };
    const nWordsU = (u) => u.to - u.from + 1;
    const units = U.map((u, k) => ({ from: u.from, to: u.to, t0: u.t0, t1: u.t1, text: u.text, n: nWordsU(u), topic: sem.topicV ? +cos(u.v, sem.topicV).toFixed(2) : null, central: U.length >= 3 ? +centralOf(k).toFixed(2) : 1, prev: k ? +cos(u.v, U[k - 1].v).toFixed(2) : null }));
    const topicSim = sem.topicV && sem.allV ? +cos(sem.allV, sem.topicV).toFixed(2) : null;
    // un tramo se aleja si no tiene que ver con el tema NI con el resto de lo que dijiste
    const off = units.filter((u) => u.n >= 6 && (u.topic != null ? u.topic < 0.12 && u.central < 0.25 : U.length >= 4 && u.central < 0.15));
    // salto: no se parece a lo anterior, no lo conecta nada y tampoco al tema central
    const jumpsS = []; const forced = [];
    for (let k = 1; k < units.length; k++) {
      const u = units[k]; if (u.n < 5 || units[k - 1].n < 5) continue;
      const j = firstReal(u.from, u.to); const conn = connectors.find((c) => c.i === j);
      if (conn && ['consecuencia', 'causa', 'contraste'].includes(conn.type) && u.prev < 0.06 && (u.topic == null || u.topic < 0.2)) forced.push({ ...mom(j, conn.n), conn: conn.p, type: conn.type, prevText: units[k - 1].text, text: u.text });
      else if (!conn && u.prev < 0.1 && u.central < 0.3 && !REFER.has(N[j])) jumpsS.push(mom(u.from, Math.min(6, u.n), u.text));
    }
    const flow = units.length > 1 ? +(units.slice(1).reduce((x, u) => x + Math.max(0, u.prev), 0) / (units.length - 1)).toFixed(2) : 1;
    const focus = units.length ? +(units.reduce((x, u) => x + Math.max(0, u.central), 0) / units.length).toFixed(2) : 1;
    semRes = { units, topicSim, topicLevel: topicSim == null ? null : topicSim >= 0.36 ? 'alto' : topicSim >= 0.22 ? 'medio' : 'bajo', off: off.map((u) => ({ t0: u.t0, t1: u.t1, i: u.from, n: u.n, label: u.text.split(' ').slice(0, 7).join(' ') + (u.n > 7 ? '…' : ''), topic: u.topic })), jumps: jumpsS, forced, flow, focus };
  }
  // --- por palabras (sin el analizador): solo cuentan las palabras del tema, no tus propias palabras clave ---
  const drift = semRes ? [] : keywords.length >= 2 ? segs.filter((g) => g.nContent >= 6 && g.hitKey === 0 && g.hitTopic === 0) : [];
  const jumps = []; let cohesive = 0, counted = 0;
  for (let k = 1; k < csents.length; k++) {
    if (csents[k].len < 5 || csents[k - 1].len < 5) continue; counted++;
    if (lexLinked(k)) cohesive++; else jumps.push(mom(csents[k].from, Math.min(6, csents[k].len), csents[k].text));
  }
  const cohesion = counted ? cohesive / counted : 1;
  const topicGiven = topicStems.size > 0;
  const topicHits = ci.filter((i) => topicStems.has(S[i]));
  const topicCoverage = topicGiven ? segs.filter((g) => g.hitTopic > 0).length / segs.length : null;

  // ---------- uso de los conectores ----------
  const connPairs = findPhrases(N, CONN_PAIRS.map((c) => c[0]), fillerIdx).map((f) => ({ ...f, why: CONN_PAIRS.find((c) => c[0] === f.p)[1], ...mom(f.i, f.n) }));
  const j0 = firstReal(0, nW - 1); const opener = findPhrases(N.slice(j0, j0 + 3), BAD_OPENERS)[0];
  const badOpener = opener && opener.i === 0 ? { p: opener.p, ...mom(j0, opener.n) } : null;
  // conector usado como muletilla: el mismo al comienzo de muchas frases
  const startConn = {}; for (const s0 of sents) { const j = firstReal(s0.from, s0.to); const c = connectors.find((x) => x.i === j); if (c) (startConn[c.p] = startConn[c.p] || []).push(mom(j, c.n)); }
  const connTic = Object.entries(startConn).filter(([p, m]) => m.length >= 3 && m.length / Math.max(1, sents.length) >= 0.3 && ['entonces', 'y', 'pues', 'pero', 'bueno', 'asi que', 'tambien'].includes(p)).map(([p, m]) => ({ p, moments: m }))[0] || null;

  // ---------- corrección del idioma ----------
  const grammar = findPhrases(N, GRAMMAR.map((g) => g[0]), fillerIdx).map((f) => { const g = GRAMMAR.find((x) => x[0] === f.p); return { ...f, fix: g[1], why: g[2], ...mom(f.i, f.n) }; });

  return {
    ok: true, type, typeName: T.name, nWords: nW, nContent, nUnique: uniq.size, fillerIdx: [...fillerIdx],
    vocab: { mattr: +mattr.toFixed(2), density: +density.toFixed(2), avgLen: +avgLen.toFixed(1), rich, richShare: +richShare.toFixed(2), freq: hasFreq() },
    keywords, repeated, closeRep, ngramRep, anaphora,
    connectors, connTypes, topConn, nConnTypes: Object.keys(connTypes).length,
    sentences: { n: sents.length, avg: sentLens.length ? +(sentLens.reduce((x, y) => x + y, 0) / sentLens.length).toFixed(1) : 0, lens: sents.map((s) => ({ len: s.len, t0: s.t0, t1: s.t1, from: s.from })), long: longSents, yChains, reliable: !!a.punct },
    clarity: { vague, intens, intensCount, hedges, apologies },
    register: { score: formality, label: regLabel, fit: regFit, want: T.register, informal, vulgar, formal },
    audience: { you, we, me, invites, questions },
    structure: { weakOpen, startedWithFiller, hookTypes, firstSentence: first ? mom(first.from, first.len, first.text) : null, closing, lastSentence: last ? mom(last.from, last.len, last.text) : null, signposts, examples, data, story },
    coherence: { segs, drift, jumps, cohesion: +cohesion.toFixed(2), topicGiven, topicHits: topicHits.length, topicCoverage, topic: ctx.topic || '', sem: semRes },
    connUse: { pairs: connPairs, badOpener, tic: connTic },
    grammar,
  };
}
