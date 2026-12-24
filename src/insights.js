// Hallazgos personalizados: todo lo que se puede decir de una toma, con el momento exacto para escucharlo y un ejercicio.
// Junta el análisis del sonido (a) y el del lenguaje (L), y lo ajusta al tipo de discurso.
import { TYPES, CONNECTORS, SYN } from './lexicon.js';
import { scores as voiceScores } from './score.js';

export const CATS = [
  { id: 'fluidez', name: 'Fluidez' }, { id: 'ritmo', name: 'Ritmo y pausas' }, { id: 'voz', name: 'Voz y entonación' },
  { id: 'claridad', name: 'Claridad' }, { id: 'vocabulario', name: 'Vocabulario' }, { id: 'estructura', name: 'Estructura' },
  { id: 'coherencia', name: 'Coherencia' }, { id: 'registro', name: 'Registro' }, { id: 'seguridad', name: 'Seguridad' }, { id: 'publico', name: 'Conexión con el público' },
];
export const DIMS = [
  { id: 'fluidez', name: 'Fluidez' }, { id: 'ritmo', name: 'Ritmo' }, { id: 'voz', name: 'Voz' }, { id: 'claridad', name: 'Claridad' },
  { id: 'vocabulario', name: 'Vocabulario' }, { id: 'estructura', name: 'Estructura' }, { id: 'coherencia', name: 'Coherencia' }, { id: 'registro', name: 'Registro' },
  { id: 'seguridad', name: 'Seguridad' }, { id: 'publico', name: 'Público' },
];

const clamp = (x) => Math.max(0, Math.min(100, Math.round(x)));
const lerp = (x, x0, y0, x1, y1) => clamp(y0 + ((x - x0) * (y1 - y0)) / (x1 - x0));
const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
export const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const q = (s) => `«${String(s).replace(/[.,;:?!¿¡]+$/g, '').replace(/^[¿¡]+/, '')}»`;
const uniqBy = (arr, k) => { const s = new Set(); return arr.filter((x) => { const v = k(x); if (s.has(v)) return false; s.add(v); return true; }); };
const top = (obj, n = 3) => Object.entries(obj).sort((x, y) => y[1] - x[1]).slice(0, n);

// ---------- puntajes por área ----------
export function dimensions(a, L, ctx = {}) {
  const M = ctx.mode || 'preparado';
  const T = modeType(TYPES[ctx.type] || TYPES.general, M); const v = voiceScores(a);
  const d = { fluidez: v.fluidez, ritmo: v.ritmo, voz: v.expresividad, proyeccion: v.proyeccion };
  // ritmo según el tipo de discurso
  const s = a.rate.sps; const [lo, hi] = T.spsRange;
  d.ritmo = s > hi ? lerp(s, hi, 100, hi + 1.5, 30) : s < lo && a.talkDur > 10 ? lerp(s, lo, 100, lo - 1.5, 30) : 100;
  if (a.rate.art > 7.2) d.ritmo = Math.min(d.ritmo, lerp(a.rate.art, 7.2, 100, 8.7, 40));
  if (a.flat && a.flat.length) d.voz = clamp(d.voz - Math.min(20, a.flat.reduce((x, f) => x + (f.t1 - f.t0), 0) / Math.max(1, a.talkDur) * 40));
  d.voz = clamp(d.voz * 0.75 + d.proyeccion * 0.25);
  if (M === 'leido' || !L || !L.ok) { d.seguridad = v.seguridad; const g = M === 'leido' ? (d.fluidez * 1.2 + d.ritmo * 1.2 + d.voz * 1.4 + d.seguridad * 0.8) / 4.6 : (d.fluidez + d.ritmo + d.voz) / 3; return { ...d, general: clamp(g), hasLang: false, mode: M }; }
  if (M === 'improvisado') d.fluidez = clamp(d.fluidez * 0.85 + 15);
  const per100 = (n) => (n * 100) / Math.max(1, L.nWords);
  const vagueN = L.clarity.vague.length, intensN = L.clarity.intens.length;
  d.claridad = clamp(100 - per100(vagueN) * 10 - Math.max(0, per100(intensN) - 2) * 8 - L.sentences.long.length * 8 - L.sentences.yChains.length * 6);
  const repNoKey = L.repeated.filter((r) => !r.isKey).length;
  d.vocabulario = clamp(lerp(L.vocab.mattr, 0.55, 30, 0.9, 100) - repNoKey * 7 - L.ngramRep.length * 8 - Math.min(15, L.closeRep.length * 3) + (L.vocab.freq ? lerp(L.vocab.richShare, 0.02, -10, 0.14, 10) - 0 : 0) + L.anaphora.length * 5 - (L.grammar || []).length * 8);
  const st = L.structure; const long = a.talkDur >= 25;
  let e = (T.wantsStructure ? 60 : 75) + (long ? 0 : 10) + (M === 'improvisado' ? 8 : 0);
  if (st.hookTypes.length) e += 15; if (st.weakOpen) e -= 12; if (st.startedWithFiller) e -= 5;
  if (st.closing.marker || st.closing.call) e += 15; else if (T.wantsClose && long) e -= 10;
  if (st.closing.weak) e -= 10; if (st.signposts.length) e += 8; if (st.examples.length) e += 6; if (T.wantsData && st.data.length) e += 5;
  d.estructura = clamp(e);
  const co = L.coherence;
  const sm = co.sem; const cu = L.connUse;
  if (sm) {
    const tp = co.topicGiven && sm.topicSim != null ? lerp(sm.topicSim, 0.12, 20, 0.42, 100) : 85;
    d.coherencia = clamp(tp * 0.4 + lerp(sm.flow, 0.08, 40, 0.38, 100) * 0.3 + Math.min(100, 55 + L.nConnTypes * 9) * 0.3 - sm.off.length * 10 - sm.forced.length * 10 - Math.max(0, sm.jumps.length - 1) * 6 - cu.pairs.length * 6 - (cu.tic ? 8 : 0) - (cu.badOpener ? 5 : 0));
  } else d.coherencia = clamp(co.cohesion * 55 + (co.topicCoverage == null ? 35 : 35 * Math.min(1, co.topicCoverage * 1.5)) + Math.min(10, L.nConnTypes * 3) - co.drift.length * 12 - Math.max(0, co.jumps.length - 1) * 5 - cu.pairs.length * 6 - (cu.tic ? 8 : 0));
  const r = L.register; const dist = r.score < r.want[0] ? r.want[0] - r.score : r.score > r.want[1] ? r.score - r.want[1] : 0;
  d.registro = clamp(100 - dist * 2.2 - r.vulgar.length * 25);
  d.seguridad = clamp(v.seguridad - per100(L.clarity.hedges.length) * 7 - L.clarity.apologies.length * 12);
  const aud = L.audience; const youWe = per100(aud.you + aud.we);
  d.publico = clamp((T.wantsAudience ? 45 : 60) + aud.invites.length * 14 + aud.questions.length * 10 + youWe * 5 - (aud.me > 2 * (aud.you + aud.we) + 4 ? 12 : 0));
  // general: pesos según el tipo
  const w = { fluidez: 1.2, ritmo: 1, voz: 1, claridad: 1, vocabulario: 0.9, estructura: (T.wantsStructure ? 1 : 0.4) * (M === 'improvisado' ? 0.6 : M === 'preparado' ? 1.2 : 1), coherencia: 1, registro: 0.7, seguridad: 1, publico: T.wantsAudience ? 0.9 : 0.3 };
  let tot = 0, wt = 0; for (const [k, x] of Object.entries(w)) { tot += d[k] * x; wt += x; }
  return { ...d, general: clamp(tot / wt), hasLang: true, mode: M };
}
// Lo que se espera cambia según cómo se preparó lo que dices
function modeType(T, M) {
  if (M === 'improvisado') return { ...T, wantsHook: false, wantsData: false, wantsStory: false };
  if (M === 'preparado') return { ...T, wantsHook: T.wantsHook || T.wantsStructure, wantsClose: T.wantsClose || T.wantsStructure };
  return T;
}

