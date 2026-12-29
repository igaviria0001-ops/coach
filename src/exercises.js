// Los ejercicios: qué se muestra en cada toma y cómo se mide si mejoraste.
import { TEMAS, TRABALENGUAS, FRASES_INTENCION, INTENCIONES, TEXTOS_PAUSAS, TEXTOS_CLAVE, LECTURAS, PALABRAS, PREGUNTAS, PREP, SITUACIONES, PROMPTS_CONCRETOS, POSTURAS, CONECTORES_GUIA, PALABRAS_COMUNES, pick, shuffle } from './content.js';
import { analyzeLanguage } from './lang.js';
import { freshTopic } from './topics.js';
import { stem, SYN, CONNECTORS } from './lexicon.js';
import { alignWords, tokens, syllables } from './align.js';
import { norm } from './fillers.js';
import { WORK } from './work.js';

const clamp = (x) => Math.max(0, Math.min(100, Math.round(x)));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nFill = (a) => a.counts.muletillas + a.counts.rellenos;
const noWords = 'Para esta parte necesitas un motor de transcripción (Ajustes).';

export const CATEGORIES = [
  { id: 'muletillas', name: 'Muletillas', ids: ['minuto', 'cambia', 'repite', 'sinconector'] },
  { id: 'ritmo', name: 'Ritmo y pausas', ids: ['ritmo', 'pausas', 'trabalenguas', 'guion'] },
  { id: 'voz', name: 'Tono y voz', ids: ['intenciones', 'clave', 'proyeccion', 'vocal', 'escucha'] },
  { id: 'lenguaje', name: 'Vocabulario y lenguaje', ids: ['sinonimos', 'precision', 'conectores', 'registro'] },
  { id: 'estructura', name: 'Estructura y mensaje', ids: ['apertura', 'cierre', 'coherencia', 'concision'] },
  { id: 'impro', name: 'Improvisación', ids: ['contrario', 'nino', 'experto', 'historia3', 'vende', 'rapidas', 'ascensor', 'palabras', 'prep'] },
  { id: 'presencia', name: 'Seguridad y público', ids: ['seguridad', 'publico', 'simulacion', 'libre'] },
];
const LA = (r, ctx = {}) => analyzeLanguage(r.a, ctx);
const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const chipList = (arr) => `<div class="chips guide">${arr.map((x) => `<span class="chip">${esc(x)}</span>`).join('')}</div>`;
const findCompare = (a) => { const t = ' ' + a.words.map((w) => norm(w.w)).join(' ') + ' '; return [' es como ', ' como cuando ', ' parecido a ', ' imagina que ', ' imaginate ', ' es igual que '].filter((x) => t.includes(x)).length; };
// ¿Esta palabra dicha es la palabra pedida? Misma raíz, plural, diminutivo, femenino, o una letra de diferencia (el reconocedor a veces escribe mal una palabra rara)
const lev1 = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, d = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } return d + (a.length - i) + (b.length - j) <= 1; };
const core = (w) => norm(w).replace(/(cit|it|ecit)(o|a|os|as)$/, '').replace(/ces$/, 'z').replace(/(es|s)$/, '').replace(/[oa]$/, '');
export const sameWord = (said, want) => {
  const a = norm(said), b = norm(want); if (!a || !b) return false;
  if (a === b || stem(said) === stem(want)) return true;
  const k = b.length > 5 ? b.slice(0, b.length - 2) : b; if (a.startsWith(k) && a.length <= b.length + 5) return true;
  const ca = core(said), cb = core(want); if (cb.length >= 3 && (ca === cb || (ca.startsWith(cb) && ca.length <= cb.length + 3))) return true;
  return b.length >= 5 && lev1(a, b);
};
// Dónde dijiste cada palabra pedida: la primera vez desde que apareció (con 2 s de margen, porque en el celular los tiempos de cada palabra son aproximados); si no, cualquier vez
export function findPrompt(a, ws) {
  if (!a.hasWords) return ws.map((x) => ({ w: x.w, at: x.at ?? null, i: -1, t: null }));
  return ws.map((x) => {
    const from = x.at != null ? x.at - 2 : -1; let i = a.words.findIndex((w) => w.s >= from && sameWord(w.w, x.w));
    if (i < 0) i = a.words.findIndex((w) => sameWord(w.w, x.w));
    return { w: x.w, at: x.at ?? null, i, t: i >= 0 ? a.words[i].s : null };
  });
}
export function palabrasEval(a, ws) {
  const end = a.dur || (ws[ws.length - 1].at + 10);
  const shown = ws.filter((x) => x.at < end - 1.5); const n = Math.max(1, shown.length);
  let smooth = 0, said = 0; const lat = [], missed = [], stuck = [];
  const found = findPrompt(a, shown);
  shown.forEach((x, k) => {
    const f = found[k], hit = f.i >= 0 ? a.words[f.i] : null;
    if (hit) { said++; lat.push(Math.min(10, Math.max(0, hit.s - x.at))); } else if (a.hasWords) missed.push(x.w);
    const w1 = hit && hit.s > x.at ? Math.min(Math.max(hit.s, x.at + 1.5), x.at + 6) : x.at + 4;
    const freeze = a.pauses.some((p) => p.len >= 1.5 && p.at < w1 && p.at + p.len > x.at);
    const eh = a.fillers.some((f) => f.kind === 'relleno' && f.t >= x.at - 0.2 && f.t <= w1 + 0.5);
    if (freeze || eh) stuck.push(x.w); else smooth++;
  });
  const avgLat = lat.length ? lat.reduce((p, q) => p + q, 0) / lat.length : null;
  const speed = avgLat == null ? 0 : Math.max(0, Math.min(1, (8 - avgLat) / 5)); // 3 s o menos: rapidísimo; 8 s o más: lento
  const nf = nFill(a), fillPen = Math.min(20, Math.max(0, nf - 1) * 3); // una muletilla suelta en un minuto improvisando no resta
  const score = a.hasWords ? said / n * 50 + smooth / n * 30 + speed * 20 - fillPen : smooth / n * 80 + 10 - fillPen;
  const lines = [];
  if (a.hasWords) lines.push(`Metiste ${said} de ${shown.length} palabras en tu discurso${missed.length ? ` (faltó: ${missed.join(', ')})` : ''}.`);
  lines.push(stuck.length ? `Te quedaste en blanco al ver ${pl(stuck.length, 'palabra', 'palabras')}: ${stuck.join(', ')}. Si no se te ocurre cómo meterla, sigue hablando del tema y métela en la frase siguiente.` : `No te quedaste en blanco con ninguna palabra.`);
  if (avgLat != null) lines.push(`Tardaste ${avgLat.toFixed(1)} s en promedio en meter cada palabra${avgLat <= 3.5 ? ': muy rápido.' : avgLat <= 6 ? '.' : '. La meta es meterla en la frase que estás diciendo.'}`);
  lines.push(`${pl(nf, 'muletilla', 'muletillas')} en total.`);
  if (!a.hasWords) lines.push(noWords);
  return { score: clamp(score), metric: { key: 'palabras_metidas', value: a.hasWords ? said : smooth, label: a.hasWords ? 'palabras metidas' : 'palabras sin trabarte' }, lines };
}
const countStems = (a, stems) => a.words.filter((w) => stems.has(stem(w.w))).length;

