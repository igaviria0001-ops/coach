// Página de prueba temporal (textos inventados) para calibrar la coherencia por sentido con el análisis real.
import { semAnalyze } from './sem.js';
import { fullReport } from './insights.js';
import { loadFreq } from './lexicon.js';
const out = document.getElementById('out'); const log = (t) => { out.textContent += t + '\n'; };
const mk = (txt) => { let t = 0; const words = txt.split(/\s+/).map((w) => { const d = 0.08 * w.length + 0.12; const o = { w, s: t, e: t + d }; t += d + (/[.?!]$/.test(w) ? 0.7 : 0.08); return o; }); return { words, fillers: [], pauses: [], punct: true, sentences: [], hasWords: true, dur: t, talkDur: t, rate: { sps: 4, art: 5, wpm: 140 }, pitch: { sdSt: 3, median: 120 }, finals: { rising: 0, statements: 3 }, loud: { dropAvg: 0 }, segs: [], snr: 30, thirds: null, paceLine: [], flat: [], counts: { muletillas: 0, rellenos: 0, estiradas: 0 }, perMin: { muletillas: 0, rellenos: 0, pausasDuda: 0, repeticiones: 0 }, contour: [], loud: { dropAvg: 0 }, pitch: { sdSt: 3, median: 120 } }; };
const cases = [
  ['futuro', 'Tu futuro en cinco años', 'En cinco años me imagino terminando la universidad. Quiero estudiar medicina porque me gusta ayudar a la gente. También me veo viviendo en otra ciudad, con más independencia. Y espero seguir cerca de mi familia, que es lo que más me importa.'],
  ['futuro-fuera', 'Tu futuro en cinco años', 'En cinco años me imagino terminando la universidad y trabajando. El otro día vi un partido de fútbol buenísimo en el estadio con mis amigos. El portero atajó tres penaltis seguidos y todos gritamos. Por eso quiero estudiar medicina y ayudar a la gente.'],
  ['agua-otro', 'Cómo cuidar el agua', 'Mi película favorita es una de superhéroes que vi en vacaciones. Tiene muchas escenas de acción y la música es increíble. El protagonista salva la ciudad al final y todos aplauden en el cine.'],
  ['profe', 'El mejor profesor que has tenido', 'Mi mejor profe fue la de matemáticas de noveno. Ella explicaba con calma y siempre tenía tiempo para preguntas. Me enseñó que equivocarse era parte de aprender. Ayer comí pizza con mis primos y vimos una película de terror muy mala. Por eso hoy me gustan los números y quiero estudiar ingeniería.'],
  ['sin-tema', '', 'Hoy quiero hablar de la importancia del deporte en los jóvenes. Hacer ejercicio mejora la salud y el ánimo. Además, en un equipo uno aprende a trabajar con otros. Mi abuela cocina el mejor sancocho del mundo los domingos. En conclusión, todos deberíamos movernos más.'],
  ['perse', 'La perseverancia', 'Buenos días a todos. Hoy quiero hablarles de la perseverancia. Muchas veces comenzamos algo con entusiasmo, pero cuando aparecen las dificultades pensamos en rendirnos. Es en esos momentos cuando debemos recordar por qué empezamos. Por ejemplo, cuando aprendí a nadar me hundía todo el tiempo, pero seguí yendo cada semana. Perseverar es seguir adelante a pesar de los obstáculos.'],
];
(async () => {
  await loadFreq();
  try { const c = await caches.open('transformers-cache'); const ks = await c.keys(); log('caché: ' + ks.length + ' archivos: ' + ks.map((k) => k.url.split('/').slice(-3).join('/')).join(', ')); const u = 'https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/main/onnx/model_quantized.onnx'; log('match: ' + !!(await c.match(u)) + ' ignoreVary: ' + !!(await c.match(u, { ignoreVary: true }))); } catch (e) { log('caché error ' + e.message); }
  const t0 = performance.now();
  for (const [name, topic, text] of cases) {
    const a = mk(text); const sem = await semAnalyze(a, topic, (m) => { out.textContent = m + '\n'; });
    const R = fullReport(a, { type: 'general', topic, mode: 'improvisado', sem });
    const sm = R.L.coherence.sem;
    log(`== ${name} | tema ${sm.topicSim} ${sm.topicLevel} | flujo ${sm.flow} foco ${sm.focus} | coherencia ${R.D.coherencia}`);
    log('  ideas: ' + sm.units.map((u) => `[t${u.topic} c${u.central} p${u.prev}] ${u.text.slice(0, 40)}`).join('\n         '));
    R.F.filter((f) => f.cat === 'coherencia').forEach((f) => log(`  ${f.kind}: ${f.title} — ${f.moments.map((m) => m.label).join(' / ')}`));
  }
  log(`listo en ${((performance.now() - t0) / 1000).toFixed(1)} s`);
})().catch((e) => log('ERROR ' + e.message + '\n' + e.stack));
