// Página de prueba temporal (textos inventados) para calibrar la coherencia por sentido.
import { embed, cos } from './sem.js';
const out = document.getElementById('out'); const log = (t) => { out.textContent += t + '\n'; };
const cases = [["futuro","En cinco años me imagino terminando la universidad. Quiero estudiar medicina porque me gusta ayudar a la gente. También me veo viviendo en otra ciudad, con más independencia. Y espero seguir cerca de mi familia.",["Tu futuro en cinco años","El mejor profesor que has tenido","Qué vas a estudiar","Cómo cuidar el agua"]],
["perse","Buenos días a todos. Hoy quiero hablarles de la perseverancia. Muchas veces comenzamos algo con entusiasmo, pero cuando aparecen las dificultades pensamos en rendirnos. Es en esos momentos cuando debemos recordar por qué empezamos. Perseverar es seguir adelante a pesar de los obstáculos.",["La perseverancia","No rendirse ante las dificultades","El fútbol colombiano","Tu comida favorita"]],
["profe","Mi mejor profe fue la de matemáticas de noveno. Ella explicaba con calma y siempre tenía tiempo para preguntas. Me enseñó que equivocarse era parte de aprender. Ayer comí pizza con mis primos y vimos una película de terror muy mala. Por eso hoy me gustan los números y quiero estudiar ingeniería.",["El mejor profesor que has tenido","Un viaje inolvidable"]],
["sinpunt","bueno eh yo pienso que el agua es muy importante porque sin agua no hay vida y en mi casa cerramos la llave cuando nos cepillamos y también recogemos agua lluvia para regar las plantas y pues eso ayuda bastante",["Cómo cuidar el agua","Tu película favorita"]]];
(async () => {
  const t0 = performance.now();
  for (const [name, text, topics] of cases) {
    const sents = text.split(/(?<=[.?!])\s+/);
    const V = await embed([...sents, text, ...topics], (m) => { out.textContent = m + '\n'; });
    const S = V.slice(0, sents.length), all = V[sents.length], T = V.slice(sents.length + 1);
    log(`== ${name}`);
    topics.forEach((tp, k) => log(`  "${tp}": todo ${cos(all, T[k]).toFixed(2)} | ${S.map((s) => cos(s, T[k]).toFixed(2)).join(' ')}`));
    log(`  vs todo: ${S.map((s) => cos(s, all).toFixed(2)).join(' ')}`);
    log(`  vs ant: ${S.slice(1).map((s, i) => cos(s, S[i]).toFixed(2)).join(' ')}`);
  }
  log(`listo en ${((performance.now() - t0) / 1000).toFixed(1)} s`);
})().catch((e) => log('ERROR ' + e.message + '\n' + e.stack));