export const EXERCISES = {
  libre: {
    name: 'Hablar libre', trains: 'Todo', min: 2,
    desc: 'Habla de un tema el tiempo que quieras. Es la toma que más dice de cómo hablas.',
    build: ({ topic }) => ({ takes: [{ title: 'Habla libre', html: `<p class="topic">${esc(topic || freshTopic())}</p><p class="hint">Habla al menos 30 segundos. Si te quedas en blanco, haz una pausa en vez de "eh".</p>`, seconds: 0, minSec: 15 }] }),
    evaluate: null, // usa el informe completo
  },
  minuto: {
    name: 'Un minuto sin muletillas', trains: 'Muletillas', min: 1.5,
    desc: 'Un tema al azar y un minuto para hablar sin "eh", "o sea", "este", "pues"… Cada muletilla suma. Cuando sientas que viene una, haz silencio.',
    build: () => ({ takes: [{ title: 'Un minuto', html: `<p class="topic">${esc(freshTopic())}</p>`, seconds: 60, liveCount: true }] }),
    evaluate: ([r]) => {
      const a = r.a, n = nFill(a);
      // tramo más largo sin muletillas
      const ts = [a.talkDur > 0 ? 0 : 0, ...a.fillers.filter((f) => f.kind !== 'estirada').map((f) => f.t), a.dur];
      let best = 0; for (let i = 1; i < ts.length; i++) best = Math.max(best, ts[i] - ts[i - 1]);
      return { score: clamp(100 - n * 12), metric: { key: 'muletillas_min', value: n, label: 'muletillas en un minuto' },
        lines: [n === 0 ? 'Cero muletillas. Excelente.' : `${n} muletilla${n > 1 ? 's' : ''} en el minuto.`, `Tu tramo más largo sin muletillas: ${Math.round(best)} segundos.`, a.perMin.pausasDuda > 6 ? 'Hiciste varias pausas de duda: está bien, es mejor que el "eh". Con práctica se acortan.' : 'Buen manejo de los silencios.'] };
    },
  },
  cambia: {
    name: 'Cambia la muletilla por una pausa', trains: 'Muletillas', min: 3, needsLast: 'fillers',
    desc: 'Repites tus propias frases donde dijiste una muletilla, pero en ese lugar haces un silencio corto.',
    build: ({ last }) => {
      if (!last || !last.analysis || !last.analysis.hasWords) return { error: 'Primero haz una toma de "Hablar libre" con transcripción: así sé dónde estaban tus muletillas.' };
      const a = last.analysis; const sents = a.sentences.filter((s) => s.fillers > 0).sort((x, y) => y.fillers - x.fillers).slice(0, 3);
      if (!sents.length) return { error: 'En tu última toma no hubo muletillas. Prueba "Un minuto sin muletillas".' };
      const takes = sents.map((s, k) => {
        const html = a.words.slice(s.from, s.to + 1).map((w, i) => { const gi = s.from + i; const f = a.fillers.find((x) => x.i >= 0 && gi >= x.i && gi < x.i + Math.max(1, x.n)); return f ? `<s class="fill">${esc(w.w)}</s> <span class="pausemark">pausa</span>` : esc(w.w); }).join(' ');
        return { title: `Frase ${k + 1} de ${sents.length}`, html: `<p class="read">${html}</p><p class="hint">Di la frase sin lo tachado. Donde dice pausa, calla medio segundo.</p>`, seconds: 0, minSec: 2, ref: s };
      });
      return { takes };
    },
    evaluate: (rs, b) => {
      const before = b.takes.reduce((x, t) => x + t.ref.fillers, 0), after = rs.reduce((x, r) => x + nFill(r.a), 0);
      return { score: clamp(100 - (after / Math.max(1, before)) * 100), metric: { key: 'cambia', value: after, label: 'muletillas al repetir' }, lines: [`Antes: ${before} muletillas en esas frases. Ahora: ${after}.`, after === 0 ? 'Las cambiaste todas por silencios.' : 'Repite las que quedaron: la idea es que el silencio se vuelva automático.'] };
    },
  },
  repite: {
    name: 'Repite el fragmento', trains: 'Todo', min: 1, needsLast: 'any',
    desc: 'Grabas de nuevo la frase más floja de tu última toma y comparas el antes y el después.',
    build: ({ last }) => {
      if (!last || !last.analysis || !last.analysis.hasWords || !last.analysis.sentences.length) return { error: 'Primero haz una toma de "Hablar libre" con transcripción.' };
      const a = last.analysis; const s = [...a.sentences].sort((x, y) => (y.fillers * 2 + y.hesit + (y.fin > 1.5 && !y.question ? 1 : 0)) - (x.fillers * 2 + x.hesit + (x.fin > 1.5 && !x.question ? 1 : 0)))[0];
      return { takes: [{ title: 'Tu frase más floja', html: `<p class="read">${esc(s.text)}</p><p class="hint">Dila otra vez: sin muletillas, con la pausa al final de la idea y bajando el tono al terminar.</p>`, seconds: 0, minSec: 2, ref: s }] };
    },
    evaluate: ([r], b) => {
      const s = b.takes[0].ref, a = r.a; const nf = nFill(a), np = a.pauses.filter((p) => p.kind !== 'entre ideas').length;
      const lines = [`Muletillas: ${s.fillers} → ${nf}.`, `Pausas de duda: ${s.hesit} → ${np}.`];
      const fin = a.sentences.length ? a.sentences[a.sentences.length - 1].fin : null;
      if (fin != null) lines.push(fin < -1 ? 'Terminaste bajando el tono: suena seguro.' : 'Al final el tono no bajó. Prueba cerrar más firme.');
      return { score: clamp(100 - nf * 25 - np * 15 + (fin != null && fin < -1 ? 10 : 0)), metric: { key: 'repite', value: nf + np, label: 'muletillas y dudas' }, lines };
    },
  },
  palabras: {
    name: 'Palabras al azar', trains: 'Pensar rápido', min: 1.5,
    desc: 'Como en el freestyle con palabras: hablas de un tema y cada 10 segundos aparece una palabra que tienes que meter, sin trabarte.',
    build: () => { const ws = shuffle(PALABRAS).slice(0, 6); return { takes: [{ title: 'Improvisa', html: `<p class="topic">${esc(freshTopic())}</p><p class="word" id="liveword">…</p>`, seconds: 60, words: ws.map((w, i) => ({ at: 5 + i * 10, w })) }] }; },
    // Cada palabra: ¿la metiste (antes de que saliera la siguiente)?, ¿cuánto tardaste?, ¿te quedaste en blanco al verla?
    // Una pausa corta para pensar es normal (en el habla natural hay una de 0,6 s cada pocos segundos); trabarse es quedarse callado 1,5 s o más, o llenar con "eh".
    evaluate: ([r], b) => palabrasEval(r.a, b.takes[0].words),
  },
  ritmo: {
    name: 'Lectura con ritmo guía', trains: 'Velocidad', min: 2,
    desc: 'El texto se ilumina a la velocidad que elijas. Léelo siguiendo la luz y la app mide si mantienes el ritmo.',
    options: [{ id: 3.6, label: 'Calmado' }, { id: 4.2, label: 'Normal' }, { id: 5, label: 'Ágil' }],
    build: ({ option = 4.2 }) => {
      const text = pick(LECTURAS); const ws = text.split(/\s+/); let t = 1.5; const timing = [];
      for (const w of ws) { const d = syllables(w) / option + (/[.:;]$/.test(w) ? 0.55 : /,$/.test(w) ? 0.25 : 0); timing.push({ w, at: t }); t += d; }
      return { target: option, takes: [{ title: `Sigue la luz (${option} sílabas por segundo)`, karaoke: timing, text, seconds: Math.ceil(t + 2), mode: 'read' }] };
    },
    evaluate: ([r], b) => {
      const a = r.a, sps = a.rate.sps, diff = sps - b.target;
      const per = a.sentences.map((s) => s.t1 - s.t0 > 1.5 ? (a.contour ? 1 : 1) : 1); void per;
      return { score: clamp(100 - Math.abs(diff) * 45), metric: { key: 'ritmo_err', value: +Math.abs(diff).toFixed(2), label: 'desfase de ritmo (síl/s)' },
        lines: [`Meta: ${b.target} sílabas por segundo. Tú: ${sps.toFixed(1)}.`, Math.abs(diff) < 0.3 ? 'Muy cerca del ritmo. Así se siente esa velocidad.' : diff > 0 ? 'Fuiste más rápido que la luz. Respira en los puntos.' : 'Fuiste más lento que la luz. Une un poco más las palabras.'] };
    },
  },
  pausas: {
    name: 'Pausas con intención', trains: 'Pausas', min: 1.5,
    desc: 'Un texto con marcas: | es una pausa corta y || una larga. Haz las pausas en las marcas y en ningún otro lugar.',
    build: () => { const t = pick(TEXTOS_PAUSAS); return { text: t, takes: [{ title: 'Lee con las pausas', html: `<p class="read">${esc(t).replace(/\/\//g, '<b class="pm">‖</b>').replace(/\//g, '<b class="pm">|</b>')}</p>`, seconds: 0, minSec: 5, mode: 'read' }] }; },
    evaluate: ([r], b) => {
      const a = r.a; const marks = (b.text.match(/\/\/?/g) || []).length;
      if (!a.hasWords) { const got = a.pauses.length; return { score: clamp(100 - Math.abs(got - marks) * 12), metric: { key: 'pausas', value: Math.abs(got - marks), label: 'pausas de más o de menos' }, lines: [`Había ${marks} marcas e hiciste ${got} pausas.`, noWords] }; }
      // qué palabras del texto llevan pausa después
      const parts = b.text.split(/\s+/); const markAfter = new Set(); let k = -1;
      for (const p of parts) { if (/^\/\/?$/.test(p)) markAfter.add(k); else if (norm(p)) k++; }
      const al = alignWords(b.text, a.words); let hit = 0, extra = 0;
      for (const o of al.ops) if (o.op !== 'falta' && o.hi != null) {
        const w = a.words[o.hi]; const pz = a.pauses.find((p) => Math.abs(p.at - w.e) < 0.25);
        if (o.ri != null && markAfter.has(o.ri)) { if (pz) hit++; } else if (pz && pz.len >= 0.35) extra++;
      }
      return { score: clamp((hit / Math.max(1, marks)) * 100 - extra * 10), metric: { key: 'pausas', value: hit, label: 'pausas en su lugar' }, lines: [`Hiciste ${hit} de ${marks} pausas marcadas.`, extra ? `Hubo ${extra} pausas fuera de las marcas.` : 'No hubo pausas fuera de lugar.'] };
    },
  },
  trabalenguas: {
    name: 'Trabalenguas cronometrados', trains: 'Articulación', min: 1.5,
    desc: 'El mismo trabalenguas tres veces: normal, rápido y muy rápido, sin trabarte.',
    build: () => { const t = pick(TRABALENGUAS); return { text: t, takes: ['normal', 'rápido', 'lo más rápido que puedas sin trabarte'].map((v, i) => ({ title: `Vuelta ${i + 1}: ${v}`, html: `<p class="read big">${esc(t)}</p>`, seconds: 0, minSec: 1, mode: 'read' })) }; },
    evaluate: (rs, b) => {
      const lines = []; let acc = 0, ok = 0;
      rs.forEach((r, i) => { const a = r.a; let s = `Vuelta ${i + 1}: ${a.rate.sps.toFixed(1)} síl/s`; if (a.hasWords) { const al = alignWords(b.text, a.words); acc += al.accuracy; s += `, ${Math.round(al.accuracy * 100)} % de palabras claras`; ok++; } lines.push(s + '.'); });
      const faster = rs[2].a.rate.sps - rs[0].a.rate.sps;
      lines.push(faster > 0.8 ? 'Aceleraste sin perderte.' : 'Intenta ir más rápido en la última vuelta.');
      const clar = ok ? acc / ok : 0.8;
      return { score: clamp(clar * 70 + Math.min(30, faster * 15)), metric: { key: 'trabalenguas', value: +rs[2].a.rate.sps.toFixed(2), label: 'velocidad final (síl/s)' }, lines: ok ? lines : [...lines, noWords] };
    },
  },
  guion: {
    name: 'Lectura frente al guion', trains: 'Precisión', min: 1.5, needsWords: true,
    desc: 'Lees un texto y la app te muestra qué palabras cambiaste, saltaste o agregaste.',
    build: () => { const t = pick(LECTURAS); return { text: t, takes: [{ title: 'Lee en voz alta', html: `<p class="read">${esc(t)}</p>`, seconds: 0, minSec: 5, mode: 'read' }] }; },
    evaluate: ([r], b) => {
      if (!r.a.hasWords) return { score: 0, lines: [noWords] };
      const al = alignWords(b.text, r.a.words); const bad = al.ops.filter((o) => o.op !== 'ok');
      const list = bad.slice(0, 6).map((o) => o.op === 'cambio' ? `«${o.ref}» → «${o.hyp}»` : o.op === 'falta' ? `faltó «${o.ref}»` : `sobró «${o.hyp}»`);
      return { score: clamp(al.accuracy * 100), metric: { key: 'guion', value: Math.round(al.accuracy * 100), label: '% de palabras exactas' }, lines: [`${Math.round(al.accuracy * 100)} % de las palabras como en el texto.`, ...(list.length ? [list.join(' · ')] : ['Lo leíste tal cual.']), 'Ojo: a veces es el reconocedor el que se equivoca, sobre todo con el motor rápido.'] };
    },
  },
  intenciones: {
    name: 'Una frase, cuatro intenciones', trains: 'Tono', min: 2,
    desc: 'La misma frase como pregunta, como afirmación segura, con entusiasmo y con seriedad. La app mide si tu tono cambia como debe.',
    build: () => { const f = pick(FRASES_INTENCION); return { takes: INTENCIONES.map((it) => ({ title: it.label, html: `<p class="read big">${esc(f)}${it.id === 'pregunta' ? '?' : '.'}</p><p class="hint">${it.hint}</p>`, seconds: 0, minSec: 1, intent: it.id })) }; },
    evaluate: (rs) => {
      const fin = (a) => { const v = a.contour.filter((c) => c[1] != null); if (v.length < 6) return 0; const k = Math.min(6, v.length >> 1); const m = (x) => x.reduce((s, c) => s + c[1], 0) / x.length; return m(v.slice(-k)) - m(v.slice(-2 * k, -k)); };
      const [q, af, en, se] = rs.map((r) => r.a);
      const checks = [
        [fin(q) > 1, 'La pregunta terminó subiendo.', 'La pregunta no subió al final.'],
        [fin(af) < -0.5, 'La afirmación terminó bajando: suena segura.', 'La afirmación no bajó al final.'],
        [en.pitch.rangeSt > se.pitch.rangeSt + 1 || en.loud.voiceDb > se.loud.voiceDb + 2, 'El entusiasmo se oyó con más tono o energía.', 'El entusiasmo y la seriedad sonaron parecidos.'],
        [se.pitch.median <= en.pitch.median, 'La seriedad sonó más grave.', 'La seriedad no sonó más grave que el entusiasmo.'],
      ];
      const ok = checks.filter((c) => c[0]).length;
      return { score: ok * 25, metric: { key: 'intenciones', value: ok, label: 'intenciones logradas de 4' }, lines: checks.map((c) => (c[0] ? '✓ ' + c[1] : '✗ ' + c[2])) };
    },
  },
  clave: {
    name: 'La palabra clave', trains: 'Énfasis', min: 1.5, needsWords: true,
    desc: 'En cada frase hay una palabra en mayúsculas. Haz que sobresalga: un poco más fuerte o más alta.',
    build: () => { const t = pick(TEXTOS_CLAVE); return { text: t, takes: [{ title: 'Resalta las palabras', html: `<p class="read">${esc(t).replace(/\b([A-ZÁÉÍÓÚÑ]{3,})\b/g, '<b class="key">$1</b>')}</p>`, seconds: 0, minSec: 4, mode: 'read' }] }; },
    evaluate: ([r], b) => {
      const a = r.a; if (!a.hasWords) return { score: 0, lines: [noWords] };
      const keys = (b.text.match(/\b[A-ZÁÉÍÓÚÑ]{3,}\b/g) || []).map(norm); let ok = 0; const lines = [];
      for (const k of keys) {
        const w = a.words.find((x) => norm(x.w) === k); if (!w) { lines.push(`No encontré «${k}» en lo que dijiste.`); continue; }
        const inW = a.contour.filter((c) => c[0] >= w.s && c[0] <= w.e && c[1] != null), around = a.contour.filter((c) => c[0] >= w.s - 2 && c[0] <= w.e + 2 && !(c[0] >= w.s && c[0] <= w.e) && c[1] != null);
        if (!inW.length || !around.length) continue; const m = (x, i) => x.reduce((s, c) => s + c[i], 0) / x.length;
        const up = m(inW, 1) - m(around, 1), louder = m(inW, 2) - m(around, 2);
        if (up > 1.2 || louder > 1.5) { ok++; lines.push(`✓ «${k}» sobresalió.`); } else lines.push(`✗ «${k}» sonó igual que el resto.`);
      }
      return { score: clamp((ok / Math.max(1, keys.length)) * 100), metric: { key: 'clave', value: ok, label: 'palabras resaltadas' }, lines };
    },
  },
  proyeccion: {
    name: 'Proyección', trains: 'Volumen', min: 1.5,
    desc: 'Dos veces el mismo texto: como si la persona estuviera a 1 metro y luego a 5 metros. Más volumen sin gritar y sin que se te apague la voz al final.',
    build: () => { const t = pick(LECTURAS).split(/(?<=\.)\s/).slice(0, 2).join(' '); return { takes: [{ title: 'A 1 metro', html: `<p class="read">${esc(t)}</p>`, seconds: 0, minSec: 3, mode: 'read' }, { title: 'A 5 metros', html: `<p class="read">${esc(t)}</p><p class="hint">Más aire y más volumen, sin gritar. Sostén la voz hasta la última palabra.</p>`, seconds: 0, minSec: 3, mode: 'read' }] }; },
    evaluate: ([r1, r2]) => {
      const up = r2.a.loud.voiceDb - r1.a.loud.voiceDb, pitchUp = r2.a.pitch.median && r1.a.pitch.median ? 12 * Math.log2(r2.a.pitch.median / r1.a.pitch.median) : 0, drop = r2.a.loud.dropAvg;
      const lines = [`Subiste ${up.toFixed(1)} dB de volumen.`, pitchUp > 4 ? 'El tono subió mucho: eso suena a grito. Usa más aire, no más agudo.' : 'Subiste el volumen sin gritar.', drop < -4 ? `Al final de las frases la voz bajó ${Math.abs(drop).toFixed(0)} dB.` : 'Sostuviste la voz hasta el final.'];
      return { score: clamp(Math.min(50, up * 10) + (pitchUp > 4 ? 0 : 25) + (drop < -4 ? 0 : 25)), metric: { key: 'proyeccion', value: +up.toFixed(1), label: 'dB de más a 5 metros' }, lines };
    },
  },
  vocal: {
    name: 'Vocal sostenida', trains: 'Aire y estabilidad', min: 1,
    desc: 'Respira hondo y di "aaa" lo más largo y parejo que puedas. Mide cuánto aire te dura y qué tan estable es tu voz.',
    build: () => ({ takes: [{ title: 'Di "aaaaa"', html: '<p class="read big">aaaaaaaa…</p><p class="hint">Mismo tono y mismo volumen todo el tiempo. Detén cuando se te acabe el aire.</p>', seconds: 40, minSec: 2, noAsr: true }] }),
    evaluate: ([r]) => {
      const c = r.a.contour.filter((x) => x[1] != null); const dur = c.length * 0.05;
      const mid = c.slice(Math.floor(c.length * 0.15), Math.ceil(c.length * 0.85));
      const m = (i) => mid.reduce((s, x) => s + x[i], 0) / Math.max(1, mid.length);
      const sdP = Math.sqrt(mid.reduce((s, x) => s + (x[1] - m(1)) ** 2, 0) / Math.max(1, mid.length));
      const sdL = Math.sqrt(mid.reduce((s, x) => s + (x[2] - m(2)) ** 2, 0) / Math.max(1, mid.length));
      return { score: clamp(Math.min(50, dur * 3) + Math.max(0, 25 - sdP * 25) + Math.max(0, 25 - sdL * 5)), metric: { key: 'vocal_s', value: +dur.toFixed(1), label: 'segundos de aire' }, lines: [`Te duró el aire ${dur.toFixed(1)} segundos.`, `Variación del tono: ${(sdP * 100).toFixed(0)} centésimas de semitono${sdP < 0.3 ? ', muy estable' : sdP < 0.7 ? ', estable' : ', con temblor'}.`, `Variación del volumen: ${sdL.toFixed(1)} dB${sdL < 2 ? ', muy pareja' : ''}.`] };
    },
  },
  escucha: {
    name: 'Escucha y repite', trains: 'Ritmo y entonación', min: 2,
    desc: 'El teléfono te lee tu texto limpio (o una lectura) y tú lo repites imitando el ritmo y las pausas.',
    build: ({ last }) => { const t = last && last.analysis && last.analysis.clean && last.analysis.clean.split(/\s+/).length > 12 ? last.analysis.clean.split(/(?<=[.?!])\s/).slice(0, 3).join(' ') : pick(LECTURAS); return { text: t, takes: [{ title: 'Escucha y luego repite', html: `<p class="read">${esc(t)}</p>`, speakFirst: t, seconds: 0, minSec: 3, mode: 'read' }] }; },
    evaluate: ([r], b) => { const a = r.a; const lines = [`${nFill(a)} muletillas y ${a.pauses.filter((p) => p.kind !== 'entre ideas').length} pausas de duda.`, `Variedad de tono: ${a.pitch.sdSt.toFixed(1)} semitonos.`]; let acc = 1; if (a.hasWords) { acc = alignWords(b.text, a.words).accuracy; lines.push(`${Math.round(acc * 100)} % del texto igual.`); } return { score: clamp(acc * 60 + Math.min(40, a.pitch.sdSt * 12) - nFill(a) * 10), metric: { key: 'escucha', value: +a.pitch.sdSt.toFixed(1), label: 'variedad de tono' }, lines }; },
  },
  prep: {
    name: 'Improvisación con estructura', trains: 'Claridad', min: 1.5,
    desc: 'Un tema y un minuto con cuatro partes que cambian en pantalla: idea, razón, ejemplo y cierre.',
    build: () => { let at = 0; const seg = PREP.map((p) => { const x = { at, ...p }; at += p.s; return x; }); return { takes: [{ title: 'Idea, razón, ejemplo, cierre', html: `<p class="topic">${esc(freshTopic())}</p><p class="word" id="liveword"></p>`, seconds: at, prep: seg }] }; },
    evaluate: ([r], b) => {
      const a = r.a, seg = b.takes[0].prep; const parts = seg.map((p) => { const t0 = p.at, t1 = p.at + p.s; const talk = a.words.length ? a.words.filter((w) => w.s >= t0 && w.s < t1).length : null; return { k: p.k, talk }; });
      const empty = a.hasWords ? parts.filter((p) => p.talk < 3).map((p) => p.k) : [];
      return { score: clamp(100 - nFill(a) * 8 - a.perMin.pausasDuda * 3 - empty.length * 15), metric: { key: 'prep', value: nFill(a), label: 'muletillas' }, lines: [empty.length ? `Te quedaste corto en: ${empty.join(', ')}.` : 'Llenaste las cuatro partes.', `${nFill(a)} muletillas y ${a.pauses.filter((p) => p.kind !== 'entre ideas').length} pausas de duda.`, 'Si quieres saber si la estructura quedó clara, puedes pedirle una revisión corta a Claude desde el informe.'] };
    },
  },
  simulacion: {
    name: 'Simulación con preguntas', trains: 'Responder bajo presión', min: 3,
    desc: 'El teléfono te hace preguntas en voz alta y tú respondes. Mide cuánto tardas en empezar y qué tan fluido respondes.',
    options: [{ id: 'entrevista', label: 'Entrevista' }, { id: 'exposicion', label: 'Exposición' }, { id: 'opinion', label: 'Defender opinión' }, { id: 'cotidiano', label: 'Cotidiano' }, { id: 'propias', label: 'Mis preguntas' }],
    build: ({ option = 'entrevista', ownQuestions = [] }) => { const pool = option === 'propias' && ownQuestions.length ? ownQuestions : PREGUNTAS[option] || PREGUNTAS.entrevista; const qs = shuffle(pool).slice(0, 3); return { takes: qs.map((q, i) => ({ title: `Pregunta ${i + 1} de 3`, html: `<p class="topic">${esc(q)}</p><p class="hint">Responde en unos 45 segundos.</p>`, speakFirst: q, seconds: 45, minSec: 5 })) }; },
    evaluate: (rs) => {
      const lat = rs.map((r) => (r.a.words.length ? r.a.words[0].s : r.a.talkDur ? 0.5 : 0)); const avgLat = lat.reduce((x, y) => x + y, 0) / lat.length;
      const nf = rs.reduce((x, r) => x + nFill(r.a), 0), dud = rs.reduce((x, r) => x + r.a.pauses.filter((p) => p.kind !== 'entre ideas').length, 0);
      return { score: clamp(100 - nf * 6 - dud * 3 - Math.max(0, avgLat - 1.5) * 10), metric: { key: 'sim_lat', value: +avgLat.toFixed(1), label: 's para empezar a responder' }, lines: [`Tardaste en promedio ${avgLat.toFixed(1)} s en empezar a responder.`, `${nf} muletillas y ${dud} pausas de duda en las tres respuestas.`, avgLat > 3 ? 'Para ganar tiempo sin "eh", repite la pregunta con tus palabras antes de responder.' : 'Empezaste rápido y con seguridad.'] };
    },
  },
  sinonimos: {
    name: 'Sin repetir', trains: 'Vocabulario', min: 1.5, needsWords: true,
    desc: 'Hablas de un tema sin usar las palabras que más repites. La app te da alternativas y cuenta si se te escapan.',
    build: ({ last }) => {
      let banned = []; let syn = [];
      if (last && last.analysis && last.analysis.hasWords) { const L = analyzeLanguage(last.analysis, last.ctx || {}); banned = L.repeated.slice(0, 3).map((r) => r.form); L.repeated.slice(0, 3).forEach((r) => { if (r.syn) syn.push(...r.syn.slice(0, 3)); }); }
      if (banned.length < 3) for (const w of shuffle(PALABRAS_COMUNES)) { if (banned.length >= 3) break; if (!banned.includes(w)) { banned.push(w); syn.push(...(SYN[stem(w)] || SYN[w] || []).slice(0, 2)); } }
      const topic = (last && last.ctx && last.ctx.topic) || freshTopic();
      return { banned, takes: [{ title: 'Sin estas palabras', html: `<p class="topic">${esc(topic)}</p><p class="hint">No digas:</p>${chipList(banned)}${syn.length ? `<p class="hint">Puedes usar: ${esc([...new Set(syn)].slice(0, 8).join(', '))}</p>` : ''}`, seconds: 60, minSec: 20 }] };
    },
    evaluate: ([r], b) => { if (!r.a.hasWords) return { score: 0, metric: { key: 'sinonimos', value: 0, label: '' }, lines: [noWords] }; const L = LA(r); const st = new Set(b.banned.map(stem)); const n = countStems(r.a, st);
      return { score: clamp(100 - n * 15 - Math.max(0, 0.8 - L.vocab.mattr) * 100), metric: { key: 'sinonimos', value: Math.round(L.vocab.mattr * 100), label: '% de variedad' }, lines: [n ? `Se te ${n === 1 ? 'escapó 1 vez' : `escaparon ${n} veces`} una palabra prohibida.` : 'No usaste ninguna de las palabras prohibidas.', `Variedad de vocabulario: ${Math.round(L.vocab.mattr * 100)} %.`, L.repeated[0] ? `Ahora la que más repetiste fue «${L.repeated[0].form}» (${L.repeated[0].count}).` : 'No repetiste ninguna palabra con significado más de dos veces.'] }; },
  },
  precision: {
    name: 'Sin palabras vagas', trains: 'Claridad', min: 1.5, needsWords: true,
    desc: 'Explicas algo concreto sin "cosa", "algo", "eso", "muy" ni "bastante". Obliga a nombrar las cosas por su nombre.',
    build: () => ({ takes: [{ title: 'Nombra las cosas', html: `<p class="topic">${esc(freshTopic('explicar'))}</p><p class="hint">Evita:</p>${chipList(['cosa', 'algo', 'eso', 'muy', 'súper', 'bastante', 'y así'])}`, seconds: 60, minSec: 20 }] }),
    evaluate: ([r]) => { if (!r.a.hasWords) return { score: 0, metric: { key: 'precision', value: 0, label: '' }, lines: [noWords] }; const L = LA(r); const v = L.clarity.vague.length, i = L.clarity.intens.length;
      return { score: clamp(100 - v * 12 - i * 7 - nFill(r.a) * 4), metric: { key: 'precision', value: v + i, label: 'palabras vagas e intensificadores' }, lines: [v ? `${v} palabras vagas: ${[...new Set(L.clarity.vague.map((x) => x.label))].slice(0, 4).join(', ')}.` : 'Ninguna palabra vaga. Muy concreto.', i ? `${i} intensificadores (${Object.entries(L.clarity.intensCount).map(([k, n]) => `${k} ×${n}`).join(', ')}).` : 'Sin "muy" ni "súper".', L.vocab.rich.length ? `Palabras precisas que usaste: ${L.vocab.rich.slice(0, 5).map((x) => x.w.toLowerCase()).join(', ')}.` : 'Intenta usar un par de palabras más precisas la próxima vez.'] }; },
  },
  conectores: {
    name: 'Une tus ideas', trains: 'Coherencia', min: 1.5, needsWords: true,
    desc: 'Un tema y un minuto para usar al menos 4 tipos de conectores distintos. Hace que tus ideas se sigan solas.',
    build: () => ({ takes: [{ title: 'Usa 4 tipos de conectores', html: `<p class="topic">${esc(freshTopic())}</p><div class="chips guide">${CONECTORES_GUIA.map(([k, v]) => `<span class="chip"><b>${esc(k)}:</b> ${esc(v)}</span>`).join('')}</div>`, seconds: 70, minSec: 25 }] }),
    evaluate: ([r]) => { if (!r.a.hasWords) return { score: 0, metric: { key: 'conectores', value: 0, label: '' }, lines: [noWords] }; const L = LA(r); const t = L.nConnTypes; const distinct = new Set(L.connectors.map((c) => c.p)).size; const missing = Object.entries(CONNECTORS).filter(([k]) => !L.connTypes[k]).map(([, c]) => c.name);
      return { score: clamp(t * 20 + distinct * 3 - nFill(r.a) * 4), metric: { key: 'conectores', value: t, label: 'tipos de conectores' }, lines: [`Usaste ${t} tipos de conectores (${distinct} distintos)${t >= 4 ? ': meta cumplida.' : '.'}`, L.topConn && L.topConn[1] >= 3 ? `El que más repetiste: «${L.topConn[0]}» (${L.topConn[1]}).` : 'Buena variedad: no abusaste de ninguno.', missing.length ? `Te faltó: ${missing.slice(0, 4).join(', ')}.` : 'Usaste todos los tipos.'] }; },
  },
  registro: {
    name: 'Cambia de registro', trains: 'Registro', min: 2.5, needsWords: true,
    desc: 'Dices lo mismo dos veces: primero a alguien de confianza, después en una situación formal. La app mide cuánto cambia tu forma de hablar.',
    build: () => { const x = pick(SITUACIONES); return { sit: x, takes: [{ title: 'Informal', html: `<p class="topic">${esc(x.s)}</p><p class="hint">Díselo ${esc(x.a)}, como hablas normalmente.</p>`, seconds: 40, minSec: 10 }, { title: 'Formal', html: `<p class="topic">${esc(x.s)}</p><p class="hint">Ahora díselo ${esc(x.b)}. Cuida las palabras, los conectores y el tono.</p>`, seconds: 45, minSec: 10 }] }; },
    evaluate: ([r1, r2]) => { if (!r1.a.hasWords || !r2.a.hasWords) return { score: 0, metric: { key: 'registro', value: 0, label: '' }, lines: [noWords] }; const A = LA(r1, { type: 'conversacion' }), B = LA(r2, { type: 'exposicion' }); const d = B.register.score - A.register.score;
      return { score: clamp(40 + d * 1.5 + (B.register.score >= 60 ? 20 : 0) - B.register.informal.length * 8 - nFill(r2.a) * 4), metric: { key: 'registro', value: d, label: 'puntos de diferencia de formalidad' }, lines: [`Formalidad: ${A.register.score} en la informal y ${B.register.score} en la formal (${d >= 0 ? '+' : ''}${d}).`, B.register.informal.length ? `En la formal se colaron palabras informales: ${B.register.informal.map((x) => x.label).slice(0, 4).join(', ')}.` : 'En la formal no se coló ninguna palabra informal.', B.register.formal.length ? `Buenos recursos formales: ${B.register.formal.map((x) => x.label).slice(0, 3).join(', ')}.` : 'Para sonar más formal usa conectores como "además", "sin embargo", "por lo tanto".'] }; },
  },
  apertura: {
    name: 'Abre con gancho', trains: 'Estructura', min: 1.5, needsWords: true,
    desc: 'Tres comienzos de 20 segundos para el mismo tema: con una pregunta, con un dato y con una historia. Los primeros segundos deciden si te escuchan.',
    build: () => { const t = freshTopic(); const k = [['pregunta', 'Empieza con una pregunta al público'], ['dato', 'Empieza con un dato o una cifra'], ['historia', 'Empieza con una historia corta ("Recuerdo cuando…")']]; return { topic: t, takes: k.map(([id, h], i) => ({ title: `Comienzo ${i + 1} de 3`, hook: id, html: `<p class="topic">${esc(t)}</p><p class="hint">${esc(h)}. Sin "bueno" ni "hoy les voy a hablar de".</p>`, seconds: 20, minSec: 5 })) }; },
    evaluate: (rs, b) => { if (!rs.every((r) => r.a.hasWords)) return { score: 0, metric: { key: 'apertura', value: 0, label: '' }, lines: [noWords] };
      const res = rs.map((r, i) => { const L = LA(r); return { ok: L.structure.hookTypes.includes(b.takes[i].hook), weak: L.structure.weakOpen, lat: r.a.words[0] ? r.a.words[0].s : 0 }; });
      const ok = res.filter((x) => x.ok).length, weak = res.filter((x) => x.weak).length;
      return { score: clamp(ok * 28 + 16 - weak * 12 - rs.reduce((x, r) => x + nFill(r.a), 0) * 3), metric: { key: 'apertura', value: ok, label: 'ganchos logrados de 3' }, lines: [`Ganchos que se reconocen: ${ok} de 3 (${res.map((x, i) => `${['pregunta', 'dato', 'historia'][i]} ${x.ok ? 'sí' : 'no'}`).join(', ')}).`, weak ? `${weak} comienzos arrancaron con una muletilla o con "hoy les voy a hablar".` : 'Ningún comienzo arrancó con muletilla.', `Tardaste en promedio ${(res.reduce((x, y) => x + y.lat, 0) / 3).toFixed(1)} s en empezar.`] }; },
  },
  cierre: {
    name: 'Cierra con fuerza', trains: 'Estructura', min: 1, needsWords: true,
    desc: 'Imagina que terminas una exposición. Tienes 25 segundos para cerrar: anuncia el final, resume tu idea en una frase y pide algo al público.',
    build: () => { const t = freshTopic(); return { topic: t, ctxType: 'exposicion', takes: [{ title: 'Tu cierre', html: `<p class="topic">${esc(t)}</p><p class="hint">Usa "para terminar…" o "en conclusión…", tu idea central y una invitación ("los invito a…"). Baja el tono en la última palabra.</p>`, seconds: 25, minSec: 8 }] }; },
    evaluate: ([r]) => { if (!r.a.hasWords) return { score: 0, metric: { key: 'cierre', value: 0, label: '' }, lines: [noWords] }; const L = LA(r, { type: 'exposicion' }); const c = L.structure.closing; const last = r.a.sentences[r.a.sentences.length - 1]; const falls = last && last.fin != null && last.fin < -0.5;
      const anyMarker = L.connectors.some((x) => x.type === 'conclusion') || c.marker;
      return { score: clamp((anyMarker ? 30 : 0) + (c.call ? 30 : 0) + (falls ? 20 : 0) + (c.weak ? -20 : 15) - nFill(r.a) * 5 + 5), metric: { key: 'cierre', value: (anyMarker ? 1 : 0) + (c.call ? 1 : 0) + (falls ? 1 : 0), label: 'de 3 partes del cierre' }, lines: [anyMarker ? 'Anunciaste el cierre.' : 'No anunciaste el cierre ("para terminar", "en conclusión").', c.call ? 'Le pediste algo al público.' : 'Faltó una invitación al público ("los invito a…").', falls ? 'Tu última frase bajó el tono: suena a final seguro.' : 'Tu última frase no bajó el tono: suena a que algo sigue.', c.weak ? `Terminaste con «${c.weak}», que le quita fuerza.` : 'No terminaste con "eso es todo" ni "y ya".'] }; },
  },
  coherencia: {
    name: 'Hilo conductor', trains: 'Coherencia', min: 1.5, needsWords: true,
    desc: 'Un tema y tres palabras al azar que tienes que meter con sentido. Entrena a conectar ideas y a no salirte del tema.',
    build: () => { const t = freshTopic(); const ws = shuffle(PALABRAS).slice(0, 3); return { topic: t, words: ws, takes: [{ title: 'Conecta todo', html: `<p class="topic">${esc(t)}</p><p class="hint">Usa estas palabras, conectadas con tu tema:</p>${chipList(ws)}`, seconds: 75, minSec: 25 }] }; },
    evaluate: ([r], b) => { if (!r.a.hasWords) return { score: 0, metric: { key: 'coherencia', value: 0, label: '' }, lines: [noWords] }; const L = LA(r, { topic: b.topic }); const used = b.words.filter((w) => countStems(r.a, new Set([stem(w)])) > 0); const co = L.coherence;
      return { score: clamp(used.length * 15 + co.cohesion * 35 + (co.topicCoverage || 0) * 20 - co.drift.length * 10 - nFill(r.a) * 3), metric: { key: 'coherencia', value: Math.round(co.cohesion * 100), label: '% de frases conectadas' }, lines: [`Usaste ${used.length} de 3 palabras${used.length < 3 ? ` (faltó: ${b.words.filter((w) => !used.includes(w)).join(', ')})` : ''}.`, `${Math.round(co.cohesion * 100)} % de tus frases se conectan con la anterior.`, co.topicHits ? `Nombraste tu tema ${pl(co.topicHits, 'vez', 'veces')}.` : 'Casi no nombraste el tema: el hilo se perdió.'] }; },
  },
  concision: {
    name: 'Dilo en menos', trains: 'Claridad', min: 2, needsWords: true,
    desc: 'Explicas una idea en 60 segundos y luego la misma en 30. Lo que sobrevive es lo esencial; lo que se cae era relleno.',
    build: () => { const t = freshTopic(); return { topic: t, takes: [{ title: 'Versión larga (60 s)', html: `<p class="topic">${esc(t)}</p>`, seconds: 60, minSec: 20 }, { title: 'Versión corta (30 s)', html: `<p class="topic">${esc(t)}</p><p class="hint">Lo mismo en la mitad del tiempo. Solo lo esencial.</p>`, seconds: 30, minSec: 8 }] }; },
    evaluate: ([r1, r2], b) => { if (!r1.a.hasWords || !r2.a.hasWords) return { score: 0, metric: { key: 'concision', value: 0, label: '' }, lines: [noWords] }; const A = LA(r1, { topic: b.topic }), B = LA(r2, { topic: b.topic });
      const keys = A.keywords.slice(0, 4).map((k) => k.st); const kept = keys.filter((k) => countStems(r2.a, new Set([k])) > 0); const red = B.ngramRep.length + B.closeRep.length;
      return { score: clamp((keys.length ? (kept.length / keys.length) * 50 : 30) + (r2.a.talkDur <= 34 ? 20 : 5) - red * 6 - nFill(r2.a) * 5 + 20), metric: { key: 'concision', value: kept.length, label: 'ideas clave conservadas' }, lines: [`Ideas clave de la versión larga: ${A.keywords.slice(0, 4).map((k) => k.form).join(', ') || '—'}. En la corta conservaste ${kept.length}.`, `Pasaste de ${A.nWords} a ${B.nWords} palabras (${Math.round(r2.a.talkDur)} s).`, red ? `En la corta todavía hubo ${red} repeticiones.` : 'La versión corta no tuvo repeticiones.'] }; },
  },
  seguridad: {
    name: 'Habla con certeza', trains: 'Seguridad', min: 1, needsWords: true,
    desc: 'Defiendes una postura 45 segundos sin "creo que", "tal vez", "no sé" ni disculpas, y bajando el tono al final de cada frase.',
    build: () => { const p = freshTopic('opinion'); return { ctxType: 'debate', takes: [{ title: 'Defiende esta postura', html: `<p class="topic">${esc(p)}</p><p class="hint">Aunque no estés de acuerdo: afirma, da una razón ("porque…") y un ejemplo.</p>`, seconds: 45, minSec: 15 }] }; },
    evaluate: ([r]) => { if (!r.a.hasWords) return { score: 0, metric: { key: 'seguridad', value: 0, label: '' }, lines: [noWords] }; const L = LA(r, { type: 'debate' }); const h = L.clarity.hedges.length + L.clarity.apologies.length; const st = r.a.sentences.filter((x) => !x.question && x.fin != null); const up = st.filter((x) => x.fin > 1.5).length; const reasons = (L.connTypes.causa || 0) + (L.connTypes.consecuencia || 0);
      return { score: clamp(100 - h * 12 - up * 10 - nFill(r.a) * 5 + Math.min(10, reasons * 5) - (reasons ? 0 : 10)), metric: { key: 'seguridad', value: h, label: 'frases que restan seguridad' }, lines: [h ? `${pl(h, 'frase que resta', 'frases que restan')} seguridad: ${[...new Set([...L.clarity.hedges, ...L.clarity.apologies].map((x) => x.label))].slice(0, 4).join(', ')}.` : 'Ninguna frase de duda ni disculpa.', st.length ? `${up} de ${st.length} afirmaciones terminaron subiendo.` : 'No se pudo medir el final de tus frases.', reasons ? `Diste ${pl(reasons, 'razón conectada', 'razones conectadas')} ("porque", "por eso"…).` : 'No diste razones conectadas: usa "porque…" o "por eso…".'] }; },
  },
  publico: {
    name: 'Habla con el público', trains: 'Conexión', min: 1, needsWords: true,
    desc: 'Presentas un tema 45 segundos hablándole a la gente: una pregunta, un "imaginen…" y "ustedes" o "nosotros".',
    build: () => ({ ctxType: 'exposicion', takes: [{ title: 'Háblale al público', html: `<p class="topic">${esc(freshTopic())}</p><p class="hint">Incluye una pregunta al público, un "imaginen…" o "piensen en…", y habla de "ustedes" o "nosotros".</p>`, seconds: 45, minSec: 15 }] }),
    evaluate: ([r]) => { if (!r.a.hasWords) return { score: 0, metric: { key: 'publico', value: 0, label: '' }, lines: [noWords] }; const L = LA(r, { type: 'exposicion' }); const au = L.audience; const parts = (au.questions.length ? 1 : 0) + (au.invites.length ? 1 : 0) + (au.you + au.we >= 2 ? 1 : 0);
      return { score: clamp(parts * 30 + 10 - nFill(r.a) * 4), metric: { key: 'publico', value: parts, label: 'de 3 recursos para el público' }, lines: [au.questions.length ? `Hiciste ${pl(au.questions.length, 'pregunta', 'preguntas')} al público.` : 'No hiciste preguntas al público.', au.invites.length ? `Lo invitaste a imaginar o pensar: «${au.invites[0].label}».` : 'Faltó un "imaginen…" o "piensen en…".', `Hablaste de "ustedes" o "nosotros" ${pl(au.you + au.we, 'vez', 'veces')} y de "yo" ${pl(au.me, 'vez', 'veces')}.`] }; },
  },
  contrario: {
    name: 'A favor y en contra', trains: 'Argumentar', min: 2, needsWords: true, mode: 'improvisado',
    desc: 'Una postura al azar: primero la defiendes 40 segundos y luego la atacas otros 40. Entrena a pensar razones rápido, estés o no de acuerdo.',
    build: () => { const t = freshTopic('opinion'); return { topic: t, ctxType: 'debate', takes: [{ title: 'A favor', html: `<p class="topic">${esc(t)}</p><p class="hint">Defiéndela: una idea, una razón ("porque…") y un ejemplo.</p>`, seconds: 40, minSec: 12 }, { title: 'En contra', html: `<p class="topic">${esc(t)}</p><p class="hint">Ahora atácala con la misma fuerza. Puedes empezar con "Sin embargo…".</p>`, seconds: 40, minSec: 12 }] }; },
    evaluate: ([r1, r2], b) => { if (!r1.a.hasWords || !r2.a.hasWords) return { score: 0, metric: { key: 'contrario', value: 0, label: '' }, lines: [noWords] };
      const A = LA(r1, { type: 'debate', topic: b.topic }), B = LA(r2, { type: 'debate', topic: b.topic }); const why = (L) => (L.connTypes.causa || 0) + (L.connTypes.consecuencia || 0); const ex = (L) => (L.connTypes.ejemplo || 0) + L.structure.story.length;
      const h = A.clarity.hedges.length + B.clarity.hedges.length; const nf = nFill(r1.a) + nFill(r2.a);
      return { score: clamp(Math.min(2, why(A)) * 14 + Math.min(2, why(B)) * 14 + (ex(A) ? 10 : 0) + (ex(B) ? 10 : 0) + 20 - h * 6 - nf * 3), metric: { key: 'contrario', value: why(A) + why(B), label: 'razones dadas' }, lines: [`A favor: ${pl(why(A), 'razón', 'razones')}${ex(A) ? ' y un ejemplo' : ', sin ejemplo'}. En contra: ${pl(why(B), 'razón', 'razones')}${ex(B) ? ' y un ejemplo' : ', sin ejemplo'}.`, h ? `${pl(h, 'frase', 'frases')} que restan fuerza ("creo que", "tal vez"…).` : 'Hablaste con firmeza en los dos lados.', `${nf} muletillas en total.`] }; },
  },
  nino: {
    name: 'Explícaselo a un niño', trains: 'Claridad', min: 1.5, needsWords: true, mode: 'improvisado',
    desc: 'Explicas algo difícil como si tu público tuviera 8 años: palabras sencillas, frases cortas y un ejemplo de la vida diaria. Si lo entiende un niño, lo entiende cualquiera.',
    build: () => { const t = freshTopic('explicar').replace(/ a [^,]*$/, ''); return { topic: t, takes: [{ title: 'Para un niño de 8 años', html: `<p class="topic">${esc(t.replace(/^Explícale /, 'Explica '))}</p><p class="hint">Palabras sencillas, frases cortas, y compáralo con algo que un niño conozca.</p>`, seconds: 60, minSec: 20 }] }; },
    evaluate: ([r], b) => { if (!r.a.hasWords) return { score: 0, metric: { key: 'nino', value: 0, label: '' }, lines: [noWords] }; const L = LA(r, { topic: b.topic });
      const hard = L.vocab.rich.length; const sl = L.sentences.avg; const ex = (L.connTypes.ejemplo || 0) + findCompare(r.a);
      return { score: clamp(100 - Math.max(0, L.vocab.avgLen - 5.6) * 25 - Math.max(0, sl - 15) * 3 - hard * 6 + (ex ? 10 : -10) - nFill(r.a) * 3), metric: { key: 'nino', value: +L.vocab.avgLen.toFixed(1), label: 'letras por palabra' }, lines: [`Tus palabras tienen ${L.vocab.avgLen.toFixed(1)} letras en promedio${L.vocab.avgLen <= 5.6 ? ': sencillas.' : '; busca palabras más cortas y comunes.'}`, hard ? `Palabras difíciles para un niño: ${L.vocab.rich.slice(0, 4).map((x) => x.w).join(', ')}.` : 'No usaste palabras difíciles.', ex ? 'Usaste un ejemplo o una comparación: así se entiende.' : 'Faltó un ejemplo o una comparación ("es como cuando…").'] }; },
  },
  experto: {
    name: 'Experto por un minuto', trains: 'Seguridad', min: 1.5, needsWords: true, mode: 'improvisado',
    desc: 'Te toca un tema raro y hablas como el mayor experto del mundo. No importa que lo inventes: importa sonar seguro, sin "creo que", sin disculpas y cerrando firme cada frase.',
    build: () => { const t = freshTopic('experto'); return { topic: t, takes: [{ title: 'Eres el experto', html: `<p class="topic">${esc(t)}</p><p class="hint">Afirma con seguridad, como si llevaras años estudiándolo. Inventar está permitido.</p>`, seconds: 60, minSec: 20 }] }; },
    evaluate: ([r]) => { if (!r.a.hasWords) return { score: 0, metric: { key: 'experto', value: 0, label: '' }, lines: [noWords] }; const L = LA(r); const h = L.clarity.hedges.length + L.clarity.apologies.length; const st = r.a.sentences.filter((x) => !x.question && x.fin != null); const up = st.filter((x) => x.fin > 1.5).length;
      return { score: clamp(100 - h * 12 - up * 8 - nFill(r.a) * 4 - (r.a.pitch.sdSt < 2 ? 10 : 0)), metric: { key: 'experto', value: h, label: 'frases que restan seguridad' }, lines: [h ? `Se te escaparon ${pl(h, 'frase', 'frases')} de duda: ${[...new Set([...L.clarity.hedges, ...L.clarity.apologies].map((x) => x.label))].slice(0, 3).join(', ')}.` : 'Ni una frase de duda: sonaste experto.', st.length ? `${st.length - up} de ${st.length} frases terminaron con el tono abajo.` : '', `${nFill(r.a)} muletillas.`].filter(Boolean) }; },
  },
  historia3: {
    name: 'Historia con tres palabras', trains: 'Narrar', min: 1.5, needsWords: true, mode: 'improvisado',
    desc: 'Inventas una historia con inicio, problema y final usando tres palabras al azar. Entrena a ordenar ideas en el tiempo y a darle vida a la voz.',
    build: () => { const ws = shuffle(PALABRAS).slice(0, 3); return { words: ws, ctxType: 'historia', takes: [{ title: 'Cuenta una historia', html: `<p class="hint">Usa estas tres palabras:</p>${chipList(ws)}<p class="hint">Inicio ("Había una vez…"), problema ("De repente…") y final ("Al final…").</p>`, seconds: 75, minSec: 25 }] }; },
    evaluate: ([r], b) => { if (!r.a.hasWords) return { score: 0, metric: { key: 'historia3', value: 0, label: '' }, lines: [noWords] }; const used = b.words.filter((w) => countStems(r.a, new Set([stem(w)])) > 0); const N = r.a.words.map((w) => norm(w.w)).join(' ');
      const marks = ['habia una vez', 'un dia', 'de repente', 'entonces', 'luego', 'despues', 'al final', 'finalmente', 'por fin', 'cuando'].filter((m) => N.includes(m)).length;
      return { score: clamp(used.length * 15 + Math.min(4, marks) * 8 + (r.a.pitch.sdSt >= 2.8 ? 15 : 0) + 8 - nFill(r.a) * 3), metric: { key: 'historia3', value: used.length, label: 'palabras usadas de 3' }, lines: [`Usaste ${used.length} de 3 palabras${used.length < 3 ? ` (faltó: ${b.words.filter((w) => !used.includes(w)).join(', ')})` : ''}.`, marks >= 3 ? 'La historia avanza con marcas de tiempo claras.' : 'Usa más marcas de tiempo ("un día", "de repente", "al final") para que se entienda el orden.', r.a.pitch.sdSt >= 2.8 ? 'Tu voz le dio vida a la historia.' : 'Cuenta con más emoción: sube y baja la voz en los momentos clave.'] }; },
  },
  vende: {
    name: 'Véndelo en 45 segundos', trains: 'Persuasión', min: 1, needsWords: true, mode: 'improvisado',
    desc: 'Te toca un objeto cualquiera y tienes que venderlo: engancha, di para qué le sirve a quien te escucha y termina pidiendo algo.',
    build: () => { const o = freshTopic('objeto'); return { topic: o, ctxType: 'venta', takes: [{ title: 'Véndelo', html: `<p class="topic">${esc(o)}</p><p class="hint">Gancho (una pregunta o un dato), un beneficio para "usted" o "ustedes" y un cierre que pida algo ("pídalo hoy", "pruébelo").</p>`, seconds: 45, minSec: 15 }] }; },
    evaluate: ([r]) => { if (!r.a.hasWords) return { score: 0, metric: { key: 'vende', value: 0, label: '' }, lines: [noWords] }; const L = LA(r, { type: 'venta' }); const hook = L.structure.hookTypes.length > 0; const you = L.audience.you + L.audience.we; const call = L.structure.closing.call;
      return { score: clamp((hook ? 30 : 0) + (you >= 2 ? 25 : you ? 12 : 0) + (call ? 30 : 0) + 15 - nFill(r.a) * 4), metric: { key: 'vende', value: (hook ? 1 : 0) + (you >= 2 ? 1 : 0) + (call ? 1 : 0), label: 'de 3 claves de venta' }, lines: [hook ? 'Abriste con gancho.' : 'Faltó un gancho al comienzo (una pregunta o un dato).', you >= 2 ? 'Le hablaste a tu cliente ("usted", "ustedes").' : 'Habla más de lo que gana quien te escucha ("usted va a…").', call ? 'Cerraste pidiendo algo: bien.' : 'Termina pidiendo algo concreto ("pruébelo hoy").'] }; },
  },
  rapidas: {
    name: 'Respuestas rápidas', trains: 'Responder bajo presión', min: 2.5, needsWords: true, mode: 'improvisado',
    desc: 'Cuatro preguntas de entrevista que el teléfono te dice en voz alta. Tienes 25 segundos para cada una: empieza rápido, responde al punto y cierra firme.',
    build: () => { const qs = []; for (let i = 0; i < 4; i++) qs.push(freshTopic('pregunta')); return { ctxType: 'entrevista', takes: qs.map((q, i) => ({ title: `Pregunta ${i + 1} de 4`, html: `<p class="topic">${esc(q)}</p>`, seconds: 25, minSec: 5, speakFirst: q })) }; },
    evaluate: (rs) => { const lat = rs.map((r) => (r.a.words.length ? r.a.words[0].s : 3)); const avg = lat.reduce((x, y) => x + y, 0) / lat.length; const nf = rs.reduce((x, r) => x + nFill(r.a), 0);
      const direct = rs.filter((r) => r.a.hasWords && r.a.words.length >= 8 && r.a.words[0].s < 2).length;
      return { score: clamp(100 - Math.max(0, avg - 1.2) * 15 - nf * 4 - (4 - direct) * 8), metric: { key: 'rapidas', value: +avg.toFixed(1), label: 's para empezar' }, lines: [`Empezaste a responder en ${avg.toFixed(1)} s en promedio${avg <= 1.5 ? ': rápido.' : '. Arranca con la respuesta directa y luego la explicas.'}`, `${direct} de 4 respuestas fueron directas y completas.`, `${nf} muletillas en total.`] }; },
  },
  ascensor: {
    name: 'Discurso de ascensor', trains: 'Concisión', min: 1, needsWords: true, mode: 'preparado',
    desc: 'Tienes 30 segundos, lo que dura un viaje en ascensor, para presentarte o presentar una idea: quién eres, qué propones y por qué importa.',
    build: () => { const t = pick(['Preséntate a alguien que te puede dar una beca', 'Presenta una idea para mejorar tu colegio', 'Preséntate en una entrevista de trabajo', 'Presenta un proyecto que te gustaría hacer', 'Convence a alguien de unirse a tu equipo', `Presenta ${freshTopic('objeto')} como un producto nuevo`]); return { topic: t, ctxType: 'venta', takes: [{ title: '30 segundos', html: `<p class="topic">${esc(t)}</p><p class="hint">Quién eres o qué es, qué propones, por qué importa y qué pides.</p>`, seconds: 30, minSec: 12 }] }; },
    evaluate: ([r], b) => { if (!r.a.hasWords) return { score: 0, metric: { key: 'ascensor', value: 0, label: '' }, lines: [noWords] }; const L = LA(r, { type: 'venta', topic: b.topic }); const why = (L.connTypes.causa || 0) + (L.connTypes.consecuencia || 0); const call = L.structure.closing.call; const fit = r.a.talkDur <= 32;
      return { score: clamp((fit ? 25 : 5) + (why ? 25 : 0) + (call ? 25 : 0) + 25 - nFill(r.a) * 5 - L.clarity.vague.length * 5), metric: { key: 'ascensor', value: Math.round(r.a.talkDur), label: 'segundos' }, lines: [fit ? `Cupo en ${Math.round(r.a.talkDur)} segundos.` : `Te pasaste: ${Math.round(r.a.talkDur)} segundos.`, why ? 'Dijiste por qué importa.' : 'Faltó decir por qué importa ("porque…").', call ? 'Terminaste pidiendo algo.' : 'Termina con lo que quieres que pase ("me encantaría…", "los invito…").'] }; },
  },
  sinconector: {
    name: 'Sin "entonces" ni "o sea"', trains: 'Muletillas de conexión', min: 1.5, needsWords: true, mode: 'improvisado',
    desc: 'Hablas un minuto sin las muletillas que se disfrazan de conector ("entonces", "o sea", "pues", "bueno") y usando al menos tres conectores de verdad.',
    build: () => ({ takes: [{ title: 'Conecta bien', html: `<p class="topic">${esc(freshTopic())}</p><p class="hint">Prohibido:</p>${chipList(['entonces', 'o sea', 'pues', 'bueno', 'y nada'])}<p class="hint">Usa en cambio: además, sin embargo, por eso, por ejemplo, en conclusión.</p>`, seconds: 60, minSec: 20 }] }),
    evaluate: ([r]) => { if (!r.a.hasWords) return { score: 0, metric: { key: 'sinconector', value: 0, label: '' }, lines: [noWords] }; const L = LA(r); const N = r.a.words.map((w) => norm(w.w)); let bad = 0; for (let i = 0; i < N.length; i++) { if (['entonces', 'pues', 'bueno'].includes(N[i])) bad++; if (N[i] === 'o' && N[i + 1] === 'sea') bad++; if (N[i] === 'y' && N[i + 1] === 'nada') bad++; }
      const good = new Set(L.connectors.filter((c) => !['entonces', 'pero', 'y'].includes(c.p)).map((c) => c.type)).size;
      return { score: clamp(100 - bad * 12 + Math.min(3, good) * 5 - 15 - nFill(r.a) * 3), metric: { key: 'sinconector', value: bad, label: 'muletillas de conexión' }, lines: [bad ? `Se te escaparon ${bad}.` : 'Ni una muletilla de conexión.', `Usaste ${good} tipos de conectores de verdad${good >= 3 ? ': meta cumplida.' : ' (la meta era 3).'}`] }; },
  },
};

