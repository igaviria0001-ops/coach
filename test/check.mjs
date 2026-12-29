// Pruebas rápidas que corren antes de publicar: reglas de muletillas, texto limpio, alineación y análisis de una señal sintética.
import assert from 'assert';
import { findFillers, cleanText } from '../src/fillers.js';
import { alignWords, syllables } from '../src/align.js';
import { segWords } from '../src/segwords.js';
import { analyze } from '../src/analysis.js';
import { scores, feedback } from '../src/score.js';

const W = (txt, gap = 0.1) => { let t = 0; return txt.split(' ').map((w) => { const d = 0.08 * w.length + 0.1; const o = { w, start: t, end: t + d }; t += d + (w.endsWith(',') || w.endsWith('.') ? 0.4 : gap); return o; }); };
const ids = (txt, punct = true) => findFillers(W(txt), { punct }).map((f) => f.id);

assert.deepStrictEqual(ids('Bueno, o sea, hoy les quiero hablar de algo que, este, me parece importante.'), ['bueno', 'osea', 'este']);
assert.deepStrictEqual(ids('Este libro me gustó mucho.'), []);
assert.deepStrictEqual(ids('Me compré un tipo de pan raro.'), []);
assert.deepStrictEqual(ids('Fue tipo increíble, la verdad.'), ['tipo', 'laverdad']);
assert.deepStrictEqual(ids('La gente se pierde, ¿no?'), ['no']);
assert.deepStrictEqual(ids('No quiero ir.'), []);
assert.deepStrictEqual(ids('Eh, la idea es que, que funcione.'), ['eh', 'rep']);
assert.deepStrictEqual(ids('Y como que no sé qué decir.'), ['comoque']);
assert.ok(cleanText(W('Bueno, o sea, hoy les quiero hablar, ¿no?'), findFillers(W('Bueno, o sea, hoy les quiero hablar, ¿no?'), { punct: true })).startsWith('Hoy les quiero hablar'));
assert.strictEqual(syllables('perseverancia'), 5); assert.strictEqual(syllables('quiero'), 2); assert.strictEqual(syllables('días'), 2);
const al = alignWords('Tres tristes tigres tragaban trigo', W('tres tristes tigre tragaban'));
assert.ok(al.accuracy >= 0.75 && al.ops.some((o) => o.op === 'falta'));

