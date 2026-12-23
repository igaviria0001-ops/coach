// Puntajes (0-100) y la retroalimentación de "tres cosas" a partir del análisis. Sin IA: reglas claras.
const clamp = (x) => Math.max(0, Math.min(100, Math.round(x)));
const lerp = (x, x0, y0, x1, y1) => clamp(y0 + ((x - x0) * (y1 - y0)) / (x1 - x0));

// Referencias de arranque; con el tiempo se compara contigo mismo (línea base).
export const REF = { spsMin: 3.0, spsMax: 4.6, artMax: 7.2, sdGood: 2.8, sdBad: 1.5 };

export function scores(a) {
  const fill = a.perMin.muletillas + a.perMin.rellenos + a.perMin.repeticiones * 0.5;
  const sFill = lerp(fill, 0, 100, 8, 0);
  const sPause = a.hasWords ? lerp(a.perMin.pausasDuda, 2, 100, 12, 0) : null;
  const fluidez = sPause == null ? sFill : clamp(sFill * 0.6 + sPause * 0.4);
  let ritmo = 100; const s = a.rate.sps;
  if (s > REF.spsMax) ritmo = lerp(s, REF.spsMax, 100, REF.spsMax + 1.5, 30); else if (s < REF.spsMin) ritmo = lerp(s, REF.spsMin, 100, REF.spsMin - 1.5, 30);
  if (a.rate.art > REF.artMax) ritmo = Math.min(ritmo, lerp(a.rate.art, REF.artMax, 100, REF.artMax + 1.5, 40));
  const sTono = a.pitch.sdSt >= REF.sdGood ? 100 : lerp(a.pitch.sdSt, REF.sdBad, 20, REF.sdGood, 100);
  const fin = a.finals.statements >= 2 ? lerp(a.finals.rising / a.finals.statements, 0, 100, 0.5, 30) : null;
  const expresividad = fin == null ? sTono : clamp(sTono * 0.6 + fin * 0.4);
  const proyeccion = a.loud.dropAvg >= -3 ? 100 : lerp(a.loud.dropAvg, -3, 100, -9, 30);
  const seguridad = clamp(fluidez * 0.35 + (fin == null ? expresividad : fin) * 0.25 + proyeccion * 0.2 + ritmo * 0.2);
  const general = clamp((fluidez + ritmo + expresividad + proyeccion) / 4);
  return { general, fluidez, ritmo: clamp(ritmo), expresividad, proyeccion: clamp(proyeccion), seguridad };
}

const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