// ---------- hallazgos ----------
export function insights(a, L, ctx = {}) {
  const M = ctx.mode || 'preparado';
  const T = modeType(TYPES[ctx.type] || TYPES.general, M); const F = []; const lang = L && L.ok && M !== 'leido';
  const add = (cat, kind, w, title, text, extra = {}) => F.push({ cat, kind, w, title, text, moments: [], ...extra });
  const fm = (f) => ({ t0: f.t, t1: f.end, label: f.label });
  const fill = a.fillers.filter((f) => f.kind !== 'estirada' && f.kind !== 'repeticion');
  const minutes = Math.max(0.25, a.talkDur / 60);

  // ===== FLUIDEZ =====
  if (fill.length) {
    const by = {}; fill.forEach((f) => { by[f.label] = (by[f.label] || 0) + 1; });
    const [main, n] = top(by, 1)[0];
    const pm = fill.length / minutes;
    // ¿dónde aparecen? al empezar una idea (tras una pausa) o en medio
    const atStart = fill.filter((f) => a.pauses.some((p) => Math.abs(p.at + p.len - f.t) < 0.35) || f.t - (a.segs.find((g) => g[0] <= f.t + 0.05 && g[1] >= f.t) || [f.t])[0] < 0.25).length;
    const where = atStart / fill.length >= 0.6 ? 'Casi todas aparecen al arrancar una idea: es el momento en que tu mente busca la siguiente frase. Antes de empezar cada idea, respira y deja un segundo de silencio.' : 'Aparecen en medio de las frases, mientras buscas la palabra. Cuando sientas que viene, cierra la boca un instante: el silencio no se nota tanto como el "eh".';
    add('fluidez', 'mejorar', 40 + pm * 6, `${pl(fill.length, 'muletilla', 'muletillas')} (${pm.toFixed(1)} por minuto)`, `Tu muletilla principal es ${q(main)} (${n}). ${top(by, 4).slice(1).map(([l, c]) => `${q(l)} ${c}`).join(', ')}${Object.keys(by).length > 1 ? '. ' : ''}${where}`, { moments: fill.map(fm), ex: by['eh/mmm'] >= n ? 'minuto' : 'cambia' });
    // ¿se concentran en una parte?
    if (fill.length >= 4) {
      const third = a.dur / 3; const parts = [0, 1, 2].map((k) => fill.filter((f) => f.t >= k * third && f.t < (k + 1) * third).length);
      const mx = Math.max(...parts); const k = parts.indexOf(mx);
      if (mx / fill.length >= 0.6) add('fluidez', 'idea', 18, `Las muletillas se juntan ${['al principio', 'en la mitad', 'al final'][k]}`, ['Es el arranque, cuando los nervios pesan más. Llevar las dos primeras frases muy claras en la cabeza ayuda mucho.', 'Probablemente es donde menos tenías preparada la idea. Ese tramo es el que más conviene ensayar.', 'Suele pasar cuando no se sabe cómo cerrar. Prepara tu última frase antes de empezar.'][k], { moments: fill.filter((f) => f.t >= k * third && f.t < (k + 1) * third).map(fm), ex: k === 2 ? 'cierre' : k === 0 ? 'apertura' : 'cambia' });
    }
    if (M === 'improvisado' && pm < 3) { const f = F[F.length - 1]; if (f && f.cat === 'fluidez') { f.kind = 'idea'; f.w = 20; f.text = `Para estar improvisando es poco: vas bien. ${f.text}`; } }
    if (M === 'leido') { const f = F.find((x) => x.cat === 'fluidez' && /muletilla/.test(x.title)); if (f) f.text = `Leyendo no deberían salir: ${f.text} Lee una frase con los ojos antes de decirla, así no te adelantas.`; }
  } else if (a.talkDur > 15) add('fluidez', 'fuerte', 60, M === 'improvisado' ? 'Cero muletillas, y sin preparar' : 'Cero muletillas', `Hablaste ${Math.round(a.talkDur)} segundos sin "eh", "o sea" ni "este". Eso suena preparado y seguro.`);
  const str = a.fillers.filter((f) => f.kind === 'estirada');
  if (str.length >= 2) add('fluidez', 'mejorar', 18 + str.length * 4, `Estiraste ${pl(str.length, 'sílaba', 'sílabas')} mientras pensabas`, 'Alargar una sílaba ("queeee", "yyyy") es una muletilla disfrazada: llena el silencio igual que un "eh". Termina la palabra y haz la pausa después.', { moments: str.map(fm), ex: 'cambia' });
  const reps = a.fillers.filter((f) => f.kind === 'repeticion');
  if (reps.length >= 1) add('fluidez', 'mejorar', 14 + reps.length * 5, `Repetiste ${pl(reps.length, 'palabra seguida', 'palabras seguidas')}`, 'Decir dos veces la misma palabra ("que que", "el el") pasa cuando la boca va más rápido que la idea. Bajar un poco la velocidad lo reduce.', { moments: reps.map(fm), ex: 'ritmo' });

  // ===== RITMO Y PAUSAS =====
  const s = a.rate.sps; const [lo, hi] = T.spsRange;
  if (s > hi) add('ritmo', 'mejorar', 30 + (s - hi) * 25, `Vas rápido para ${T.as}: ${s.toFixed(1)} sílabas por segundo`, `Lo cómodo de escuchar aquí es entre ${lo} y ${hi}${a.rate.wpm ? ` (tú: ${a.rate.wpm} palabras por minuto)` : ''}. Hablar rápido se oye nervioso y hace que se pierdan las ideas importantes.`, { ex: 'ritmo', moments: (a.paceLine || []).filter((p) => p[1] > hi + 0.6).slice(0, 6).map((p) => ({ t0: p[0] - 2, t1: p[0] + 2, label: `${p[1].toFixed(1)} síl/s` })) });
  else if (s < lo && a.talkDur > 10) add('ritmo', 'mejorar', 25 + (lo - s) * 20, `Vas lento: ${s.toFixed(1)} sílabas por segundo`, `Para ${T.as} lo cómodo es entre ${lo} y ${hi}. Mira si el tiempo se va en pausas largas o en hablar despacio; un poco más de agilidad mantiene la atención.`, { ex: 'ritmo' });
  else if (a.talkDur > 10) add('ritmo', 'fuerte', 25, `Velocidad cómoda (${s.toFixed(1)} sílabas por segundo)`, `Está dentro de lo ideal para ${T.as} (${lo} a ${hi}).`);
  if (a.thirds && a.thirds[0].sps > 1 && a.talkDur > 20) {
    const r = a.thirds[2].sps / a.thirds[0].sps;
    if (r > 1.18) add('ritmo', 'mejorar', 22, 'Te aceleras hacia el final', `Empezaste a ${a.thirds[0].sps.toFixed(1)} y terminaste a ${a.thirds[2].sps.toFixed(1)} sílabas por segundo. El final es lo que más se recuerda: ahí conviene ir más despacio, no más rápido.`, { ex: 'cierre', moments: [{ t0: a.dur * 0.66, t1: a.dur, label: 'último tercio' }] });
    else if (r < 0.82) add('ritmo', 'idea', 12, 'Vas perdiendo velocidad', `Empezaste a ${a.thirds[0].sps.toFixed(1)} y terminaste a ${a.thirds[2].sps.toFixed(1)} sílabas por segundo. Si es a propósito para cerrar, bien; si es cansancio o falta de ideas, prepara mejor la parte final.`);
  }
  const pl3 = (a.paceLine || []).map((p) => p[2]);
  if (pl3.length >= 6) { const m = pl3.reduce((x, y) => x + y, 0) / pl3.length; const sd = Math.sqrt(pl3.reduce((x, y) => x + (y - m) ** 2, 0) / pl3.length);
    if (sd < 0.35) add('ritmo', 'mejorar', 16, 'El mismo ritmo todo el tiempo', 'Tu velocidad casi no cambia. Los buenos oradores frenan en lo importante y aceleran en lo secundario: ese contraste mantiene despierto al público.', { ex: 'clave' });
    else if (sd > 0.7 && s <= hi) add('ritmo', 'fuerte', 12, 'Cambias de ritmo', 'Tu velocidad sube y baja a lo largo de la toma. Eso le da vida a lo que dices.'); }
  const mid = a.pauses.filter((p) => p.kind === 'a mitad de frase'); const duda = a.pauses.filter((p) => p.kind === 'de duda');
  const pm = (p) => ({ t0: p.at - 1.2, t1: p.at + p.len + 0.4, label: `tras "${p.after.replace(/[.,;:?!]/g, '')}"` });
  if (mid.length >= (M === 'improvisado' ? 3 : 2)) add('ritmo', M === 'improvisado' && mid.length / minutes < 12 ? 'idea' : 'mejorar', (20 + mid.length * 4) * (M === 'improvisado' ? 0.6 : 1), `${pl(mid.length, 'pausa', 'pausas')} a mitad de frase`, `Cortaste la frase en medio, por ejemplo después de ${q(mid[0].after)}${mid[1] ? ` y de ${q(mid[1].after)}` : ''}. Una pausa ahí suena a duda; la misma pausa al terminar la idea suena a seguridad.`, { moments: mid.map(pm), ex: 'pausas' });
  if (duda.length >= 2) add('ritmo', 'mejorar', 16 + duda.length * 3, `${pl(duda.length, 'pausa de duda', 'pausas de duda')}`, 'Son silencios pegados a una muletilla: te detuviste a pensar y lo llenaste. Si pausas, pausa en silencio.', { moments: duda.map(pm), ex: 'cambia' });
  const good = a.pauses.filter((p) => p.kind === 'entre ideas');
  if (good.length >= 2 && good.length >= mid.length * 2) add('ritmo', 'fuerte', 18, 'Pausas en su lugar', `${pl(good.length, 'pausa cae', 'pausas caen')} al terminar una idea. Eso ordena lo que dices y le da tiempo al público de entender.`, { moments: good.slice(0, 5).map(pm) });
  if (a.talkDur > 25 && a.pauses.length / minutes < 4) add('ritmo', 'mejorar', 20, 'Casi no haces pausas', `Solo ${pl(a.pauses.length, 'pausa', 'pausas')} en ${Math.round(a.talkDur)} segundos. Sin pausas el público no alcanza a procesar, y tú no alcanzas a respirar. Prueba una pausa al final de cada idea.`, { ex: 'pausas' });
  const longP = a.pauses.filter((p) => p.len >= 2);
  if (longP.length) add('ritmo', 'idea', 14 + longP.length * 4, `${pl(longP.length, 'silencio largo', 'silencios largos')} (más de 2 s)`, 'Puede ser una pausa dramática a propósito o un momento en blanco. Escúchalos: si fue en blanco, ese es el punto que más conviene preparar.', { moments: longP.map(pm) });
  if (a.words.length && a.words[0].s > 2.5) add('ritmo', 'idea', 10, `Tardaste ${a.words[0].s.toFixed(1)} s en empezar`, 'Empezar rápido y con una primera frase firme da buena impresión. Ten tu primera frase lista antes de grabar.', { ex: 'apertura', moments: [{ t0: 0, t1: a.words[0].s + 1, label: 'inicio' }] });

  // ===== VOZ =====
  const sents = a.sentences || [];
  const rising = sents.filter((x) => !x.question && x.fin != null && x.fin > 1.5);
  const falling = sents.filter((x) => !x.question && x.fin != null && x.fin < -1);
  if (a.pitch.sdSt < 2.2 && a.talkDur > 8) add('voz', 'mejorar', 26 + (2.2 - a.pitch.sdSt) * 20, `Tono plano (${a.pitch.sdSt.toFixed(1)} semitonos de variación)`, `${T.wantsExpressive ? 'En un discurso así, la emoción se transmite con la voz. ' : ''}Lo vivo suele estar por encima de 2,8. Sube el tono en la palabra que más importa de cada frase y bájalo al cerrar.`, { ex: 'clave', moments: (a.flat || []).map((f) => ({ t0: f.t0, t1: f.t1, label: 'tramo plano' })) });
  else if (a.pitch.sdSt >= 3) add('voz', 'fuerte', 22, 'Voz expresiva', `Tu tono varía ${a.pitch.sdSt.toFixed(1)} semitonos: suena vivo y no monótono.`);
  if (a.flat && a.flat.length && a.pitch.sdSt >= 2.2) add('voz', 'mejorar', 14 + a.flat.length * 4, `${pl(a.flat.length, 'tramo', 'tramos')} con la voz plana`, 'En general tu voz varía, pero en estos momentos se quedó en una sola nota. Suele pasar cuando se recita algo de memoria.', { moments: a.flat.map((f) => ({ t0: f.t0, t1: f.t1, label: 'tramo plano' })), ex: 'intenciones' });
  if (rising.length >= 2 && rising.length / Math.max(1, rising.length + falling.length) >= 0.34) add('voz', 'mejorar', 24 + rising.length * 4, `${pl(rising.length, 'afirmación termina', 'afirmaciones terminan')} subiendo`, 'Al subir el tono al final, una afirmación suena a pregunta y a duda. Baja el tono en la última palabra cuando estás seguro de lo que dices.', { moments: rising.map((x) => ({ t0: Math.max(x.t0, x.t1 - 2.5), t1: x.t1 + 0.2, label: x.text.split(' ').slice(-4).join(' ') })), ex: 'intenciones' });
  else if (falling.length >= 2) add('voz', 'fuerte', 14, 'Cierras las frases con firmeza', `${pl(falling.length, 'frase baja', 'frases bajan')} el tono al final, como hace quien está seguro.`);
  const drops = sents.filter((x) => x.drop != null && x.drop < -6);
  if (drops.length >= 2 || a.loud.dropAvg < -4) add('voz', 'mejorar', 20 + drops.length * 3, 'Se te apaga la voz al final de las frases', `${drops.length >= 2 ? `En ${pl(drops.length, 'frase', 'frases')} la última palabra salió mucho más baja que el resto.` : `En promedio, la última palabra de cada frase baja ${Math.abs(a.loud.dropAvg).toFixed(0)} dB.`} Justo ahí suele estar lo importante: sostén el aire hasta el final.`, { moments: drops.map((x) => ({ t0: Math.max(x.t0, x.t1 - 2), t1: x.t1 + 0.2, label: x.text.split(' ').slice(-3).join(' ') })), ex: 'proyeccion' });
  if (a.thirds && a.thirds[0].db != null && a.thirds[2].db != null && a.thirds[0].db - a.thirds[2].db > 4) add('voz', 'mejorar', 16, 'Te vas apagando', `El último tercio sonó ${Math.round(a.thirds[0].db - a.thirds[2].db)} dB más bajo que el primero. Mantén la energía hasta el cierre.`, { ex: 'proyeccion', moments: [{ t0: a.dur * 0.66, t1: a.dur, label: 'último tercio' }] });
  if (a.snr < 15) add('voz', 'idea', 30, 'Mucho ruido de fondo', 'La grabación tiene bastante ruido. Eso puede hacer que algunas medidas fallen. Graba en un lugar más silencioso o con el celular más cerca.');

  if (M === 'leido') {
    const commas = (a.sentences || []).length; const pz = a.pauses.length;
    if (a.talkDur > 15 && pz < Math.max(2, commas * 0.6)) add('ritmo', 'mejorar', 22, 'Lees de corrido', 'Respeta los puntos y las comas con una pausa: leer sin respirar hace que el texto se oiga apurado y cueste entenderlo.', { ex: 'pausas' });
    if (a.pitch.sdSt < 2.4) add('voz', 'idea', 14, 'Lee como si lo estuvieras contando', 'Al leer, la voz tiende a quedarse en una nota. Marca con la voz la palabra importante de cada frase, como si se la contaras a alguien.', { ex: 'clave' });
  }
  if (!lang) return finish(F);
  const per100 = (n) => (n * 100) / Math.max(1, L.nWords);
  const mo = (x) => ({ t0: x.t0, t1: x.t1, label: x.label });

  // ===== CLARIDAD =====
  const vg = L.clarity.vague;
  if (vg.length >= 2) add('claridad', 'mejorar', 18 + vg.length * 5, `${pl(vg.length, 'palabra vaga', 'palabras vagas')}`, `${uniqBy(vg, (x) => x.p).slice(0, 4).map((x) => q(x.label)).join(', ')} no le dicen al público nada concreto. Cambia cada una por lo que de verdad es: en vez de "una cosa", di "un hábito", "una herramienta", "un error".`, { moments: vg.map(mo), ex: 'precision' });
  const iMain = top(L.clarity.intensCount, 1)[0];
  if (iMain && iMain[1] >= 3) add('claridad', 'mejorar', 14 + iMain[1] * 4, `Abusas de ${q(iMain[0])} (${iMain[1]} veces)`, `Los intensificadores se gastan: si todo es "${iMain[0]} importante", nada lo es. Usa una palabra más precisa: en vez de "muy grande", "enorme"; en vez de "muy importante", "clave".`, { moments: L.clarity.intens.filter((x) => x.p === iMain[0]).map(mo), ex: 'precision' });
  if (L.sentences.long.length) add('claridad', 'mejorar', 16 + L.sentences.long.length * 5, `${pl(L.sentences.long.length, 'frase demasiado larga', 'frases demasiado largas')}`, `Hubo frases de más de 30 palabras sin un respiro claro (la más larga: ${Math.max(...L.sentences.long.map((x) => x.len))}). Al oído se pierde el hilo. Corta en dos: una idea, un punto.`, { moments: L.sentences.long.map(mo), ex: 'concision' });
  if (L.sentences.yChains.length) add('claridad', 'mejorar', 14 + L.sentences.yChains.length * 4, 'Frases encadenadas con "y… y… y…"', 'Unir todo con "y" hace que las ideas se vean del mismo tamaño. Cambia algunos "y" por un punto o por un conector que diga la relación ("por eso", "sin embargo", "además").', { moments: L.sentences.yChains.map(mo), ex: 'conectores' });
  if (vg.length <= 1 && !L.sentences.long.length && (!iMain || iMain[1] < 3) && L.nWords > 40) add('claridad', 'fuerte', 16, 'Hablas claro y concreto', 'Casi no usaste palabras vagas ni frases interminables.');

  // ===== VOCABULARIO =====
  const mt = L.vocab.mattr;
  if (L.nContent >= 25) {
    if (mt < 0.7) add('vocabulario', 'mejorar', 22 + (0.7 - mt) * 60, `Poca variedad de palabras (${Math.round(mt * 100)} %)`, 'De cada 25 palabras con significado, una buena parte se repite. Variar el vocabulario hace que suenes más preparado y que no canse.', { ex: 'sinonimos' });
    else if (mt >= 0.85) add('vocabulario', 'fuerte', 16, `Vocabulario variado (${Math.round(mt * 100)} %)`, 'Casi no repites palabras con significado. Eso hace que tu discurso suene rico.');
  }
  for (const r of L.repeated.slice(0, 4)) {
    const syn = r.syn && r.syn.length ? ` Alternativas: ${r.syn.slice(0, 4).join(', ')}.` : '';
    if (r.isKey) add('vocabulario', 'idea', 8 + r.count, `${q(r.form)} ${r.count} veces: es tu palabra clave`, `Está bien repetir la palabra central${r.count >= 5 ? ', pero tantas veces cansa' : ''}. Alterna con un sinónimo o con "esto", "esta idea".${syn}`, { moments: r.moments.map(mo), ex: 'sinonimos' });
    else add('vocabulario', 'mejorar', 14 + r.count * 4, `Repetiste ${q(r.form)} ${r.count} veces`, `No es tu tema central, así que se nota como muletilla de contenido.${syn || ' Busca otra forma de decirlo o quítala donde no hace falta.'}`, { moments: r.moments.map(mo), ex: 'sinonimos' });
  }
  const cr = L.closeRep.filter((c) => !L.repeated.slice(0, 4).some((r) => r.st === c.st));
  if (cr.length >= 2) add('vocabulario', 'mejorar', 10 + cr.length * 3, `${pl(cr.length, 'palabra repetida', 'palabras repetidas')} muy seguido`, `Por ejemplo ${uniqBy(cr, (c) => c.st).slice(0, 3).map((c) => q(c.form)).join(', ')}: la misma palabra a pocas palabras de distancia se oye pobre. Usa un sinónimo o un pronombre.`, { moments: cr.flatMap((c) => c.moments).map(mo), ex: 'sinonimos' });
  if (L.ngramRep.length) add('vocabulario', 'mejorar', 14 + L.ngramRep.length * 5, `Repetiste ${pl(L.ngramRep.length, 'una frase entera', 'frases enteras')}`, `${q(L.ngramRep[0].phrase)} aparece dos veces. Repetir una frase solo funciona si es tu mensaje central y lo haces a propósito; si no, suena a que te quedaste sin ideas.`, { moments: L.ngramRep.flatMap((g) => [g.first, g.again]).map(mo), ex: 'concision' });
  if (L.vocab.freq && L.vocab.rich.length >= 2) add('vocabulario', 'fuerte', 10 + Math.min(10, L.vocab.rich.length * 2), `Palabras precisas: ${L.vocab.rich.slice(0, 5).map((x) => x.w.toLowerCase()).join(', ')}`, 'Son palabras poco comunes que dicen exactamente lo que quieres. Le dan nivel a tu discurso.', { moments: L.vocab.rich.slice(0, 8).map(mo) });
  else if (L.vocab.freq && L.nContent >= 30 && L.vocab.richShare < 0.04) add('vocabulario', 'mejorar', 14, 'Vocabulario muy cotidiano', 'Casi todas tus palabras son de las más comunes del idioma. Elige dos o tres palabras más precisas para tus ideas clave antes de hablar.', { ex: 'precision' });
  for (const x of L.anaphora) add('vocabulario', 'fuerte', 14, `Recurso retórico: repetiste ${q(x.phrase)} ${x.count} veces a propósito`, 'Empezar varias frases igual (anáfora) crea ritmo y hace que el mensaje se recuerde. Es de lo que usan los grandes oradores.', { moments: x.moments.map(mo) });

  // ===== ESTRUCTURA =====
  const st = L.structure; const long = a.talkDur >= 25;
  if (st.weakOpen || st.startedWithFiller) add('estructura', 'mejorar', 22, `Empezaste con ${q(st.startedWithFiller ? 'eh' : st.weakOpen)}`, `Los primeros segundos deciden si te escuchan. ${T.wantsHook ? 'En este tipo de discurso conviene abrir con una pregunta, un dato o una historia corta.' : 'Arranca directo con tu idea principal.'}`, { moments: st.firstSentence ? [mo(st.firstSentence)] : [], ex: 'apertura' });
  if (st.hookTypes.length) add('estructura', 'fuerte', 20, `Buen comienzo: abriste con ${st.hookTypes.map((h) => ({ pregunta: 'una pregunta', dato: 'un dato', historia: 'una historia', imagen: 'una imagen', cita: 'una cita' })[h]).join(' y ')}`, 'Un buen gancho al inicio despierta la atención antes de entrar al tema.', { moments: st.firstSentence ? [mo(st.firstSentence)] : [] });
  else if (T.wantsHook && long && !st.weakOpen) add('estructura', 'mejorar', 16, 'Sin gancho al inicio', 'Entraste directo al tema. Para este tipo de discurso, abrir con una pregunta al público, un dato que sorprenda o una historia corta engancha mucho más.', { moments: st.firstSentence ? [mo(st.firstSentence)] : [], ex: 'apertura' });
  const cl = st.closing;
  if (cl.weak) add('estructura', 'mejorar', 22, `Cerraste con ${q(cl.weak)}`, 'Ese final le quita fuerza a todo lo anterior. Termina con tu idea central en una frase, o con una invitación a hacer algo.', { moments: st.lastSentence ? [mo(st.lastSentence)] : [], ex: 'cierre' });
  else if (cl.marker || cl.call) add('estructura', 'fuerte', 18, cl.call ? 'Cierre con invitación a actuar' : 'Cierre claro', cl.call ? 'Terminaste pidiéndole algo al público. Eso hace que el mensaje se quede.' : 'Avisaste que terminabas y resumiste. El público sabe que llegaste al final.', { moments: st.lastSentence ? [mo(st.lastSentence)] : [] });
  else if (T.wantsClose && long) add('estructura', 'mejorar', 18, 'El final llega de golpe', `${T.wantsCall ? 'Termina pidiendo algo concreto ("los invito a…").' : 'Anuncia el cierre ("para terminar…") y repite tu idea central en una frase.'} Así el público siente que terminaste, no que te cortaron.`, { moments: st.lastSentence ? [mo(st.lastSentence)] : [], ex: 'cierre' });
  if (st.signposts.length >= 2) add('estructura', 'fuerte', 14, 'Ordenas tus ideas en voz alta', `Usaste ${st.signposts.map((x) => q(x.label)).slice(0, 3).join(', ')}: el público sabe en qué parte vas.`, { moments: st.signposts.map(mo) });
  else if (T.wantsStructure && a.talkDur > 45) add('estructura', 'mejorar', 14, 'No se notan las partes', 'En una intervención de más de 45 segundos ayuda decir en qué parte vas: "primero…", "lo segundo…", "para terminar…".', { ex: 'conectores' });
  if (st.examples.length) add('estructura', 'fuerte', 12, 'Diste ejemplos', `${q(st.examples[0].label)}: los ejemplos vuelven concreta una idea abstracta.`, { moments: st.examples.map(mo) });
  else if (a.talkDur > 40 && ['exposicion', 'venta', 'debate', 'general'].includes(L.type)) add('estructura', 'idea', 12, 'Sin ejemplos', 'Una idea con un ejemplo se entiende y se recuerda mucho más. Agrega uno: "por ejemplo, cuando…".', { ex: 'prep' });
  if (T.wantsData) { if (st.data.length) add('estructura', 'fuerte', 10, 'Usaste datos o cifras', 'Los números dan credibilidad.', { moments: st.data.slice(0, 5).map(mo) }); else if (long) add('estructura', 'idea', 12, 'Sin datos', 'En este tipo de discurso, un dato concreto (una cifra, un porcentaje, un resultado) le da mucha credibilidad a lo que dices.'); }
  if (T.wantsStory) { if (st.story.length) add('estructura', 'fuerte', 12, 'Contaste una experiencia', 'Las historias personales conectan más que cualquier argumento.', { moments: st.story.map(mo) }); else if (long) add('estructura', 'idea', 12, 'Falta una historia', 'Una anécdota corta ("recuerdo cuando…") hace que el público se identifique contigo.'); }

  if (M === 'improvisado') {
    const first = a.words[0] ? a.words[0].s : 9;
    if (first <= 1.3) add('estructura', 'fuerte', 14, 'Arrancaste sin dudar', `Empezaste a hablar a los ${first.toFixed(1)} s: improvisando, eso es lo más difícil.`);
    const blank = a.pauses.filter((p) => p.len >= 2.4 && p.kind !== 'entre ideas');
    if (blank.length) add('fluidez', 'mejorar', 18 + blank.length * 6, `Te quedaste en blanco ${blank.length === 1 ? 'una vez' : `${blank.length} veces`}`, 'Cuando no sepas qué decir, no te detengas: repite tu idea principal con otras palabras, da un ejemplo o di qué significa eso para ti. Así ganas tiempo sin que se note.', { moments: blank.map((p) => ({ t0: p.at - 1.5, t1: p.at + p.len + 0.5, label: 'silencio' })), ex: 'prep' });
    const ct2 = L.connTypes; const opin = L.clarity.hedges.length > 0 || /\b(creo|pienso|considero|opino|para mi)\b/.test(L.structure.firstSentence ? L.structure.firstSentence.label.toLowerCase() : '');
    const parts = { idea: opin || L.keywords.length >= 2, razon: !!(ct2.causa || ct2.consecuencia), ejemplo: !!(ct2.ejemplo || L.structure.story.length || L.structure.examples.length), cierre: !!(L.structure.closing.marker || L.structure.closing.call || ct2.conclusion) };
    const have = Object.values(parts).filter(Boolean).length;
    if (have >= 3 && a.talkDur > 25) add('estructura', 'fuerte', 18, 'Improvisaste con estructura', `Se oye ${['idea', 'razón', 'ejemplo', 'cierre'].filter((k, i) => Object.values(parts)[i]).join(', ')}: así se improvisa bien.`);
    else if (a.talkDur > 20) add('estructura', 'mejorar', 20, 'Improvisa con un esqueleto', `Te faltó ${Object.entries(parts).filter(([, v]) => !v).map(([k]) => ({ idea: 'una idea clara al inicio', razon: 'una razón ("porque…")', ejemplo: 'un ejemplo', cierre: 'un cierre que vuelva a la idea' })[k]).join(', ')}. Al improvisar, usa siempre el mismo esqueleto: mi idea es…, porque…, por ejemplo…, por eso…`, { ex: 'prep' });
  }

  // ===== COHERENCIA =====
  const co = L.coherence;
  if (L.keywords.length >= 2) add('coherencia', 'idea', 6, `Tu idea gira en torno a: ${L.keywords.slice(0, 4).map((k) => k.form).join(', ')}`, 'Son las palabras con significado que más usaste y que aparecen a lo largo de toda la toma. Si no son lo que querías transmitir, tu mensaje se desvió.');
  const sm = co.sem;
  if (sm) {
    if (co.topicGiven && sm.topicLevel === 'bajo') add('coherencia', 'mejorar', 38, `Te alejaste de tu tema: "${co.topic}"`, 'Por el sentido de lo que dijiste, casi no tiene relación con el tema que tenías. Antes de hablar, piensa en una sola frase qué quieres decir sobre ese tema y vuelve a ella cada vez que te desvíes.', { ex: 'coherencia', moments: sm.off.map(mo) });
    else if (co.topicGiven && sm.topicLevel === 'medio') add('coherencia', 'idea', 16, 'Tocaste tu tema solo en parte', `Lo que dijiste tiene que ver con "${co.topic}", pero no siempre va al centro. Nombra el tema al principio y conecta cada idea con él.`, { ex: 'coherencia', moments: sm.off.map(mo) });
    else if (co.topicGiven && sm.topicLevel === 'alto' && !sm.off.length) add('coherencia', 'fuerte', 18, 'Te mantuviste en el tema', `Todo lo que dijiste gira alrededor de "${co.topic}".`);
    if (sm.off.length && !(co.topicGiven && sm.topicLevel === 'bajo')) add('coherencia', 'mejorar', 22 + sm.off.length * 6, `${pl(sm.off.length, 'momento se aleja', 'momentos se alejan')} ${co.topicGiven ? 'del tema' : 'de tu idea central'}`, `Por su sentido, ${sm.off.length === 1 ? 'este tramo no tiene que ver' : 'estos tramos no tienen que ver'} con ${co.topicGiven ? 'tu tema' : 'lo demás que dijiste'}: ${q(sm.off[0].label)}. Escúchalo: si no aporta a tu mensaje, quítalo; si aporta, di cómo se relaciona ("esto tiene que ver con… porque…").`, { moments: sm.off.map(mo), ex: 'coherencia' });
    if (sm.forced.length) add('coherencia', 'mejorar', 26 + sm.forced.length * 5, `${pl(sm.forced.length, 'conector que no une', 'conectores que no unen')} lo que dices`, `Dijiste ${q(sm.forced[0].conn)}, pero la idea anterior no ${({ consecuencia: 'lleva a esa conclusión', causa: 'se explica con eso', contraste: 'se opone a lo que sigue' })[sm.forced[0].type]}. Un conector promete una relación: si no está, el público se pierde. Usa el que diga la relación real o cambia el orden de las ideas.`, { moments: sm.forced.map(mo), ex: 'conectores' });
    if (sm.jumps.length >= 2) add('coherencia', 'mejorar', 16 + sm.jumps.length * 4, `${pl(sm.jumps.length, 'salto brusco', 'saltos bruscos')} entre ideas`, 'Pasaste a una idea que no se relaciona con la anterior y no lo anunciaste. Anuncia el cambio ("ahora, otro punto…", "pasando a…") o di cómo se conectan.', { moments: sm.jumps.map(mo), ex: 'conectores' });
    else if (sm.flow >= 0.32 && !sm.off.length && (sm.units || []).length >= 4) add('coherencia', 'fuerte', 14, 'Cada idea sigue a la anterior', 'Tus ideas se relacionan entre sí de principio a fin: el discurso tiene un hilo.');
  } else if (co.topicGiven) {
    if (co.topicHits === 0) add('coherencia', 'mejorar', 26, `No nombraste tu tema: "${co.topic}"`, 'No aparece ninguna palabra de tu tema. Puede que lo hayas dicho con otras palabras o que te hayas ido por otro lado; escucha tu toma para saberlo.', { ex: 'coherencia' });
    else if (co.topicCoverage >= 0.66) add('coherencia', 'fuerte', 12, 'Tu tema aparece de principio a fin', `Lo nombras en ${Math.round(co.topicCoverage * 100)} % de los tramos.`);
    else if (co.topicCoverage < 0.34) add('coherencia', 'idea', 12, 'Nombras tu tema muy poco', 'Lo mencionas en una sola parte. Volver a él de vez en cuando ayuda a que el público no se pierda.', { ex: 'coherencia' });
  }
  if (!sm && co.jumps.length >= 2 && co.cohesion < 0.65) add('coherencia', 'mejorar', 16 + co.jumps.length * 3, `${pl(co.jumps.length, 'salto', 'saltos')} entre ideas sin conexión`, 'Pasaste de una idea a otra sin decir cómo se relacionan. Un conector ("por eso", "además", "sin embargo") o retomar una palabra de la frase anterior hace que el público te siga.', { moments: co.jumps.map(mo), ex: 'conectores' });
  else if (!sm && co.cohesion >= 0.8 && L.sentences.n >= 4) add('coherencia', 'fuerte', 12, 'Ideas bien hiladas', 'Cada frase retoma algo de la anterior o la conecta: se te sigue con facilidad.');
  const nt = L.nConnTypes; const ct = L.connTypes;
  if (L.nWords >= 50 && L.connectors.length <= 1) add('coherencia', 'mejorar', 18, 'Casi sin conectores', 'Usaste muy pocas palabras que unan las ideas ("porque", "sin embargo", "por eso", "además"). Sin ellas, el discurso suena a lista suelta.', { ex: 'conectores' });
  else if (nt >= 4) add('coherencia', 'fuerte', 14, `Conectores variados (${nt} tipos)`, `Usaste conectores para ${Object.keys(ct).map((k) => CONNECTORS[k].name).join(', ')}.`, { moments: L.connectors.slice(0, 8).map(mo) });
  if (L.topConn && L.topConn[1] >= 4 && L.topConn[1] / Math.max(1, L.connectors.length) >= 0.45) add('coherencia', 'mejorar', 12 + L.topConn[1] * 2, `Siempre el mismo conector: ${q(L.topConn[0])} (${L.topConn[1]})`, `Varía: ${({ entonces: '"por eso", "así que", "por lo tanto"', pero: '"sin embargo", "aunque", "en cambio"', porque: '"ya que", "debido a", "dado que"', tambien: '"además", "asimismo", "incluso"' })[L.topConn[0].replace('é', 'e')] || 'busca otros del mismo tipo'}.`, { moments: L.connectors.filter((c) => c.p === L.topConn[0]).map(mo), ex: 'conectores' });
  const cu = L.connUse;
  if (cu.pairs.length) add('coherencia', 'mejorar', 20 + cu.pairs.length * 5, `${pl(cu.pairs.length, 'conector doble', 'conectores dobles')}: ${q(cu.pairs[0].label)}`, cu.pairs[0].why, { moments: cu.pairs.map(mo), ex: 'conectores' });
  if (cu.badOpener) add('coherencia', 'mejorar', 16, `Empezaste con ${q(cu.badOpener.label)}`, 'Ese conector une con algo dicho antes, pero aún no habías dicho nada. Empieza presentando tu idea; el conector va después.', { moments: [mo(cu.badOpener)], ex: 'apertura' });
  if (cu.tic) add('coherencia', 'mejorar', 16 + cu.tic.moments.length * 3, `${q(cu.tic.p)} al comienzo de ${cu.tic.moments.length} frases`, `Lo usas para arrancar cada frase, no para unir ideas: funciona como muletilla. Empieza directamente con la idea, o elige el conector según la relación (${cu.tic.p === 'entonces' ? '"por eso", "así que" solo si es consecuencia' : cu.tic.p === 'pero' ? '"sin embargo", "aunque" solo si hay contraste' : '"además", "por otro lado" para sumar'}).`, { moments: cu.tic.moments, ex: 'conectores' });
  const gr = L.grammar || [];
  if (gr.length) add('vocabulario', 'mejorar', 22 + gr.length * 6, `${pl(gr.length, 'error del idioma', 'errores del idioma')}: ${q(gr[0].label)} → ${q(gr[0].fix)}`, `${uniqBy(gr, (g) => g.p).slice(0, 3).map((g) => `${q(g.label)} → ${q(g.fix)}: ${g.why}`).join(' ')}`, { moments: gr.map(mo), ex: 'registro' });
  else if (L.nWords > 60) add('vocabulario', 'fuerte', 8, 'Sin errores típicos del idioma', 'No se oyó ningún dequeísmo, «haiga», «hubieron» ni redundancias como «subir arriba».');
  if (T.wantsArguments && L.nWords > 40) { if (!ct.causa && !ct.consecuencia) add('coherencia', 'mejorar', 18, 'Opinión sin razones', 'Para defender una idea hay que decir por qué: "porque…", "ya que…", "por eso…". No se oyó ninguna razón conectada.', { ex: 'prep' }); if (!ct.contraste) add('coherencia', 'idea', 10, 'Sin contraargumento', 'Reconocer la otra postura ("aunque algunos piensan…, sin embargo…") hace tu argumento más fuerte.'); }

  // ===== REGISTRO =====
  const r = L.register;
  if (r.vulgar.length) add('registro', 'mejorar', 40, `${pl(r.vulgar.length, 'grosería', 'groserías')}`, 'En casi cualquier situación de oratoria restan credibilidad.', { moments: r.vulgar.map(mo) });
  if (r.fit === 'bajo') add('registro', 'mejorar', 18 + (r.want[0] - r.score) * 0.6, `Muy informal para ${T.as} (${r.label})`, `${r.informal.length ? `Palabras como ${uniqBy(r.informal, (x) => x.p).slice(0, 4).map((x) => q(x.label)).join(', ')} bajan el nivel. ` : ''}Aquí se espera un tono más cuidado: conectores formales ("además", "sin embargo", "por lo tanto") y palabras más precisas.`, { moments: r.informal.map(mo), ex: 'registro' });
  else if (r.fit === 'alto') add('registro', 'idea', 12, `Muy formal para ${T.as}`, 'En una conversación, un tono tan cuidado puede sonar distante. Puedes relajarlo un poco.', { ex: 'registro' });
  else add('registro', 'fuerte', 10, `Registro adecuado (${r.label})`, `Tu nivel de formalidad encaja con ${T.as}.`);

  // ===== SEGURIDAD =====
  const hd = L.clarity.hedges;
  if (hd.length >= 3 || (hd.length >= 2 && ['debate', 'venta', 'entrevista'].includes(L.type))) add('seguridad', 'mejorar', 18 + hd.length * 4, `${pl(hd.length, 'frase que resta seguridad', 'frases que restan seguridad')}`, `${uniqBy(hd, (x) => x.p).slice(0, 4).map((x) => q(x.label)).join(', ')}. Usadas de vez en cuando muestran prudencia; seguidas, suenan a que no crees en lo que dices. Afirma: en vez de "creo que es importante", "es importante".`, { moments: hd.map(mo), ex: 'seguridad' });
  if (L.clarity.apologies.length) add('seguridad', 'mejorar', 26, `Te disculpaste: ${q(L.clarity.apologies[0].label)}`, 'Pedir perdón o avisar que no eres experto hace que el público te escuche con menos confianza antes de tiempo. Ve directo a tu mensaje.', { moments: L.clarity.apologies.map(mo), ex: 'seguridad' });
  if (!hd.length && !L.clarity.apologies.length && fill.length / minutes < 3 && L.nWords > 40) add('seguridad', 'fuerte', 16, 'Hablas con convicción', 'No usaste frases que resten fuerza ni disculpas, y casi no dudaste.');

  // ===== PÚBLICO =====
  const au = L.audience;
  if (au.questions.length) add('publico', 'fuerte', 12, `${pl(au.questions.length, 'pregunta al público', 'preguntas al público')}`, 'Las preguntas obligan al público a pensar contigo.', { moments: au.questions.map(mo) });
  if (au.invites.length) add('publico', 'fuerte', 12, 'Involucras al público', `${q(au.invites[0].label)}: le hablas a la gente, no solo frente a ella.`, { moments: au.invites.map(mo) });
  if (T.wantsAudience && L.nWords > 40 && !au.questions.length && !au.invites.length && au.you + au.we < 2) add('publico', 'mejorar', 18, 'Hablas frente al público, no con él', `Usaste "yo/me/mi" ${au.me} veces y casi nunca "ustedes" o "nosotros". Incluye al público: "imaginen…", "¿cuántos de ustedes…?", "todos nosotros…".`, { ex: 'publico' });
  else if (au.me >= 8 && au.me > 3 * (au.you + au.we + 1) && T.wantsAudience) add('publico', 'idea', 10, `Mucho "yo" (${au.me} veces)`, 'Contar tu experiencia está bien, pero conecta: ¿qué significa eso para quien te escucha?');
  if (au.we >= 3) add('publico', 'fuerte', 8, `Hablas en "nosotros" (${au.we})`, 'Incluirte con el público crea cercanía.');

  return finish(F);
}