// señal sintética: "sílabas" de vocal con tono que sube y baja, separadas por silencios
const SR = 16000, pcm = new Float32Array(SR * 12); let ph = 0;
for (let s = 0; s < 12; s += 0.2) { if (Math.floor(s) % 4 === 3) continue; const f0 = 120 + 30 * Math.sin(s); for (let i = 0; i < 0.13 * SR; i++) { const k = Math.floor(s * SR) + i; ph += (2 * Math.PI * f0) / SR; const env = Math.sin((Math.PI * i) / (0.13 * SR)); pcm[k] = 0.3 * env * (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.25 * Math.sin(3 * ph)); } }
const a = analyze(pcm, W('hoy quiero hablar de algo importante para todos nosotros en este día'), { punct: false });
assert.ok(a.rate.syllables > 20, 'sílabas ' + a.rate.syllables);
assert.ok(a.pitch.median > 90 && a.pitch.median < 170, 'tono ' + a.pitch.median);
assert.ok(a.pauses.length >= 2, 'pausas ' + a.pauses.length);
const sc = scores(a); const fb = feedback(a, sc);
assert.ok(sc.general >= 0 && sc.general <= 100 && fb.best && fb.best.text);
// lenguaje: anáfora, conectores, registro, palabras vagas y hallazgos
{
  const { analyzeLanguage } = await import('../src/lang.js'); const { fullReport } = await import('../src/insights.js'); const { setFreq } = await import('../src/lexicon.js');
  setFreq((await import('fs')).readFileSync(new URL('../public/data/frecuencias.txt', import.meta.url), 'utf8'));
  const txt = 'Bueno, hoy les voy a hablar de una cosa muy muy importante. Me veo estudiando, me veo trabajando, me veo viajando. Sin embargo, la vaina es que creo que tal vez no sé. Por eso, en conclusión, los invito a intentarlo.';
  const ws = W(txt); const fake = { words: ws.map((w) => ({ w: w.w, s: w.start, e: w.end })), fillers: [], pauses: [], punct: true, sentences: [], hasWords: true };
  const L = analyzeLanguage(fake, { type: 'exposicion', topic: 'estudiar' });
  assert.ok(L.ok && L.anaphora.length === 1 && L.anaphora[0].count === 3, 'anáfora');
  assert.ok(L.connTypes.contraste && L.connTypes.consecuencia && L.connTypes.conclusion, 'conectores ' + JSON.stringify(L.connTypes));
  assert.ok(L.register.informal.some((x) => x.p === 'vaina'), 'informal');
  assert.ok(L.clarity.vague.some((x) => x.p === 'cosa') && L.clarity.intensCount.muy === 2, 'vagas');
  assert.ok(L.clarity.hedges.length >= 2 && L.structure.weakOpen === 'bueno' && L.structure.closing.call, 'seguridad y estructura');
  const R = fullReport({ ...a, words: fake.words, hasWords: true, punct: true }, { type: 'exposicion' });
  assert.ok(R.F.length >= 8 && R.D.general >= 0 && R.D.general <= 100, 'hallazgos ' + R.F.length);
  // uso de conectores, errores del idioma y modalidad
  const t2 = 'Por lo tanto pienso de que el agua es importante. Pero sin embargo hubieron muchos problemas. Entonces la gente no cuida. Entonces hay que cerrar la llave. Entonces todos ganamos.';
  const w2 = W(t2).map((w) => ({ w: w.w, s: w.start, e: w.end })); const f2 = { words: w2, fillers: [], pauses: [], punct: true, sentences: [], hasWords: true };
  const L2 = analyzeLanguage(f2, { type: 'general' });
  assert.ok(L2.grammar.some((g) => g.p === 'pienso de que') && L2.grammar.some((g) => g.p === 'hubieron'), 'gramática ' + JSON.stringify(L2.grammar.map((g) => g.p)));
  assert.ok(L2.connUse.pairs.some((x) => x.p === 'pero sin embargo') && L2.connUse.badOpener && L2.connUse.tic && L2.connUse.tic.p === 'entonces', 'conectores mal usados ' + JSON.stringify(L2.connUse));
  const R2 = fullReport({ ...a, words: w2, hasWords: true, punct: true }, { type: 'general', mode: 'leido' });
  assert.ok(R2.D.coherencia === undefined && R2.D.hasLang === false && !R2.F.some((f) => f.cat === 'vocabulario'), 'leído sin lenguaje');
  const R3 = fullReport({ ...a, words: w2, hasWords: true, punct: true }, { type: 'general', mode: 'improvisado' });
  assert.ok(R3.F.some((f) => /error/.test(f.title)) && R3.F.some((f) => /doble/.test(f.title)), 'hallazgos de conectores ' + R3.F.map((f) => f.title).join(' | '));
}
// todos los ejercicios se arman y se evalúan sin errores
{
  const mem = {}; globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); } };
  const { EXERCISES } = await import('../src/exercises.js'); const { freshTopic, topicCount } = await import('../src/topics.js');
  const txt = 'Hoy quiero explicarles por qué el agua es importante. Por ejemplo, sin agua no hay vida. Además, cuidarla es fácil. En conclusión, los invito a cerrar la llave.';
  const ws = W(txt).map((w) => ({ w: w.w, s: w.start, e: w.end }));
  const aw = { ...a, words: ws, hasWords: true, punct: true };
  for (const [id, e] of Object.entries(EXERCISES)) {
    const b = e.build({ last: null, option: e.options ? e.options[0].id : undefined, ownQuestions: [] });
    if (b.error) continue; assert.ok(b.takes && b.takes.length, 'tomas ' + id);
    if (e.evaluate) { const ev = e.evaluate(b.takes.map((t) => ({ a: aw, take: t, pcm: new Float32Array(16000) })), b); assert.ok(ev.score >= 0 && ev.score <= 100 && ev.lines.length, 'evaluar ' + id); }
  }
  const T = new Set(); for (let i = 0; i < 300; i++) T.add(freshTopic()); assert.ok(T.size > 250 && topicCount() > 2500, 'variedad de temas ' + T.size + ' ' + topicCount());
}
console.log('ok: todas las pruebas pasaron', JSON.stringify({ syl: a.rate.syllables, med: a.pitch.median, pausas: a.pauses.length, sc }));

