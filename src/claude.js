// Pedirle a Claude solo lo que la app no puede hacer sola, con mensajes cortos para que el plan gratuito dure.
// La app arma el mensaje, lo copia y abre un chat nuevo de Claude de la propia persona.

const cut = (t, n) => { const w = t.split(/\s+/); return w.length <= n ? t : w.slice(0, n).join(' ') + ' […]'; };

// Corrección a fondo de una toma: texto (recortado) + una línea de medidas + pedido de respuesta breve.
export function correctionPrompt(a, sc) {
  let text = a.words.map((w) => w.w).join(' ');
  if (text.split(/\s+/).length > 230) {
    // si es largo, mando solo las frases más flojas para gastar menos
    const weak = [...a.sentences].sort((x, y) => (y.fillers + y.hesit) - (x.fillers + x.hesit)).slice(0, 4).sort((x, y) => x.t0 - y.t0);
    text = weak.map((s) => s.text).join(' […] ');
  }
  const top = {}; a.fillers.filter((f) => f.kind !== 'estirada').forEach((f) => { top[f.label] = (top[f.label] || 0) + 1; });
  const fl = Object.entries(top).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, v]) => `${k}×${v}`).join(', ') || 'ninguna';
  const met = `${Math.round(a.talkDur)} s; ${a.rate.wpm || '?'} ppm; muletillas: ${fl}; pausas a mitad de frase: ${a.pauses.filter((p) => p.kind !== 'entre ideas').length}; tono ${a.pitch.sdSt < 2 ? 'plano' : 'variado'}; finales que suben: ${a.finals.rising}/${a.finals.statements}; puntaje ${sc.general}/100.`;
  return `Eres mi coach de oratoria. Responde en español, en máximo 170 palabras, sin saludo ni introducción.
Esto dije (transcrito automáticamente, puede tener errores): "${cut(text, 260)}"
Medidas de mi app: ${met}
Dame: 1) mi texto mejorado, con mis mismas ideas y mi estilo; 2) dos consejos concretos, cada uno citando mis palabras exactas; 3) un ejercicio de 1 minuto para mi punto más flojo.`;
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