// La sección de trabajo usa el mismo flujo de grabación e informe, pero no sale en la lista de Entrenar
Object.assign(EXERCISES, WORK);
export const dailyPlan = (weakKey) => {
  const map = { fluidez: 'minuto', pausas: 'pausas', ritmo: 'ritmo', tono: 'intenciones', volumen: 'proyeccion', estiradas: 'cambia' };
  return ['vocal', map[weakKey] || 'minuto', 'libre'];
};

// Lo que le tocó a la persona en la toma (temas o preguntas y palabras), con dónde dijo cada palabra, para mostrarlo en el informe
const unhtml = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
export function promptInfo(built, a, topic = '') {
  const topics = topic ? [topic] : built.takes.map((t) => { const m = /<p class="topic">([\s\S]*?)<\/p>/.exec(t.html || ''); return m ? unhtml(m[1]) : null; }).filter(Boolean);
  const last = built.takes[built.takes.length - 1]; const ws = last.words || (built.words || []).map((w) => ({ w }));
  const found = ws.length ? findPrompt(a, ws.map((x) => (typeof x === 'string' ? { w: x } : x))) : [];
  // Todo lo que la app mostró o dijo en cada parte (consignas, temas, preguntas, textos, partes con tiempo), para que el informe y el mensaje para Claude tengan el contexto exacto
  const takes = built.takes.map((t) => ({ title: t.title || '', seconds: t.seconds || 0, said: t.speakFirst || '', text: unhtml(t.karaoke ? t.karaoke.map((k) => k.w).join(' ') : t.html || '').replace(/\s*…\s*$/, '').slice(0, 700), prep: t.prep ? t.prep.map((x) => ({ k: x.k, hint: x.hint, at: x.at })) : null, intent: t.intent || null }));
  const extra = { banned: built.banned || null, sit: built.sit ? { s: built.sit.s, a: built.sit.a, b: built.sit.b } : null, target: built.target || null };
  return topics.length || found.length || takes.length ? { topics: [...new Set(topics)], words: found, takes, extra } : null;
}