// Palabras dentro de una frase: la pausa larga (silencio de 0.8 s) debe caer entre las palabras correctas
{
  const SR = 16000; const seg = (s) => Math.round(s * SR); const p = new Float32Array(seg(4));
  const burst = (a, b) => { for (let i = seg(a); i < seg(b); i++) p[i] = 0.3 * Math.sin(i * 0.05); };
  burst(0.2, 1.2); burst(2.0, 3.0);
  const w = segWords([{ text: ' hola amigo mío buenas tardes', timestamp: [0, 3.2] }], p, 10);
  assert.strictEqual(w.length, 5);
  const gapAfter = w.findIndex((x, i) => i < w.length - 1 && w[i + 1].start - x.end > 0.5);
  assert.ok(gapAfter >= 1 && gapAfter <= 2, 'pausa entre palabras: ' + JSON.stringify(w));
  assert.ok(Math.abs(w[0].start - 10.2) < 0.05 && Math.abs(w[4].end - 13.0) < 0.05, 'bordes: ' + JSON.stringify(w));
}
console.log('ok: palabras dentro de frases');

// Palabras al azar: una toma fluida que mete 5 de 6 palabras debe tener buena nota; una que se queda en blanco y mete 2, mala
{
  const { palabrasEval } = await import('../src/exercises.js');
  const ws = ['montaña', 'reloj', 'hielo', 'guitarra', 'ventana', 'cohete'].map((w, i) => ({ at: 5 + i * 10, w }));
  const mk = (sayIdx, lat, freeze) => {
    const words = [], pauses = []; let t = 0.8;
    const filler = ['la', 'idea', 'es', 'que', 'cuando', 'uno', 'piensa', 'en', 'esto', 'se', 'da', 'cuenta', 'de', 'muchas', 'cosas'];
    let k = 0;
    while (t < 59.5) {
      const i = ws.findIndex((x) => x.at <= t && t < x.at + 10);
      if (freeze && i >= 0 && t >= ws[i].at && t < ws[i].at + 0.3) { pauses.push({ at: t, len: 2.2, kind: 'entre ideas' }); t += 2.2; }
      let w = filler[k++ % filler.length];
      if (i >= 0 && sayIdx.includes(i) && !words.some((x) => x.w === ws[i].w) && t >= ws[i].at + lat) w = ws[i].w;
      words.push({ w, s: t, e: t + 0.3 }); t += 0.35;
      if (k % 9 === 0) { pauses.push({ at: t, len: 0.7, kind: 'entre ideas' }); t += 0.7; }
    }
    return { dur: 60, hasWords: true, words, pauses, fillers: [], counts: { muletillas: 0, rellenos: 0 } };
  };
  const good = palabrasEval(mk([0, 1, 2, 3, 4], 2.5, false), ws), bad = palabrasEval(mk([1, 4], 6, true), ws);
  assert.ok(good.score >= 75, 'palabras fluida ' + good.score + ' ' + good.lines.join(' | '));
  assert.ok(bad.score <= 45, 'palabras trabada ' + bad.score + ' ' + bad.lines.join(' | '));
  console.log('ok: palabras al azar', good.score, bad.score);
}

