// Pedirle a Claude solo lo que la app no puede hacer sola, con mensajes cortos para que el plan gratuito dure.
// La app arma el mensaje, lo copia y abre un chat nuevo de Claude de la propia persona.

const cut = (t, n) => { const w = t.split(/\s+/); return w.length <= n ? t : w.slice(0, n).join(' ') + ' […]'; };

// Corrección a fondo de una toma: texto (recortado) + una línea de medidas + pedido de respuesta breve.
export function correctionPrompt(a, sc, ctx = {}, sum = null) {
  let text = a.words.map((w) => w.w).join(' ');
  if (text.split(/\s+/).length > 230) {
    // si es largo, mando solo las frases más flojas para gastar menos
    const weak = [...a.sentences].sort((x, y) => (y.fillers + y.hesit) - (x.fillers + x.hesit)).slice(0, 4).sort((x, y) => x.t0 - y.t0);
    text = weak.map((s) => s.text).join(' […] ');
  }
  const top = {}; a.fillers.filter((f) => f.kind !== 'estirada').forEach((f) => { top[f.label] = (top[f.label] || 0) + 1; });
  const fl = Object.entries(top).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, v]) => `${k}×${v}`).join(', ') || 'ninguna';
  const met = `${Math.round(a.talkDur)} s; ${a.rate.wpm || '?'} ppm; muletillas: ${fl}; pausas a mitad de frase: ${a.pauses.filter((p) => p.kind !== 'entre ideas').length}; tono ${a.pitch.sdSt < 2 ? 'plano' : 'variado'}; finales que suben: ${a.finals.rising}/${a.finals.statements}; puntaje ${sc.general}/100.`;
  const TN = { general: 'una charla', exposicion: 'una exposición', entrevista: 'una entrevista', motivacional: 'un discurso motivador', venta: 'presentar un proyecto', debate: 'un debate', historia: 'contar una historia', conversacion: 'una conversación' };
  const sit = `${TN[ctx.type] || 'una charla'}${ctx.topic ? ` sobre "${cut(ctx.topic, 14)}"` : ''}`;
  const found = sum && sum.fixes && sum.fixes.length ? ` Mi app ya detectó: ${sum.fixes.map((f) => f.title).join('; ')}.` : '';
  return `Eres mi coach de oratoria. Responde en español, en máximo 170 palabras, sin saludo ni introducción.
Situación: ${sit}.
Esto dije (transcrito automáticamente, puede tener errores): "${cut(text, 260)}"
Medidas de mi app: ${met}${found}
No repitas lo que mi app ya detectó. Dame: 1) mi texto mejorado para esa situación, con mis mismas ideas; 2) qué tan claro y convincente es mi mensaje y qué le falta, citando mis palabras exactas; 3) un consejo sobre el orden de mis ideas o mis argumentos.`;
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
