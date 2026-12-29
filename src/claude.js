// Pedirle a Claude solo lo que la app no puede hacer sola, con mensajes cortos para que el plan gratuito dure.
// La app arma el mensaje, lo copia y abre un chat nuevo de Claude de la propia persona.

const cut = (t, n) => { const w = t.split(/\s+/); return w.length <= n ? t : w.slice(0, n).join(' ') + ' […]'; };

// Corrección a fondo de una toma: todo el contexto que la app ya sacó, en pocas palabras, para que Claude complemente
// (lo que la app no puede juzgar: si las ideas convencen, si el razonamiento se sostiene, cómo quedaría mejor dicho).
const DN = { fluidez: 'fluidez', ritmo: 'ritmo', voz: 'voz', claridad: 'claridad', vocabulario: 'vocabulario', estructura: 'estructura', coherencia: 'coherencia', registro: 'registro', seguridad: 'seguridad', publico: 'público' };
const MN = { improvisado: 'improvisado', preparado: 'preparado', leido: 'leído en voz alta' };
// Qué se puede esperar de cada ejercicio y qué tiene que mirar Claude en él
const G = (lvl, expect, judge, out) => ({ lvl, expect, judge, out });
const IMPRO_OUT = 'Cómo lo habría resuelto alguien muy bueno improvisando con lo mismo que me tocó (en mi voz, sin pasarse del tiempo) y qué truco mental usar para arrancar rápido';
const READ_OUT = 'Qué hacer distinto con la voz al leer, frase por frase donde falló';
const EX_GUIDE = {
  libre: G('base', 'una charla libre; se espera un mensaje claro con inicio, desarrollo y cierre', 'si la idea central se entiende, el orden, si los ejemplos sirven y si convence', 'Mi discurso reescrito con mis mismas ideas, mejor orden, mejores conectores y palabras, sin muletillas'),
  minuto: G('intermedio', 'un minuto sobre un tema al azar sin preparación; lo normal es alguna duda, el reto es no llenarla con muletillas', 'dónde y por qué me salieron muletillas (en qué tipo de frase), y si el contenido se sostuvo un minuto', 'Las frases donde metí muletillas, reescritas con la pausa en su lugar'),
  cambia: G('intermedio', 'repetir mis frases cambiando cada muletilla por un silencio', 'si quedó alguna muletilla y si las pausas quedaron en lugares naturales', 'Las frases limpias, marcando con / dónde va la pausa'),
  repite: G('básico', 'repetir mi frase más floja mejor que antes', 'si la frase quedó firme, sin muletillas y cerrando con tono bajo', 'La frase mejorada en dos versiones posibles'),
  palabras: G('exigente', 'improvisar un minuto sobre un tema que aparece al empezar (con 3 segundos para pensar) y, mientras hablo de ese tema, encajar en él con sentido una palabra nueva que aparece cada 10 segundos, sin tiempo para pensar; las palabras no tienen nada que ver con el tema, así que la dificultad doble es mantener el hilo del tema y a la vez integrar cada palabra; es pensamiento rápido, como el freestyle con palabras, así que algo de duda es normal', 'si metí cada palabra con sentido o a la fuerza, qué tan rápido la integré, si me mantuve en el tema mientras las metía y si el discurso siguió teniendo hilo', IMPRO_OUT),
  historia3: G('exigente', 'inventar al momento una historia con inicio, problema y final usando tres palabras al azar', 'si la historia tiene inicio, problema y final, si las tres palabras están bien integradas y si se entiende y engancha', IMPRO_OUT),
  coherencia: G('intermedio', 'hablar de un tema metiendo tres palabras al azar con sentido, sin salirme del tema', 'si las palabras se conectaron con el tema o quedaron sueltas, y si se mantuvo el hilo', IMPRO_OUT),
  prep: G('intermedio', 'improvisar un minuto en cuatro partes: idea, razón, ejemplo y cierre', 'si se notan las cuatro partes, si la razón sostiene la idea y si el ejemplo es concreto', IMPRO_OUT),
  contrario: G('exigente', 'defender una postura 40 segundos y luego atacarla otros 40, sin preparación', 'la calidad de las razones en cada lado, si di ejemplos, y si el segundo lado fue igual de sólido o solo negué el primero', 'Las mejores dos razones que pude haber dado a favor y en contra, y cómo decirlas'),
  nino: G('intermedio', 'explicar algo difícil como para un niño de 8 años, improvisando', 'si un niño de verdad lo entendería: palabras, largo de frases, ejemplo cotidiano', 'Mi explicación reescrita para un niño de 8 años'),
  experto: G('intermedio', 'hablar un minuto de un tema raro sonando experto, aunque invente', 'si sonó seguro: frases de duda, afirmaciones firmes, datos o detalles concretos', 'Mis frases más dudosas reescritas para sonar experto'),
  vende: G('intermedio', 'vender un objeto al azar en 45 segundos, improvisando', 'si enganché al inicio, si hablé de lo que gana quien escucha y si cerré pidiendo algo', 'Mi venta reescrita en 45 segundos'),
  rapidas: G('exigente', 'cuatro preguntas de entrevista de 25 segundos cada una, respondiendo al instante', 'si respondí directo, si mi respuesta tuvo un ejemplo y si cerré firme; la transcripción es solo de la última respuesta', 'Una respuesta modelo, corta, para cada pregunta'),
  simulacion: G('exigente', 'tres preguntas de 45 segundos respondiendo bajo presión', 'si respondí lo que se preguntó, estructura y seguridad; la transcripción es solo de la última respuesta', 'Una respuesta modelo para cada pregunta'),
  sinonimos: G('intermedio', 'hablar de un tema sin las palabras que más repito', 'si encontré buenas alternativas o di rodeos, y la variedad del vocabulario', 'Mis frases con palabras más precisas y variadas'),
  precision: G('intermedio', 'explicar algo concreto sin palabras vagas', 'cada palabra vaga y qué palabra precisa iba en su lugar', 'Mis frases con las palabras vagas cambiadas por precisas'),
  conectores: G('intermedio', 'un minuto usando al menos 4 tipos de conectores', 'si los conectores unen ideas de verdad o están de adorno', 'Mi texto con conectores mejor elegidos'),
  registro: G('intermedio', 'decir lo mismo informal y luego formal; la transcripción es de la versión formal', 'si la versión formal suena formal de verdad: palabras, tratamiento, conectores', 'Mi versión formal reescrita'),
  apertura: G('intermedio', 'tres comienzos de 20 segundos: con pregunta, dato e historia; la transcripción es del último', 'si cada comienzo engancha y en qué segundo se pierde la atención', 'Tres comienzos mejores para el mismo tema'),
  cierre: G('básico', 'un cierre de 25 segundos: anunciar el final, resumir y pedir algo', 'si el cierre se siente final, si resume en una frase y si pide algo concreto', 'Mi cierre reescrito'),
  concision: G('intermedio', 'explicar una idea en 60 segundos y luego en 30; la transcripción es de la versión de 30', 'si la versión corta conservó lo esencial y qué sobraba', 'La idea en 30 segundos y en una sola frase'),
  seguridad: G('intermedio', 'defender una postura 45 segundos sin frases de duda', 'cada frase que resta seguridad y si las razones sostienen la postura', 'Mis frases dudosas reescritas con seguridad'),
  publico: G('intermedio', 'presentar 45 segundos hablándole a la gente', 'si hubo pregunta al público, un "imaginen" y si hablé de "ustedes" o "nosotros"', 'Mi presentación reescrita para conectar con el público'),
  ascensor: G('intermedio', 'presentarme o presentar una idea en 30 segundos', 'quién soy, qué propongo, por qué importa y qué pido; si cabe en 30 segundos', 'Mi discurso de ascensor reescrito en 30 segundos'),
  sinconector: G('intermedio', 'un minuto sin "entonces", "o sea", "pues", "bueno", usando conectores reales', 'cada muletilla de conexión y qué conector iba en su lugar', 'Mis frases con conectores reales'),
};
const READ_EX = new Set(['ritmo', 'pausas', 'trabalenguas', 'guion', 'intenciones', 'clave', 'proyeccion', 'vocal', 'escucha']);
const mm = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export function correctionPrompt(a, D, ctx = {}, R = null, hist = [], X = null) {
  // transcripción con marcas: [eh] muletilla, / pausa larga. Si es larga: principio y final.
  const fillAt = new Set(); for (const f of a.fillers || []) if (f.i >= 0 && f.kind !== 'estirada') for (let k = 0; k < Math.max(1, f.n); k++) fillAt.add(f.i + k);
  const W = a.words || []; const tk = [];
  for (let i = 0; i < W.length; i++) { tk.push({ t: W[i].s, s: fillAt.has(i) ? `[${W[i].w.replace(/[.,]/g, '')}]` : W[i].w }); const g = i + 1 < W.length ? W[i + 1].s - W[i].e : 0; if (g >= 1.2) tk.push({ t: W[i].e + 0.001, s: '/' }); }
  for (const f of a.fillers || []) if (f.i < 0 && f.kind !== 'estirada') tk.push({ t: f.t, s: '[eh]' }); // los "eh" que solo oyó el análisis del sonido
  const toks = tk.sort((x, y) => x.t - y.t).map((x) => x.s);
  let text = toks.join(' ');
  if (toks.length > 300) text = toks.slice(0, 170).join(' ') + ' […] ' + toks.slice(-110).join(' ');
  const T = ctx.typeName || ({ general: 'una charla', exposicion: 'una exposición', entrevista: 'una entrevista', motivacional: 'un discurso motivador', venta: 'presentar un proyecto', debate: 'un debate', historia: 'contar una historia', conversacion: 'una conversación' })[ctx.type] || 'una charla';
  const sit = `${T}, ${MN[ctx.mode] || 'preparado'}${ctx.topic ? `, tema: "${cut(ctx.topic, 16)}"` : ''}`;
  const dims = D ? Object.keys(DN).filter((k) => D[k] != null).map((k) => `${DN[k]} ${D[k]}`).join(', ') : '';
  const fixes = R && R.S ? R.S.fixes.map((f) => f.title) : [];
  const more = R && R.F ? R.F.filter((f) => f.kind === 'mejorar' && !fixes.includes(f.title)).slice(0, 5).map((f) => f.title) : [];
  // Fortalezas que midió la app, con su dato y el momento donde se oye (para que Claude las confirme con evidencia)
  const goodF = R && R.F ? R.F.filter((f) => f.kind === 'fuerte').sort((x, y) => y.w - x.w).slice(0, 6) : [];
  const goods = goodF.map((f) => `${f.title}${f.moments && f.moments[0] ? ` (se oye en ${mm(f.moments[0].t0)})` : ''}`);
  const L = R && R.L && R.L.ok ? R.L : null;
  const extra = L ? `; palabras clave: ${L.keywords.slice(0, 4).map((k) => k.form).join(', ') || '—'}; registro ${L.register.label}; ${L.nConnTypes} tipos de conectores` : '';
  const histTxt = hist.length ? `\nSe repite en mis últimas tomas: ${hist.join('; ')}.` : '';
  // El ejercicio: qué era, qué se puede esperar, lo que me tocó y qué evaluar
  // Situación de trabajo: el contexto completo, lo que se espera profesionalmente y quién lo juzgaría
  const WK = X && X.work ? X.work : null;
  const g = WK ? G('situación laboral real', `${WK.sit || ''} Hablo con: ${WK.who || '—'}. Mi objetivo: ${WK.goal || '—'}`, `lo que se espera profesionalmente en esta situación: ${WK.crit || ''}`, `Cómo lo diría alguien muy bueno en esta situación: mi misma conversación reescrita con mis datos, lista para decirla en voz alta${(X.parts || []).length > 1 ? ', incluida mi respuesta a la reacción de la otra persona' : ''}`) : X && X.kind ? EX_GUIDE[X.kind] : null; const read = X && READ_EX.has(X.kind);
  const P = X && X.prompt; const topics = (P && P.topics) || [];
  const wl = P && (P.words || []).length ? P.words.map((w) => `«${w.w}» ${w.at != null ? `(apareció en ${mm(w.at)}; ` : '('}${w.i >= 0 ? `la dije en ${mm(w.t)})` : 'no la encontré en la transcripción)'}`).join(', ') : '';
  // Lo que la app mostró en cada parte del ejercicio, tal cual
  const TK = (P && P.takes) || []; const E = (P && P.extra) || {};
  const takesTxt = TK.length ? `Lo que la app me mostró${TK.some((t) => t.said) ? ' y me dijo en voz alta' : ''}${TK.length > 1 ? `, en ${TK.length} partes` : ''}:\n${TK.map((t, k) => `${TK.length > 1 ? `Parte ${k + 1}` : 'Consigna'} «${t.title}»${t.seconds ? ` (${t.seconds} s)` : ''}: ${t.said && !t.text.includes(t.said) ? `«${t.said}» ` : ''}"${cut(t.text, read ? 90 : 45)}"${t.prep ? ` — partes en pantalla: ${t.prep.map((x) => `${x.k} desde ${mm(x.at)}`).join(', ')}` : ''}${t.intent ? ` — intención: ${t.intent}` : ''}`).join('\n')}\n` : '';
  const prof = WK && WK.profile && (WK.profile.role || WK.profile.field || WK.profile.level) ? `Mi trabajo: ${[WK.profile.role, WK.profile.field, ({ estudiante: 'estudiante o primer empleo', profesional: 'profesional', lider: 'líder de equipo o jefe', independiente: 'independiente' })[WK.profile.level]].filter(Boolean).join(', ')}.` : '';
  const partsTxt = WK && (X.parts || []).length > 1 ? `\nLo que dije en cada parte (transcripción automática):\n${X.parts.map((p, k) => `Parte ${k + 1} «${p.title}»${p.said ? ` — la otra persona me dijo: «${p.said}»` : ''} (${p.dur} s): "${cut(p.text || '(sin texto)', k === X.parts.length - 1 ? 40 : 170)}"`).join('\n')}` : '';
  const extraTxt = [E.banned ? `Palabras prohibidas: ${E.banned.join(', ')}.` : '', E.sit ? `Situación: "${E.sit.s}"; primero ${E.sit.a}, después ${E.sit.b}.` : '', E.target ? `Velocidad guía: ${E.target} sílabas por segundo.` : '', TK.length > 1 && !read ? (WK ? 'Las medidas de voz y la transcripción marcada de abajo son de la última parte; el texto de cada parte está arriba.' : 'La transcripción y las medidas son de la última parte.') : ''].filter(Boolean).join(' ');
  // El tiempo del ejercicio, para que todo lo que proponga Claude tenga la extensión real
  const SEC = TK.length ? TK.map((t) => t.seconds || 0) : (X && X.secs) || []; const reqS = SEC.reduce((x, y) => x + y, 0); const nW = (a.words || []).length; const wpmR = a.rate.wpm || Math.round(nW / Math.max(1, a.talkDur) * 60) || 0;
  const ats = ((P && P.words) || []).map((w) => w.at).filter((x) => x != null); const gap = ats.length > 1 ? Math.round((ats[ats.length - 1] - ats[0]) / (ats.length - 1)) : null;
  const timeTxt = `Tiempo: ${reqS ? `el ejercicio pide ${SEC.length > 1 ? `${SEC.map((x) => `${x || 'libre'} s`).join(' + ')} (${reqS} s en total)` : `${reqS} s`}` : 'sin límite de tiempo'}${gap ? `, con una palabra nueva cada ${gap} s (la primera a los ${mm(ats[0])})` : ''}; mi toma${TK.length > 1 ? ' (la última parte)' : ''} duró ${Math.round(a.talkDur)} s y dije ${nW} palabras (${wpmR} por minuto).`;
  const modelWords = read ? 0 : Math.round((reqS || a.talkDur) * Math.max(140, Math.min(170, wpmR || 150)) / 60);
  const exBlock = X && X.kind && X.kind !== 'libre' ? `
Ejercicio: «${X.name}» (entrena ${String(X.trains || '').toLowerCase()}). ${X.desc || ''}
Dificultad y qué es razonable esperar: ${g ? `${g.lvl}; ${g.expect}` : 'evalúalo según lo que pide el ejercicio'}. Júzgame con esa vara, no como un discurso preparado.
${timeTxt}
${takesTxt || (topics.length ? `${topics.length > 1 ? 'Lo que me tocó' : 'Tema que me tocó'}: ${topics.map((t, k) => (topics.length > 1 ? `${k + 1}) "${cut(t, 30)}"` : `"${cut(t, 30)}"`)).join(' ')}.\n` : '')}${extraTxt}${wl ? `Palabras que tenía que meter: ${wl}.\n` : ''}${prof ? prof + '\n' : ''}${X.ex ? `Nota del reto en mi app: ${X.ex.score}/100 (${(X.ex.lines || []).join(' ')})` : ''}${partsTxt}`.replace(/\n+$/, '') : '';
  const judge = read ? 'Es un ejercicio de lectura: el texto no es mío, así que no juzgues las ideas. Evalúa solo cómo lo dije: ritmo, pausas, énfasis, tono y articulación.' : g ? `Evalúa sobre todo: ${g.judge}.` : 'Evalúa si mis ideas convencen, si hay contradicciones o razones débiles, si el ejemplo sirve y qué le falta al mensaje.';
  const out1 = read ? READ_OUT : g ? g.out : 'Mi discurso reescrito para esa situación: mis mismas ideas, mejor orden, mejores conectores y palabras, sin muletillas';
  const coach = WK ? `Eres mi coach de comunicación en el trabajo. Evalúa como lo haría ${WK.judge || 'un profesional con experiencia'} en esta situación real` : 'Eres mi coach de oratoria';
  return `${coach}. Responde en español, en máximo ${300 + modelWords} palabras, sin saludo ni introducción.
Situación: ${sit}. Hablé ${Math.round(a.talkDur)} s a ${a.rate.wpm || '?'} palabras por minuto${extra}.${exBlock}
Mi app ya midió (0 a 100): ${dims || 'sin datos'}. General ${D ? D.general : '?'}.
Ya me corrigió: ${[...fixes, ...more].join('; ') || 'nada importante'}.
Fortalezas que midió mi app: ${goods.join('; ') || 'ninguna clara'}.${histTxt}
Transcripción automática (puede tener errores; [ ] = muletilla, / = pausa larga): "${text}"
No repitas lo que mi app ya dijo. Compleméntalo. ${judge} Cita mis palabras.
Responde con estas cuatro partes y estos títulos:
1) Lo que hago bien y debo mantener: dos fortalezas generales de cómo hablo y dos propias de ${X && X.kind && X.kind !== 'libre' ? 'este ejercicio' : 'este tipo de discurso'}, según lo que se evalúa arriba. Cada una con la frase exacta o el momento que lo prueba y por qué funciona, para que sepa qué no cambiar. Solo si de verdad está en la toma; si no hay, dilo. Si hubo un momento de verdad sobresaliente, de los que hacen decir «qué bien lo resolviste», señálalo con la frase exacta y por qué; si no lo hubo, no lo inventes. Sé sincero: esto es para mejorar, no para animarme.
2) ${out1}.${modelWords ? ` Escríbelo a escala real: tiene que llenar el tiempo que pide el ejercicio, unas ${modelWords} palabras${gap ? `, metiendo cada palabra más o menos cuando aparece` : ''}${TK.length > 1 ? ', repartidas en sus partes' : ''}; nada de un ejemplo corto que no alcanzaría para ese tiempo. Los trucos tienen que servir en ese tiempo y con esas reglas, no consejos genéricos.` : ''}
3) ${WK ? `Lo que una app no puede juzgar: cómo se sentiría ${WK.who ? WK.who.split(',')[0].toLowerCase() : 'la otra persona'} al oírme, si lograría mi objetivo, qué riesgos hay para la relación o mi credibilidad, y el tono; con ejemplos de lo que dije.` : 'Lo que una app no puede juzgar de esta toma, con ejemplos de lo que dije.'}
4) Tres ajustes concretos para mi próxima vez en ${WK ? 'una situación así en mi trabajo' : 'este mismo ejercicio'}.`;
}

// Un solo mensaje que trae muchas preguntas o temas: se pegan en la app y duran muchas sesiones.
export function questionsPrompt(topic, kind = 'preguntas') {
  if (kind === 'temas') return `Dame 20 temas para hablar 1 minuto improvisando sobre: ${topic}. Variados y concretos. Solo los temas, uno por línea, sin números ni otro texto.`;
  return `Dame 15 preguntas, de fáciles a difíciles, que me harían en esta situación: ${topic}. Incluye algunas incómodas. Solo las preguntas, una por línea, sin números ni otro texto.`;
}

export function parseList(text) {
  return text.split(/\n+/).map((l) => l.replace(/^\s*(\d+[.)-]|[-•*])\s*/, '').replace(/\*\*/g, '').trim()).filter((l) => l.length > 6 && l.length < 220);
}

export async function sendToClaude(prompt) {
  let copied = false;
  try { await navigator.clipboard.writeText(prompt); copied = true; } catch { /* nada */ }
  const url = 'https://claude.ai/new?q=' + encodeURIComponent(prompt);
  window.open(url, '_blank', 'noopener');
  return copied;
}