function finish(F) {
  for (const f of F) { f.moments = (f.moments || []).filter((m) => m && isFinite(m.t0)).slice(0, 12); f.w = Math.round(f.w); }
  const order = { mejorar: 0, idea: 1, fuerte: 2 };
  return F.sort((x, y) => order[x.kind] - order[y.kind] || y.w - x.w);
}

// Resumen: lo mejor y lo que más conviene trabajar, de distintas áreas.
export function summary(F) {
  const pickDistinct = (arr, n) => { const out = []; const cats = new Set(); for (const f of arr) { if (cats.has(f.cat)) continue; out.push(f); cats.add(f.cat); if (out.length >= n) break; } return out; };
  const fixes = pickDistinct(F.filter((f) => f.kind === 'mejorar').sort((x, y) => y.w - x.w), 3);
  const goods = pickDistinct(F.filter((f) => f.kind === 'fuerte').sort((x, y) => y.w - x.w), 3);
  return { fixes, goods, exercise: fixes[0] && fixes[0].ex };
}
void SYN;

// Qué entrenar después de esta toma: los ejercicios que atacan lo que más pesó, cada uno con su porqué y su área.
export const DIM_EX = { fluidez: ['minuto', 'cambia', 'sinconector'], ritmo: ['ritmo', 'pausas', 'trabalenguas'], voz: ['intenciones', 'clave', 'proyeccion'], claridad: ['precision', 'nino', 'concision'], vocabulario: ['sinonimos', 'precision', 'nino'], estructura: ['apertura', 'cierre', 'prep', 'ascensor'], coherencia: ['conectores', 'coherencia', 'contrario'], registro: ['registro', 'experto'], seguridad: ['experto', 'seguridad', 'rapidas'], publico: ['publico', 'vende'] };
export function trainPlan(F, D, has = () => true, n = 4) {
  const out = [], seen = new Set();
  const push = (ex, why, dim, w) => { if (!ex || seen.has(ex) || !has(ex)) return; seen.add(ex); out.push({ ex, why, dim, score: D[dim] ?? null, w }); };
  const M = F.filter((x) => x.kind === 'mejorar' && x.ex).sort((x, y) => y.w - x.w); const cats = new Set();
  for (const f of M) { if (cats.has(f.cat)) continue; const k = out.length; push(f.ex, f.title, f.cat, f.w); if (out.length > k) cats.add(f.cat); if (out.length >= n) return out; } // primero un ejercicio por área
  for (const f of M) { push(f.ex, f.title, f.cat, f.w); if (out.length >= n) return out; }
  const low = DIMS.map((d) => d.id).filter((k) => D[k] != null && D[k] < 80).sort((x, y) => D[x] - D[y]);
  for (const k of low) for (const ex of DIM_EX[k] || []) { if (out.length >= n) return out; if (!out.some((o) => o.dim === k)) push(ex, `${DIMS.find((d) => d.id === k).name} quedó en ${D[k]}`, k, 0); }
  return out;
}
// Todo junto para una toma: lenguaje, hallazgos, puntajes y resumen.
import { analyzeLanguage } from './lang.js';
export function fullReport(a, ctx = {}) {
  const L = a.hasWords ? analyzeLanguage(a, ctx) : null;
  const F = insights(a, L, ctx); const D = dimensions(a, L, ctx); const S = summary(F);
  return { L, F, D, S };
}
// Puntajes que se guardan (incluye los nombres de antes para el progreso).
export const storedScores = (D) => ({ ...D, expresividad: D.voz });
// Resumen corto con la forma de antes (inicio y Claude).
export const legacyFeedback = (S) => ({ best: S.goods[0] ? { text: `${S.goods[0].title}. ${S.goods[0].text}` } : { text: 'Seguir practicando es lo que más cuenta.' }, worst: S.fixes[0] ? { text: `${S.fixes[0].title}. ${S.fixes[0].text}` } : null, others: S.fixes.slice(1).map((f) => ({ text: f.title })), exercise: S.exercise || 'libre' });
