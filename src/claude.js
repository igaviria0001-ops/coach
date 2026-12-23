// Pedirle a Claude solo lo que la app no puede hacer sola, con mensajes cortos para que el plan gratuito dure.
// La app arma el mensaje, lo copia y abre un chat nuevo de Claude de la propia persona.

const cut = (t, n) => { const w = t.split(/\s+/); return w.length <= n ? t : w.slice(0, n).join(' ') + ' […]'; };

// Corrección a fondo de una toma: todo el contexto que la app ya sacó, en pocas palabras, para que Claude complemente
// (lo que la app no puede juzgar: si las ideas convencen, si el razonamiento se sostiene, cómo quedaría mejor dicho).
const DN = { fluidez: 'fluidez', ritmo: 'ritmo', voz: 'voz', claridad: 'claridad', vocabulario: 'vocabulario', estructura: 'estructura', coherencia: 'coherencia', registro: 'registro', seguridad: 'seguridad', publico: 'público' };
const MN = { improvisado: 'improvisado', preparado: 'preparado', leido: 'leído en voz alta' };
export function correctionPrompt(a, D, ctx = {}, R = null, hist = []) {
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
  const goods = R && R.S ? R.S.goods.map((f) => f.title) : [];
  const L = R && R.L && R.L.ok ? R.L : null;
  const extra = L ? `; palabras clave: ${L.keywords.slice(0, 4).map((k) => k.form).join(', ') || '—'}; registro ${L.register.label}; ${L.nConnTypes} tipos de conectores` : '';
  const histTxt = hist.length ? `\nSe repite en mis últimas tomas: ${hist.join('; ')}.` : '';
  return `Eres mi coach de oratoria. Responde en español, en máximo 230 palabras, sin saludo ni introducción.
Situación: ${sit}. Hablé ${Math.round(a.talkDur)} s a ${a.rate.wpm || '?'} palabras por minuto${extra}.
Mi app ya midió (0 a 100): ${dims || 'sin datos'}. General ${D ? D.general : '?'}.
Ya me corrigió: ${[...fixes, ...more].join('; ') || 'nada importante'}. Lo que hago bien: ${goods.join('; ') || '—'}.${histTxt}
Transcripción automática (puede tener errores; [ ] = muletilla, / = pausa larga): "${text}"
No repitas lo que mi app ya dijo. Compleméntalo:
1) Mi discurso reescrito para esa situación: mis mismas ideas, mejor orden, mejores conectores y palabras, sin muletillas.
2) Lo que una app no puede juzgar: si mis ideas convencen, si hay contradicciones o razones débiles, si el ejemplo sirve y qué le falta al mensaje. Cita mis palabras.
3) Tres ajustes concretos para mi próxima toma.`;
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