// Lo mejor, lo que más te frena y un ejercicio para eso.
export function feedback(a, sc) {
  const items = [];
  // muletillas
  const byLabel = {}; for (const f of a.fillers) if (f.kind !== 'estirada') byLabel[f.label] = (byLabel[f.label] || 0) + 1;
  const top = Object.entries(byLabel).sort((x, y) => y[1] - x[1]);
  const nF = a.counts.muletillas + a.counts.rellenos;
  if (nF === 0) items.push({ key: 'fluidez', good: true, w: 2, text: 'No se oyó ninguna muletilla. Así se escucha seguro.' });
  else items.push({ key: 'fluidez', good: false, w: 100 - sc.fluidez, text: `Dijiste ${plural(nF, 'muletilla', 'muletillas')} (${top.slice(0, 3).map(([l, n]) => `«${l}» ${n}`).join(', ')}). Cámbialas por un silencio corto: suena más seguro que llenarlo.`, ex: a.counts.rellenos > a.counts.muletillas ? 'minuto' : 'cambia' });
  if (a.hasWords) {
    const mid = a.pauses.filter((p) => p.kind === 'a mitad de frase');
    if (mid.length >= 2) items.push({ key: 'pausas', good: false, w: 100 - (sc.fluidez + 10), text: `Hiciste ${plural(mid.length, 'pausa', 'pausas')} a mitad de frase, por ejemplo después de "${mid[0].after}". Haz las pausas al terminar una idea, no en medio.`, ex: 'pausas' });
    else if (a.pauses.length >= 2) items.push({ key: 'pausas', good: true, w: 5, text: 'Tus pausas caen al terminar las ideas. Eso le da orden a lo que dices.' });
  }
  // ritmo
  const s = a.rate.sps;
  if (s > REF.spsMax) items.push({ key: 'ritmo', good: false, w: 100 - sc.ritmo, text: `Vas rápido: ${s.toFixed(1)} sílabas por segundo${a.rate.wpm ? ` (${a.rate.wpm} palabras por minuto)` : ''}. Baja un poco y deja respirar las frases importantes.`, ex: 'ritmo' });
  else if (s < REF.spsMin && a.talkDur > 10) items.push({ key: 'ritmo', good: false, w: 100 - sc.ritmo, text: `Vas lento: ${s.toFixed(1)} sílabas por segundo. Un poco más de agilidad ayuda a que no se pierda el hilo.`, ex: 'ritmo' });
  else items.push({ key: 'ritmo', good: true, w: 8, text: `Tu velocidad es cómoda de escuchar (${s.toFixed(1)} sílabas por segundo).` });
  // tono
  if (sc.expresividad < 70) {
    const rising = a.finals.statements >= 2 && a.finals.rising / a.finals.statements >= 0.34;
    items.push({ key: 'tono', good: false, w: 100 - sc.expresividad, text: rising ? `${plural(a.finals.rising, 'afirmación terminó', 'afirmaciones terminaron')} subiendo, como si preguntaras. Baja el tono en la última palabra para sonar seguro.` : `Tu tono varía poco (${a.pitch.sdSt.toFixed(1)} semitonos). Sube y baja en las palabras clave para que no suene plano.`, ex: rising ? 'intenciones' : 'clave' });
  } else items.push({ key: 'tono', good: true, w: 6, text: 'Tu tono tiene buena variedad y no suena plano.' });
  // volumen
  if (sc.proyeccion < 75) items.push({ key: 'volumen', good: false, w: 100 - sc.proyeccion, text: `Se te apaga la voz al final de las frases (baja ${Math.abs(a.loud.dropAvg).toFixed(0)} dB). Sostén el aire hasta la última palabra.`, ex: 'proyeccion' });
  if (a.counts.estiradas >= 2) items.push({ key: 'estiradas', good: false, w: 15 + a.counts.estiradas * 5, text: `Estiraste ${a.counts.estiradas} sílabas mientras pensabas. Es otra forma de muletilla: mejor una pausa.`, ex: 'cambia' });
  const bad = items.filter((x) => !x.good).sort((x, y) => y.w - x.w);
  const good = items.filter((x) => x.good).sort((x, y) => x.w - y.w);
  const best = good[0] || { text: `Hablaste ${Math.round(a.talkDur)} segundos sin parar. Seguir practicando es lo que más cuenta.` };
  const worst = bad[0] || null;
  return { best, worst, others: bad.slice(1, 3), exercise: worst ? worst.ex : 'improvisa' };
}

// Línea base: promedio de las primeras 3 sesiones libres. Diferencias para mostrar.
export function baseline(sessions) {
  const libres = sessions.filter((s) => s.kind === 'libre' && s.analysis).slice(0, 3);
  if (libres.length < 3) return null;
  const avg = (f) => libres.reduce((a, s) => a + f(s), 0) / libres.length;
  return {
    muletillas: avg((s) => s.analysis.perMin.muletillas + s.analysis.perMin.rellenos),
    pausasDuda: avg((s) => s.analysis.perMin.pausasDuda), sps: avg((s) => s.analysis.rate.sps), sdSt: avg((s) => s.analysis.pitch.sdSt),
    general: avg((s) => s.scores.general), seguridad: avg((s) => s.scores.seguridad),
    dims: libres.every((s) => s.scores.claridad != null) ? Object.fromEntries(['fluidez', 'ritmo', 'voz', 'claridad', 'vocabulario', 'estructura', 'coherencia', 'registro', 'seguridad', 'publico'].map((k) => [k, avg((s) => s.scores[k] ?? 0)])) : null,
  };
}