// Sílabas estiradas: un "yyyy" largo a mitad de frase sí; un sonido corto entre dos palabras (vida_y) o al final de la frase, no
{
  const SR2 = 16000; const mk = (longAt, longLen) => { const p = new Float32Array(SR2 * 6); let ph2 = 0; const vow = (t0, d, f0) => { for (let i = 0; i < d * SR2; i++) { const k = Math.floor(t0 * SR2) + i; ph2 += (2 * Math.PI * f0) / SR2; const env = Math.min(1, i / 400, (d * SR2 - i) / 400); p[k] = 0.3 * env * (Math.sin(ph2) + 0.5 * Math.sin(2 * ph2) + 0.3 * Math.sin(3 * ph2)); } };
    for (let t = 0.5; t < 5.5; t += 0.22) if (t < longAt - 0.1 || t > longAt + longLen + 0.05) vow(t, 0.12, 120 + 25 * Math.sin(t * 7)); vow(longAt, longLen, 125); return p; };
  const words = (txt, t0, dt) => txt.split(' ').map((w, i) => ({ w, start: t0 + i * dt, end: t0 + i * dt + dt * 0.9 }));
  const long = analyze(mk(2.5, 0.6), [...words('hoy quiero contar algo', 0.5, 0.45), { w: 'y', start: 2.45, end: 3.12 }, ...words('luego sigo hablando del tema', 3.2, 0.45)], { punct: true });
  assert.ok(long.fillers.some((f) => f.kind === 'estirada' || f.id === 'eh'), 'yyyy largo no detectado');
  const joint = analyze(mk(2.5, 0.42), [...words('hoy hablo de mi', 0.5, 0.45), { w: 'vida,', start: 2.3, end: 2.65 }, { w: 'y', start: 2.65, end: 2.85 }, ...words('sigo con el tema de hoy', 2.9, 0.45)], { punct: true });
  assert.ok(!joint.fillers.some((f) => f.kind === 'estirada'), 'vida_y marcada como estirada');
  console.log('ok: sílabas estiradas');
}

// Pausas: un hueco con una "s" suave (ruido) no es pausa; un silencio de verdad sí
{
  const SR3 = 16000, p = new Float32Array(SR3 * 6); let ph3 = 0; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < p.length; i++) p[i] = 0.0008 * rnd();
  const vow = (t0, d) => { for (let i = 0; i < d * SR3; i++) { const k = Math.floor(t0 * SR3) + i; ph3 += (2 * Math.PI * 130) / SR3; p[k] += 0.3 * Math.min(1, i / 300, (d * SR3 - i) / 300) * (Math.sin(ph3) + 0.4 * Math.sin(2 * ph3)); } };
  for (let t = 0.3; t < 1.9; t += 0.22) vow(t, 0.15); for (let i = 0; i < 0.4 * SR3; i++) p[Math.floor(2.0 * SR3) + i] += 0.03 * rnd(); // "sss" de 0,4 s
  for (let t = 2.45; t < 3.6; t += 0.22) vow(t, 0.15); for (let t = 4.1; t < 5.6; t += 0.22) vow(t, 0.15); // silencio de 0,45 s entre 3,6 y 4,1
  const a = analyze(p, null, {}); const at = a.pauses.map((x) => x.at);
  assert.ok(!at.some((t) => t > 1.9 && t < 2.4), 'la "s" contó como pausa: ' + at.join(','));
  assert.ok(at.some((t) => t > 3.5 && t < 4.1), 'el silencio no contó como pausa: ' + at.join(','));
  console.log('ok: pausas reales');
}

// El mensaje para Claude de una toma de Palabras al azar lleva el tema inicial, las palabras y el tiempo
{
  const { EXERCISES, promptInfo } = await import('../src/exercises.js');
  const { correctionPrompt } = await import('../src/claude.js');
  const { fullReport } = await import('../src/insights.js');
  const e = EXERCISES.palabras; const built = e.build({});
  built.takes[0].html = built.takes[0].html.replace(/<p class="topic">[\s\S]*?<\/p>/, '<p class="topic">Consejos para enfrentarse a un juzgado serio</p>');
  const ws = built.takes[0].words; const txt = `primero hay que llegar puntual porque el juez nota un ${ws[0].w} y después hablar claro como una ${ws[1].w}`;
  const words = txt.split(' ').map((w, i) => ({ w, start: 1 + i * 1.3, end: 1.3 + i * 1.3 }));
  const a2 = analyze(new Float32Array(16000 * 30), words, { punct: false });
  const P = promptInfo(built, a2); const R = fullReport(a2, { type: 'general', mode: 'improvisado' });
  const out = correctionPrompt(a2, R.D, { type: 'general', mode: 'improvisado', typeName: 'una charla' }, R, [], { kind: 'palabras', name: e.name, trains: e.trains, desc: e.desc, prompt: P, ex: { score: 80, lines: [] } });
  assert.ok(out.includes('Consejos para enfrentarse a un juzgado serio'), 'falta el tema en el mensaje');
  for (const w of ws) assert.ok(out.includes(`«${w.w}»`), 'falta la palabra ' + w.w);
  assert.ok(/pide 60 s/.test(out) && /cada 10 s/.test(out), 'falta el tiempo');
  console.log('ok: mensaje para Claude con tema, palabras y tiempo');
}
{
  const { fingerprint, ckGet, ckPut } = await import('../src/ckpt.js');
  const p1 = new Float32Array(16000 * 30).map((_, i) => Math.sin(i / 7) * 0.3), p2 = p1.slice(); p2[160000] += 0.2;
  assert.equal(fingerprint(p1), fingerprint(p1.slice()), 'la huella debe repetirse');
  assert.notEqual(fingerprint(p1), fingerprint(p1.subarray(0, p1.length - 1)), 'otro largo, otra huella');
  await ckPut('x', [1]); assert.equal(await ckGet('x'), undefined, 'sin almacenamiento no debe fallar');
  void p2; console.log('ok: avance guardado por trozos (huella)');
}
// sección de trabajo: la evaluación sigue lo que se espera en cada situación
{
  const { WORK } = await import('../src/work.js'); const { EXERCISES } = await import('../src/exercises.js');
  assert.ok(EXERCISES.t_malanoticia && EXERCISES.t_malanoticia.work, 'la sección de trabajo debe estar registrada');
  const mk = (txt, len = 60) => { const p = new Float32Array(16000 * len); for (let s = 0; s < len; s += 0.25) { if (Math.floor(s * 2) % 7 === 6) continue; for (let i = 0; i < 0.15 * 16000; i++) { const k = Math.floor(s * 16000) + i; if (k < p.length) p[k] = 0.3 * Math.sin(2 * Math.PI * 140 * k / 16000); } } const ws = W(txt, 0.12); return analyze(p, ws, { punct: true }); };
  for (const [id, X] of Object.entries(WORK)) { const b = X.build({ profile: { role: 'analista de datos' } }); assert.ok(b.takes.length >= 1 && b.work && b.work.crit, 'situación sin contexto: ' + id); }
  const b = { ...WORK.t_malanoticia.build({}), keys: ['proyecto se cancela'] };
  for (const [id, X] of Object.entries(WORK)) { const bx = X.build({}); const any = mk('Entiendo la situación. Les propongo que el lunes revisemos el avance porque necesitamos 20 días más. Yo hablé con el cliente y el resultado fue bueno.', 25); const r = X.evaluate(bx.takes.map(() => ({ a: any })), bx); assert.ok(r.score >= 0 && r.score <= 100 && r.lines.length >= 3, 'evaluación rota: ' + id); }
  const good = mk('Tengo una noticia difícil que darles. El proyecto se cancela desde hoy. La razón es que la gerencia cambió las prioridades por el presupuesto. Sé que esto es muy difícil después de cuatro meses de trabajo y valoro mucho su esfuerzo. Lo que sigue es que el lunes empezamos el proyecto nuevo y voy a hablar con cada uno esta semana.');
  const bad = mk('Bueno, eh, quería hablar de varias cosas, cómo va todo, el clima de la empresa, los cambios que han pasado este año, muchas cosas, y bueno, no es para tanto pero tranquilos, el proyecto se cancela.');
  const react = mk('Entiendo que te moleste y tienes razón en que fue mucho trabajo. La decisión está tomada. Lo que sí podemos hacer es revisar juntos el lunes cómo aprovechar lo que construyeron.', 20);
  const react2 = mk('No es mi culpa, son órdenes de arriba. A lo mejor se puede cambiar más adelante, tranquilo.', 15);
  const g = WORK.t_malanoticia.evaluate([{ a: good }, { a: react }], b), w = WORK.t_malanoticia.evaluate([{ a: bad }, { a: react2 }], b);
  assert.ok(g.score - w.score >= 30, `mala noticia bien dada ${g.score} vs mal dada ${w.score}`);
  assert.ok(w.lines.some((l) => /Minimizaste/.test(l)) && w.lines.some((l) => /falsa esperanza/.test(l)), 'debe detectar minimizar y falsas esperanzas');
  const bs = WORK.t_conductual.build({});
  const star = mk('Cuando trabajaba en una tienda, el reto era que las devoluciones tardaban dos semanas. Yo propuse un formulario nuevo, hablé con el equipo de bodega y organicé turnos. El resultado fue que bajamos el tiempo a tres días y aprendí a negociar.', 40);
  const vago = mk('Pues nosotros siempre trabajamos en equipo, hicimos muchas cosas juntos y logramos todo bien, somos muy unidos y nos ayudamos.', 30);
  const s1 = WORK.t_conductual.evaluate([{ a: star }], bs), s2 = WORK.t_conductual.evaluate([{ a: vago }], bs);
  assert.ok(s1.score > s2.score + 20, `STAR ${s1.score} vs vago ${s2.score}`);
  const fb = WORK.t_feedback.build({});
  const f1 = WORK.t_feedback.evaluate([{ a: mk('El martes en la reunión con el cliente llegaste quince minutos tarde. Eso hizo que el cliente esperara y tuvimos que recortar la presentación. Te pido que de ahora en adelante llegues diez minutos antes. ¿Qué está pasando?', 30) }], fb);
  const f2 = WORK.t_feedback.evaluate([{ a: mk('Eres muy irresponsable, siempre llegas tarde y nunca te importa nada del equipo.', 15) }], fb);
  assert.ok(f1.score > f2.score + 25 && f2.lines.some((l) => /etiquetaste/.test(l)), `retroalimentación ${f1.score} vs ${f2.score}`);
  const { correctionPrompt } = await import('../src/claude.js');
  const out = correctionPrompt(good, { general: 70 }, { type: 'laboral', mode: 'preparado', typeName: 'una conversación de trabajo' }, null, [], { kind: 't_malanoticia', name: 'Dar una mala noticia', trains: 'Noticias difíciles', desc: '', prompt: null, ex: g, work: { ...b.work, profile: { role: 'jefe de proyectos' } }, parts: [{ title: 'Da la noticia', said: '', text: 'Tengo una noticia difícil', dur: 40 }, { title: 'Responde a su reacción', said: b.work.says[0], text: 'Entiendo que te moleste', dur: 15 }] });
  assert.ok(/comunicación en el trabajo/.test(out) && out.includes('jefe de proyectos') && out.includes(b.work.says[0]) && out.includes(b.work.who), 'el mensaje para Claude debe traer el contexto laboral');
  console.log('ok: sección de trabajo (mala noticia', g.score, 'vs', w.score, '· STAR', s1.score, 'vs', s2.score, '· retroalimentación', f1.score, 'vs', f2.score + ')');
}
