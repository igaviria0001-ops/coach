// Coach de oratoria: pantallas y flujo. Todo corre en el equipo; Claude solo si la persona lo pide.
import { Recorder, decodeFile, wavBlob } from './recorder.js';
import { analyze } from './analysis.js';
import { scores, feedback, baseline } from './score.js';
import { liveStart, liveStop, liveDrop } from './asr.js';
import { NATIVE, transcribe, ENGINES, autoEngine, parakeetCached, whisperCached, voskDoubt, isPhone, warmup, prepareEngine, applyMlCfg, whSize, checkCrash } from './asr.js';
import * as ML from './ml.js';
import { deviceInfo, trailStart, trailStep, trailEnd, lastTrail, totalMem } from './diag.js';
const { onMem } = ML;
import { EXERCISES, CATEGORIES, findPrompt, palabrasEval, promptInfo } from './exercises.js';
import { WORK_GROUPS } from './work.js';
import { CATALOG } from './fillers.js';
import { pick } from './content.js';
import { freshTopic } from './topics.js';
import { semAnalyze, semUnits, embed, semCached, semWarmup, prepareSem } from './sem.js';
import { icon, orb, CAT_ICON } from './ui.js';
import { MODES } from './lexicon.js';
import { correctionPrompt, questionsPrompt, parseList, sendToClaude } from './claude.js';
import * as store from './store.js';
import { reportHTML, bindReport } from './report.js';
import { fullReport, storedScores, legacyFeedback, DIMS, CATS, trainPlan } from './insights.js';
import { loadFreq, TYPES } from './lexicon.js';

const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let S = store.settings();
// Desde esta versión el Equilibrado es el motor para todo (celular y computador)
if (!S.v2) { S.engine = 'auto'; S.askedWh = false; S.v2 = true; store.saveSettings(S); }
let sessions = [];
// Diagnóstico (solo para pruebas): ?diag=1 muestra la memoria de los modelos; ?phone=1 simula un celular; ?wh=base usa el Whisper liviano
{ const q = new URLSearchParams(location.search); for (const [k, ls] of [['diag', 'diag'], ['phone', 'force-phone']]) if (q.has(k)) { if (q.get(k) === '1') localStorage.setItem(ls, '1'); else localStorage.removeItem(ls); } if (q.has('wh')) localStorage.setItem('wh-size', ['base', 'q4'].includes(q.get('wh')) ? q.get('wh') : 'small'); if (q.has('split')) { if (q.get('split')) localStorage.setItem('ml-split', q.get('split')); else localStorage.removeItem('ml-split'); } if (q.has('ts')) { if (q.get('ts')) localStorage.setItem('ml-ts', q.get('ts')); else localStorage.removeItem('ml-ts'); } if (q.has('opt')) { if (q.get('opt')) localStorage.setItem('ml-opt', q.get('opt')); else localStorage.removeItem('ml-opt'); } if (q.has('noprepack')) { if (q.get('noprepack') === '1') localStorage.setItem('ml-noprepack', '1'); else localStorage.removeItem('ml-noprepack'); } applyMlCfg(); }
const MB = (b) => Math.round((b || 0) / 1048576);
let memTot = 0, memTotPeak = 0, curStage = '';
onMem((now, peak) => {
  trailStep(curStage, { wasm: MB(now), pico: MB(peak), total: MB(memTot) });
  if (localStorage.getItem('diag') !== '1') return;
  let d = document.getElementById('diag'); if (!d) { d = document.createElement('div'); d.id = 'diag'; d.style.cssText = 'position:fixed;left:6px;top:6px;z-index:99;background:#000c;color:#0f0;font:12px monospace;padding:4px 6px;border-radius:6px'; document.body.appendChild(d); }
  d.textContent = `wasm ${MB(now)} · pico ${MB(peak)} · total ${MB(memTot)} (pico ${MB(memTotPeak)}) · ${whSize()} · ${isPhone() ? 'cel' : 'pc'}`;
});
// Memoria total (página + trabajadores) mientras analiza
setInterval(async () => { if (!document.body.classList.contains('working')) return; const b = await totalMem(); if (b) { memTot = b; if (b > memTotPeak) memTotPeak = b; trailStep(curStage, { wasm: MB(ML.memNow), total: MB(b) }); } }, 3000);
// Instalar la app: Android y computador usan el aviso del navegador; en iPhone se explica cómo agregarla
let installEvt = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; document.querySelectorAll('.inst').forEach((b) => { b.hidden = false; }); });
addEventListener('appinstalled', () => { installEvt = null; document.querySelectorAll('.inst').forEach((b) => { b.hidden = true; }); toast('App instalada'); });
const installBtn = (cls = '') => (standalone() || NATIVE ? '' : `<button class="btn small inst ${cls}" data-act="install">${icon('upload')} Instalar</button>`);
async function doInstall() {
  if (installEvt) { installEvt.prompt(); const r = await installEvt.userChoice.catch(() => null); if (r && r.outcome === 'accepted') installEvt = null; return; }
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const msg = ios ? 'En Safari, toca el botón Compartir (el cuadrado con la flecha hacia arriba) y luego "Agregar a inicio". Si estás en otro navegador, abre esta página en Safari. Usa siempre el ícono de la pantalla de inicio: así el iPhone guarda los modelos de forma permanente y no los borra si pasas días sin abrir la app.' : 'Abre el menú del navegador (los tres puntos ⋮) y elige "Instalar app" o "Agregar a la pantalla de inicio". Si no aparece, recarga la página y vuelve a tocar Instalar.';
  await confirmView('Instalar el Coach', msg, 'Entendido', 'Cerrar');
}
let current = null; // flujo de ejercicio en curso
const toast = (m, ms = 2600) => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), ms); };
const engineNow = () => (S.engine === 'auto' || (NATIVE && !['whisper', 'none'].includes(S.engine)) ? autoEngine() : S.engine);
const fmtDate = (d) => new Date(d).toLocaleDateString('es', { day: 'numeric', month: 'short' });
const fmtWhen = (d) => { const x = new Date(d), t = x.toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' }); return x.toDateString() === new Date().toDateString() ? `hoy ${t}` : `${fmtDate(d)} ${t}`; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

async function refresh() { sessions = await store.listSessions(); }
const freqReady = loadFreq();
// Puntajes y resumen completos (voz + lenguaje) para guardar con la toma
async function finalize(a, ctx, sem = null) { await freqReady; const R = fullReport(a, { ...ctx, sem }); return { scores: storedScores(R.D), feedback: legacyFeedback(R.S) }; }
// Analizador de sentido: vectores de cada idea y del tema (se guardan con la toma). Si falla o no hay red, sigue sin él.
async function semFor(a, ctx, onStatus) {
  if (!a.hasWords || ctx.mode === 'leido' || semUnits(a).length < 1) return null;
  try { return await semAnalyze(a, ctx.topic || '', onStatus); } catch (e) { console.warn('Analizador de sentido no disponible', e); return null; }
}
const DONE_KEY = (s) => s.scores && (s.kind === 'libre' || s.kind === 'archivo' || s.ex);
const lastLibre = (id = null) => (id && sessions.find((s) => s.id === id && s.analysis && s.analysis.hasWords)) || [...sessions].reverse().find((s) => s.analysis && s.analysis.hasWords && s.analysis.sentences && s.analysis.sentences.length);
const streak = () => { const days = new Set(sessions.map((s) => new Date(s.date).toDateString())); let n = 0; const d = new Date(); if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1); while (days.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); } return n; };

// ---------- navegación ----------
const ROUTES = { trabajo: workView, equipo: equipoView, inicio: home, ejercicios: exercisesView, progreso: progressView, ajustes: settingsView, historial: historyView, preparar: prepView };
function nav(active) {
  return `<nav class="tabs">${[['inicio', 'Inicio', 'home'], ['ejercicios', 'Entrenar', 'train'], ['progreso', 'Progreso', 'chart'], ['ajustes', 'Ajustes', 'gear']].map(([k, l, ic]) => `<a href="#${k}" class="${active === k ? 'on' : ''}">${icon(ic)}<span>${l}</span></a>`).join('')}</nav>`;
}
function route() {
  document.body.classList.remove('working');
  if (current && current.busy) return;
  if (current && current.rep) { current.rep.stop(); current = null; }
  const h = (location.hash || '#inicio').slice(1); const [r, arg] = h.split('/');
  if (r === 'sesion' && arg) return sessionView(arg);
  (ROUTES[r] || home)();
  if (r === 'ajustes') showStorage();
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route);

// ---------- inicio ----------
const libres = () => sessions.filter((s) => s.scores && (s.kind === 'libre' || s.kind === 'archivo'));
// Promedio de las áreas en las últimas tomas (para comparar y elegir el entrenamiento del día)
function recentAvg(n = 5, exclude = null) {
  const L = libres().filter((s) => s.id !== exclude).slice(-n); if (!L.length) return null;
  const out = {}; for (const k of ['general', ...DIMS.map((d) => d.id)]) { const v = L.map((s) => s.scores[k]).filter((x) => x != null); if (v.length) out[k] = Math.round(v.reduce((x, y) => x + y, 0) / v.length); }
  return out;
}
// Qué área entrenar hoy: la más floja de tus últimas tomas, con un entrenamiento distinto al de ayer
const DIM_EX = { fluidez: ['minuto', 'cambia', 'sinconector'], ritmo: ['ritmo', 'pausas', 'trabalenguas'], voz: ['intenciones', 'clave', 'proyeccion'], claridad: ['precision', 'nino', 'concision'], vocabulario: ['sinonimos', 'precision', 'nino'], estructura: ['apertura', 'cierre', 'prep', 'ascensor'], coherencia: ['conectores', 'coherencia', 'contrario'], registro: ['registro', 'experto'], seguridad: ['experto', 'seguridad', 'rapidas'], publico: ['publico', 'vende'] };
function todayPlan() {
  // Primero, el plan de tu última toma libre: el siguiente ejercicio que todavía no hayas hecho desde entonces
  try {
    const L0 = libres(); const lr = L0[L0.length - 1];
    if (lr && lr.analysis) {
      const R = fullReport(lr.analysis, { ...(lr.ctx || {}), sem: lr.sem || null }); const P = trainPlan(R.F, R.D, (x) => !!EXERCISES[x]);
      const done = new Set(sessions.filter((x) => x.date > lr.date).map((x) => x.kind));
      const it = P.find((x) => !done.has(x.ex));
      if (it) return { ex: it.ex, dim: it.dim, why: `De tu última toma libre: ${it.why.charAt(0).toLowerCase() + it.why.slice(1)}.` };
    }
  } catch (e) { void e; }
  const avg = recentAvg(4); const recent = sessions.slice(-6).map((s) => s.kind);
  if (!avg) return { ex: 'libre', dim: null, why: 'Haz tu primera toma libre: con ella la app conoce tu forma de hablar y arma tu plan.' };
  const dims = DIMS.map((d) => d.id).filter((k) => avg[k] != null).sort((x, y) => avg[x] - avg[y]);
  const dim = dims[0]; const opts = (DIM_EX[dim] || ['minuto']).filter((x) => EXERCISES[x]);
  const ex = opts.find((x) => !recent.includes(x)) || opts[Math.floor(Math.random() * opts.length)];
  return { ex, dim, why: `${DIMS.find((d) => d.id === dim).name} es tu área más baja en las últimas tomas (${avg[dim]}).` };
}
function home() {
  const L = libres(); const last = L[L.length - 1]; const avg = recentAvg(5);
  const today = sessions.filter((s) => new Date(s.date).toDateString() === new Date().toDateString()).reduce((a, s) => a + (s.seconds || 0), 0) / 60;
  const plan = todayPlan(); const pe = EXERCISES[plan.ex];
  const minis = avg ? DIMS.filter((d) => avg[d.id] != null).slice(0, 10).map((d) => `<div class="mini"><i><b style="width:${avg[d.id]}%"></b></i>${esc(d.name)}</div>`).join('') : '';
  app.innerHTML = `
  <header class="top"><div><p class="kicker">Coach de oratoria</p><h1>${last ? 'Hola de nuevo' : 'Habla mejor'}</h1></div>
    <div class="badges">${installBtn()}<span class="badge">${icon('fire')} ${streak()}</span><span class="badge">${icon('clock')} ${today.toFixed(0)}/${S.minutesGoal} min</span></div></header>
  ${last ? `<section class="card hero2">${orb(avg.general, 118, 'nivel')}<div><h2>${avg.general >= 80 ? 'Vas muy bien' : avg.general >= 65 ? 'Vas mejorando' : 'Estás construyendo tu base'}</h2><p class="sub">Promedio de tus últimas ${Math.min(5, L.length)} tomas.</p><div class="minis">${minis}</div></div></section>`
    : `<section class="card"><h2>Tu entrenador de voz, en tu teléfono</h2><p class="sub">Grabas, la app escucha cómo hablas (muletillas, ritmo, tono, vocabulario, coherencia) y te dice qué mejorar con los momentos exactos para escucharlo. Todo queda en tu equipo.</p></section>`}
  ${localStorage.getItem('mem-back') === '1' ? `<section class="card"><h3>${icon('shield')} Volviste al Equilibrado completo</h3><p class="hint">Encontré por qué se cerraba: ahora el motor escucha y escribe por partes, y usa menos de la mitad de memoria. Ya no hace falta la versión liviana.</p><button class="btn ghost" data-act="okback">Entendido</button></section>` : ''}
  ${localStorage.getItem('mem-fallback') === '1' ? `<section class="card"><h3>${icon('shield')} Ajusté el motor a tu celular</h3><p class="hint">El navegador cerró la app dos veces por falta de memoria mientras escuchaba. Ahora uso la versión liviana del Equilibrado, que gasta menos de la mitad. Entiende un poco menos; puedes volver a la completa en Ajustes.</p><button class="btn ghost" data-act="okfallback">Entendido</button></section>` : ''}
  ${store.pendingMeta() ? `<section class="card warn"><h3>${icon('wave')} Tu última toma quedó guardada</h3><p class="hint">${(() => { const m = store.pendingMeta(); return m && m.built && m.n < m.built.takes.length ? 'Tu entrenamiento quedó a medias, pero lo que grabaste está a salvo. Sigue desde la toma que falta.' : 'El análisis no alcanzó a terminar, pero tu grabación está a salvo.'; })()}</p><div class="row2"><button class="btn primary" data-act="resume">Analizarla ahora</button><button class="btn ghost" data-act="dropPending">Descartarla</button></div></section>` : ''}
  ${!appReady() && engineNow() !== 'none' && engineNow() !== 'vosk' ? `<a class="card today" href="#preparar" style="text-decoration:none"><span class="ic">${icon('upload')}</span><span><b>Prepara la app (recomendado)</b><span class="t">Descarga los modelos una vez, con wifi: análisis más rápidos y sin errores.</span></span></a>` : ''}
  <button class="mic" data-go="ex:libre"><span class="orb-s">${icon('mic')}</span><span><b>Hablar libre</b><span class="t">Un tema nuevo cada vez, o el tuyo. Tu informe completo.</span></span></button>
  <section class="card"><p class="kicker">Entrenamiento de hoy</p><button class="today" data-go="ex:${plan.ex}" style="background:none;border:none;padding:0;color:inherit"><span class="ic">${icon(CAT_ICON[(CATEGORIES.find((c) => c.ids.includes(plan.ex)) || {}).id] || 'train')}</span><span><b>${esc(pe.name)}</b><span class="t">${esc(pe.trains)} · ${pe.min} min</span></span><p class="why">${esc(plan.why)}</p></button></section>
  <section class="quick"><button class="qa" data-act="surprise">${icon('shuffle')}<b>Sorpresa</b><span>Un entrenamiento al azar que no hayas hecho hace poco</span></button><button class="qa" data-act="file">${icon('upload')}<b>Analizar un audio</b><span>Un video o audio que ya grabaste</span></button></section>
  <a class="card today" href="#trabajo" style="text-decoration:none"><span class="ic">${icon('case')}</span><span><b>Comunicación en el trabajo</b><span class="t">Entrevistas, malas noticias, reuniones, clientes y más, con su contexto real.</span></span></a>
  <input type="file" id="file" accept="audio/*,video/*" hidden>
  ${(() => { const r = [...sessions].reverse().find((x) => x.scores && x.analysis); if (!r) return ''; const nm = r.kind === 'libre' ? 'Hablar libre' : r.kind === 'archivo' ? 'Audio importado' : (EXERCISES[r.kind] || {}).name || 'Toma'; const w = r.feedback && r.feedback.worst; return `<section class="card"><p class="kicker">Tu última toma · ${esc(nm)} · ${esc(fmtWhen(r.date))}</p>${w ? `<p><b>Lo que más te frenó:</b> ${esc(w.text)}</p>` : '<p>No encontré nada importante que corregir.</p>'}<a class="btn small" href="#sesion/${r.id}">Ver el informe de esa toma</a></section>`; })()}
  <section class="stats3"><div><b>${streak()}</b><span>días seguidos</span></div><div><b>${sessions.length}</b><span>tomas</span></div><div><b>${Math.round(sessions.reduce((a, s) => a + (s.seconds || 0), 0) / 60)}</b><span>minutos</span></div></section>
  ${nav('inicio')}`;
}

// ---------- ejercicios ----------
const NEW_EX = new Set(['contrario', 'nino', 'experto', 'historia3', 'vende', 'rapidas', 'ascensor', 'sinconector']);
function exercisesView(filter = S.exCat || 'all') {
  const cats = CATEGORIES.filter((c) => filter === 'all' || c.id === filter);
  app.innerHTML = `<header class="bar"><p class="kicker">Entrenar</p><h1>Elige qué practicar</h1><p class="sub">${Object.keys(EXERCISES).filter((k) => !EXERCISES[k].work).length} entrenamientos y miles de temas que no se repiten. Cada uno mide si mejoraste.</p></header>
  <a class="card today" href="#trabajo" style="text-decoration:none"><span class="ic">${icon('case')}</span><span><b>Comunicación en el trabajo</b><span class="t">Sección aparte: situaciones laborales reales.</span></span></a>
  <div class="chipbar"><button class="chip ${filter === 'all' ? 'on' : ''}" data-cat="all">Todos</button>${CATEGORIES.map((c) => `<button class="chip ${filter === c.id ? 'on' : ''}" data-cat="${c.id}">${esc(c.name)}</button>`).join('')}</div>
  ${cats.map((c) => `<p class="catt">${icon(CAT_ICON[c.id] || 'train')} ${esc(c.name)}</p><div class="tiles">${c.ids.map((id) => { const e = EXERCISES[id]; const best = sessions.filter((s) => s.kind === id && s.ex).map((s) => s.ex.score); return `<button class="tile ${!best.length && NEW_EX.has(id) ? 'new' : ''}" data-go="ex:${id}"><span class="ic">${icon(CAT_ICON[c.id] || 'train')}</span><b>${esc(e.name)}</b><span>${esc(e.trains)} · ${e.min} min</span>${best.length ? `<span class="best">${Math.max(...best)}</span>` : ''}</button>`; }).join('')}</div>`).join('')}
  ${nav('ejercicios')}`;
}

// ---------- comunicación en el trabajo (sección aparte) ----------
const backOf = (id) => (EXERCISES[id] && EXERCISES[id].work ? '#trabajo' : '#ejercicios');
const backName = (id) => (EXERCISES[id] && EXERCISES[id].work ? 'Trabajo' : 'Entrenar');
const LEVELS = { estudiante: 'Estudiante o primer empleo', profesional: 'Profesional', lider: 'Líder o jefe', independiente: 'Independiente' };
function workView() {
  const w = S.work || {};
  const best = (id) => { const b = sessions.filter((x) => x.kind === id && x.ex).map((x) => x.ex.score); return b.length ? Math.max(...b) : null; };
  app.innerHTML = `<header class="bar"><a href="#inicio" class="back">${icon('back')} Inicio</a><p class="kicker">Sección aparte</p><h1>Comunicación en el trabajo</h1><p class="sub">Situaciones reales con su contexto: con quién hablas, qué pasa y qué tienes que lograr. La app evalúa lo que se espera en cada una (por ejemplo, que una mala noticia llegue pronto y clara) y el mensaje para Claude lo juzga como lo haría un jefe, un reclutador o un cliente.</p></header>
  <details class="card"${w.role ? '' : ' open'}><summary><b>Tu trabajo</b> <span class="hint">${w.role ? '· ' + esc(w.role) : '· opcional, para personalizar'}</span></summary>
    <label class="lbl" for="wrole">Tu puesto, o el que buscas</label><input id="wrole" class="inp" maxlength="60" value="${esc(w.role || '')}" placeholder="Ej.: analista de datos, docente, vendedor">
    <label class="lbl" for="wfield">Sector</label><input id="wfield" class="inp" maxlength="60" value="${esc(w.field || '')}" placeholder="Ej.: educación, salud, tecnología">
    <label class="lbl">Tu momento</label><div class="seg" id="wlevel">${Object.entries(LEVELS).map(([k, l]) => `<button data-v="${k}" class="${w.level === k ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>
    <p class="hint">Se usa en las entrevistas y en el mensaje para Claude. Queda solo en tu equipo.</p>
    <button class="btn" data-act="savework">Guardar</button></details>
  ${WORK_GROUPS.map((g) => `<p class="catt">${icon('case')} ${esc(g.name)}</p><div class="tiles">${g.ids.map((id) => { const e = EXERCISES[id]; const b = best(id); return `<button class="tile" data-go="ex:${id}"><span class="ic">${icon('case')}</span><b>${esc(e.name)}</b><span>${esc(e.trains)} · ${e.min} min</span>${b != null ? `<span class="best">${b}</span>` : ''}</button>`; }).join('')}</div>`).join('')}
  ${nav('ejercicios')}`;
}

// ---------- flujo de un ejercicio ----------
async function startExercise(id, opts = {}) {
  const e = EXERCISES[id];
  // Nunca se pisa una toma sin analizar: primero se decide qué hacer con ella
  if (store.pendingMeta()) {
    const ok = await confirmView('Tienes una toma sin analizar', 'Tu última grabación está guardada porque el análisis no alcanzó a terminar. ¿La analizo antes de grabar otra?', 'Analizarla ahora', 'Descartarla y grabar otra');
    if (ok) { resumePending(); return; }
    await store.clearPending();
  }
  if (e.options && opts.option == null) return optionsView(id);
  const built = e.build({ last: lastLibre(opts.from), topic: opts.topic, option: opts.option, ownQuestions: S.questions || [], profile: S.work || null });
  if (built.error) { app.innerHTML = `<header class="bar"><a href="${backOf(id)}" class="back">${icon('back')} ${backName(id)}</a><h1>${esc(e.name)}</h1></header><section class="card"><p>${esc(built.error)}</p><button class="btn primary" data-go="ex:libre">Hablar libre</button></section>`; return; }
  current = { id, e, built, i: 0, results: [], opts, run: uid() };
  introView();
}
function optionsView(id) {
  const e = EXERCISES[id];
  app.innerHTML = `<header class="bar"><a href="${backOf(id)}" class="back">${icon('back')} ${backName(id)}</a><h1>${esc(e.name)}</h1><p class="sub">${esc(e.desc)}</p></header>
  <section class="opts">${e.options.map((o) => `<button class="big" data-opt="${id}|${o.id}">${esc(o.label)}${o.id === 'propias' ? `<span>${(S.questions || []).length} guardadas en Ajustes</span>` : ''}</button>`).join('')}</section>`;
}
// Modalidad de cada entrenamiento (el informe juzga distinto lo leído, lo preparado y lo improvisado)
const exMode = (id) => EXERCISES[id].mode || (['ritmo', 'pausas', 'trabalenguas', 'guion', 'clave', 'intenciones', 'escucha', 'vocal', 'proyeccion', 'cambia', 'repite'].includes(id) ? 'leido' : 'improvisado');
function introView() {
  const { e, id } = current;
  const warn = (EXERCISES[id].needsWords && engineNow() === 'none') ? `<p class="hint">${icon('shield')} Este entrenamiento necesita pasar tu voz a texto: actívalo en Ajustes.</p>` : '';
  if (id === 'libre') {
    const mode = current.opts.mode || S.lastMode || 'improvisado'; current.opts.mode = mode;
    const type = current.opts.type || S.lastType || 'general'; current.opts.type = type;
    if (!current.opts.topic) current.opts.topic = (S.topics || []).length && Math.random() < 0.3 ? pick(S.topics) : freshTopic();
    app.innerHTML = `<header class="bar"><a href="#inicio" class="back" data-act="cancel">${icon('back')} Salir</a><p class="kicker">Hablar libre</p><h1>Prepara tu toma</h1></header>
    <section class="card"><label class="lbl">Cómo lo vas a hacer</label><div class="seg" id="imode">${['improvisado', 'preparado'].map((k) => `<button data-v="${k}" class="${k === mode ? 'on' : ''}">${MODES[k].name}</button>`).join('')}</div><p class="seg-d" id="imoded">${esc(MODES[mode].desc)} ${mode === 'improvisado' ? 'La app es más paciente con las pausas y te pide una idea clara con razón y ejemplo.' : 'La app espera un buen inicio, un cierre claro y menos dudas.'}</p></section>
    ${mode === 'improvisado' && !current.opts.own ? `<section class="card"><label class="lbl">Tema</label><p><b>Sorpresa.</b> Lo vas a ver y oír justo al empezar, con 3 segundos para pensar, como en una improvisación de verdad.</p><button class="btn ghost small" data-act="owntopic">${icon('edit')} Prefiero elegir o escribir mi tema</button></section>`
      : `<section class="card"><label class="lbl" for="topic">Tema</label><div class="topicbox"><textarea id="topic" class="inp" rows="2" maxlength="160">${esc(current.opts.topic)}</textarea><button class="dice" data-act="dice" aria-label="Otro tema">${icon('dice')}</button></div><p class="hint">Toca el dado para otro tema, o escribe el tuyo: la app mide si te mantienes en él.</p></section>`}
    <section class="card"><label class="lbl">Tipo de discurso</label><div class="typegrid" id="itype">${Object.entries(TYPES).filter(([, t]) => !t.hidden).map(([k, t]) => `<button data-v="${k}" class="${k === type ? 'on' : ''}">${esc(t.name)}</button>`).join('')}</div></section>
    ${warn}<button class="btn primary wide" data-act="begin">${icon('mic')} Empezar</button>`;
    return;
  }
  const n = current.built.takes.length;
  const wk = current.built.work;
  app.innerHTML = `<header class="bar"><a href="${backOf(id)}" class="back" data-act="cancel">${icon('back')} Salir</a><p class="kicker">${esc(e.trains)}</p><h1>${esc(e.name)}</h1></header>
  ${wk ? `<section class="card"><p class="kicker">La situación</p><div class="brief">${wk.who ? `<p><b>Con quién hablas:</b> ${esc(wk.who)}</p>` : ''}${wk.sit ? `<p><b>Qué pasa:</b> ${esc(wk.sit)}</p>` : ''}${wk.goal ? `<p><b>Tu objetivo:</b> ${esc(wk.goal)}</p>` : ''}</div>${wk.steps ? `<p class="lbl">Lo que se espera en esta situación</p><ol class="steps">${wk.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}<p class="hint">${exMode(id) === 'improvisado' ? 'La pregunta o lo que te dicen lo vas a oír al empezar, como en la vida real.' : 'Tómate el tiempo que necesites para pensar antes de empezar.'}${n > 1 ? ' Después la otra persona reacciona y tú le respondes.' : ''}</p></section>` : ''}
  <section class="card"><p>${esc(e.desc)}</p><div class="chips" style="margin-top:10px"><span class="chip">${n > 1 ? `${n} tomas cortas` : 'Una toma'}</span><span class="chip">${e.min} min</span><span class="chip">${esc((MODES[exMode(id)] || MODES.improvisado).name)}</span></div></section>
  ${warn}<button class="btn primary wide" data-act="begin">${icon('mic')} Empezar</button>`;
}
// En lo improvisado, el tema se descubre al empezar: la app lo dice en voz alta, lo muestra en ese momento y da 3 segundos para pensar
const isImpro = () => current && (current.id === 'libre' ? current.opts.mode === 'improvisado' && !current.opts.own : exMode(current.id) === 'improvisado');
function takeView() {
  const { built, i } = current; const t = built.takes[i];
  warmup(engineNow()); semWarmup();
  current.veil = isImpro() && !t.karaoke && /class="(topic|chips)/.test(t.html || '');
  app.innerHTML = `<header class="bar slim"><span class="step">${esc(t.title)}</span><span class="count">${i + 1}/${built.takes.length}</span></header>
  <section class="stage${current.veil ? ' veiled' : ''}" id="stage">${t.karaoke ? `<p class="read karaoke">${t.karaoke.map((k, j) => `<span data-k="${j}">${esc(k.w)}</span>`).join(' ')}</p>` : current.veil ? `<p class="veil">${icon('shuffle')}<b>Tema sorpresa</b><span>Toca el botón: te lo digo, lo ves y tienes 3 segundos para pensar antes de que empiece a grabar.</span></p>` : t.html || ''}</section>
  <section class="meters" id="meters" hidden>
    <div class="m"><span>Volumen</span><div class="vu"><i id="vu"></i></div></div>
    <div class="m"><span>Ritmo</span><b id="sps">–</b></div>
    <div class="m"><span>Tono</span><canvas id="pc" width="160" height="36"></canvas></div>
    ${t.liveCount ? '<div class="m"><span>"Eh"</span><b id="eh">0</b></div>' : ''}
  </section>
  <div class="rec-zone"><p class="timer" id="timer">${t.seconds ? `${t.seconds} s` : ''}</p>
  <button class="rec" id="recbtn" data-act="rec" aria-label="Grabar"><span></span></button><p class="hint" id="rechint">${current.veil ? 'Toca para descubrir el tema' : t.speakFirst ? 'Toca para escuchar y luego responde' : 'Toca para grabar'}</p></div>`;
}
async function beginTake() {
  const { built, i } = current; const t = built.takes[i];
  const btn = $('#recbtn'), hint = $('#rechint');
  if (current.rec) return stopTake();
  if (current.reveal) return;
  if (current.veil) {
    current.reveal = true; btn.disabled = true; hint.textContent = 'Escucha…';
    const st = $('#stage'); const show = () => { if (st && st.classList.contains('veiled')) { st.classList.remove('veiled'); st.innerHTML = t.html || ''; st.classList.add('pop'); } };
    const box = document.createElement('div'); box.innerHTML = t.html || ''; const tp = box.querySelector('.topic');
    const say = t.speakFirst || (tp ? tp.textContent : box.textContent).trim();
    if ('speechSynthesis' in window && say) {
      await new Promise((res) => { const u = new SpeechSynthesisUtterance(say); u.lang = 'es'; const v = speechSynthesis.getVoices().find((x) => /^es/i.test(x.lang)); if (v) u.voice = v; u.rate = 1.05; u.onstart = show; u.onend = res; u.onerror = res; speechSynthesis.cancel(); speechSynthesis.speak(u); setTimeout(show, 900); setTimeout(res, Math.min(12000, 1800 + say.length * 85)); }); // por si el teléfono no avisa que terminó de hablar
    }
    show();
    for (let k = 3; k >= 1; k--) { if (!current || !current.reveal) return; hint.textContent = `Piensa… ${k}`; await new Promise((r) => setTimeout(r, 1000)); }
    if (!current) return;
    current.veil = false; current.reveal = false; btn.disabled = false;
    t.spoken = true;
  }
  if (t.speakFirst && !t.spoken && 'speechSynthesis' in window) {
    hint.textContent = 'Escucha…'; btn.disabled = true;
    await new Promise((res) => { const u = new SpeechSynthesisUtterance(t.speakFirst); u.lang = 'es'; const v = speechSynthesis.getVoices().find((x) => /^es/i.test(x.lang)); if (v) u.voice = v; u.rate = 1; u.onend = res; u.onerror = res; speechSynthesis.cancel(); speechSynthesis.speak(u); setTimeout(res, 20000); });
    btn.disabled = false;
  }
  const live = t.liveCount ? (S.liveFiller === 'off' ? 'count' : S.liveFiller) : S.liveFiller;
  const pc = $('#pc'); const pctx = pc && pc.getContext('2d'); const pitchHist = [];
  const rec = new Recorder({ filler: live === 'count' ? 'count' : live, onLive: (d) => {
    const vu = $('#vu'); if (vu) vu.style.width = Math.max(0, Math.min(100, (d.db + 60) * 1.8)) + '%';
    const sp = $('#sps'); if (sp) sp.textContent = d.sps ? d.sps.toFixed(1) + ' síl/s' : '–';
    const eh = $('#eh'); if (eh) eh.textContent = d.ehCount;
    pitchHist.push(d.hz); if (pitchHist.length > 80) pitchHist.shift();
    if (pctx) { pctx.clearRect(0, 0, 160, 36); pctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--accent'); pctx.lineWidth = 2; pctx.beginPath(); let started = false; pitchHist.forEach((hz, k) => { if (!hz) { started = false; return; } const y = 36 - Math.max(2, Math.min(34, (12 * Math.log2(hz / 70)) * 1.3)); const x = k * 2; if (!started) { pctx.moveTo(x, y); started = true; } else pctx.lineTo(x, y); }); pctx.stroke(); }
    onTick(d.t);
  } });
  try { await rec.start(); } catch (err) { hint.textContent = 'Toca para grabar'; toast(err && err.name === 'NotAllowedError' ? 'Necesito permiso para usar el micrófono.' : 'No pude abrir el micrófono.'); return; }
  current.rec = rec; current.live = (eng0 => (eng0 === 'whisper' && !t.noAsr ? liveStart(rec) : null))(engineNow()); current.busy = true; $('#meters').hidden = false; btn.classList.add('on'); hint.textContent = 'Toca para terminar';
  if (navigator.wakeLock) navigator.wakeLock.request('screen').then((l) => { current.wake = l; }).catch(() => {});
}
function onTick(tt) {
  const { built, i } = current; const t = built.takes[i];
  const tm = $('#timer'); if (tm) tm.textContent = t.seconds ? `${Math.max(0, Math.ceil(t.seconds - tt))} s` : `${Math.floor(tt / 60)}:${String(Math.floor(tt % 60)).padStart(2, '0')}`;
  if (t.karaoke) { let k = -1; t.karaoke.forEach((x, j) => { if (tt >= x.at) k = j; }); if (k !== current.kk) { current.kk = k; document.querySelectorAll('.karaoke span').forEach((s, j) => s.classList.toggle('lit', j <= k)); const el = document.querySelector(`.karaoke span[data-k="${k}"]`); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }
  if (t.words) { const w = [...t.words].reverse().find((x) => tt >= x.at); const el = $('#liveword'); if (el && w && el.textContent !== w.w) { el.textContent = w.w; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); } }
  if (t.prep) { const p = [...t.prep].reverse().find((x) => tt >= x.at); const el = $('#liveword'); const txt = p ? `${p.k}: ${p.hint}` : ''; if (el && el.textContent !== txt) { el.textContent = txt; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); } }
  if (t.seconds && tt >= t.seconds) stopTake();
}
async function stopTake() {
  const rec = current.rec; if (!rec || current.stopping) return; current.stopping = true;
  const t = current.built.takes[current.i];
  const pcm = await rec.stop(); current.rec = null; current.stopping = false; current.busy = false; current.kk = -1;
  const live = current.live; current.live = null;
  if (current.wake) { current.wake.release().catch(() => {}); current.wake = null; }
  if (pcm.length / 16000 < (t.minSec || 1)) { liveDrop(live); toast('La toma quedó muy corta. Intenta otra vez.'); return takeView(); }
  liveStop(live, pcm);
  current.results[current.i] = { pcm, take: t };
  // se guarda apenas termina, por si el navegador se cierra después
  try { await store.savePending({ id: current.id, run: current.run, opts: current.opts, built: current.built }, current.results.map((r) => wavBlob(r.pcm))); } catch (err) { console.warn('No pude guardar la toma', err); toast('Ojo: no pude guardar la grabación en el equipo.', 4000); }
  current.i++;
  if (current.i < current.built.takes.length) return takeView();
  await processAll();
}
// Pantalla de análisis: etapas reales y una barra que avanza con lo que de verdad se está haciendo.
const STAGES = [['asr', 'Escuchando lo que dijiste'], ['voz', 'Midiendo ritmo, pausas y tono'], ['sem', 'Entendiendo el sentido y la coherencia'], ['rep', 'Armando tu informe']];
const W8 = { asr: [0, 78], voz: [78, 84], sem: [84, 97], rep: [97, 100] };
function busyView(title, msg, skip = []) {
  document.body.classList.add('working');
  trailStart({ motor: engineNow(), whisper: whSize(), celular: isPhone(), toma: title });
  app.innerHTML = `<section class="busy"><div class="scan"><i></i><i></i><i></i><b id="busypct">0%</b></div><h2>${esc(title)}</h2><p id="busymsg">${esc(msg || '')}</p><div class="bar-p"><i id="busyp"></i></div>
  <ul class="stages">${STAGES.map(([k, l]) => `<li data-st="${k}" class="${skip.includes(k) ? 'skip' : ''}">${l}</li>`).join('')}</ul></section>`;
}
function busyStage(k, frac = 0, msg) {
  const order = STAGES.map((x) => x[0]); const i = order.indexOf(k);
  document.querySelectorAll('.stages li').forEach((li) => { const j = order.indexOf(li.dataset.st); li.classList.toggle('ok', j < i); li.classList.toggle('on', j === i); });
  const [p0, p1] = W8[k]; const pct = Math.round(p0 + (p1 - p0) * Math.max(0, Math.min(1, frac)));
  curStage = `${pct}% ${msg != null ? msg : (STAGES.find((x) => x[0] === k) || [])[1] || k}`.slice(0, 70); trailStep(curStage, { wasm: MB(ML.memNow) });
  const b = $('#busyp'); if (b) b.style.width = pct + '%'; const t = $('#busypct'); if (t) t.textContent = pct + '%';
  if (msg != null) { const m = $('#busymsg'); if (m) m.textContent = msg; }
}
async function analyzeTake(pcm, take, force, title = 'Analizando tu voz') {
  let eng = force || (take && take.noAsr ? 'none' : engineNow());
  if (eng === 'parakeet' && !parakeetCached() && !S.askedPk) {
    const ok = await confirmView('¿Bajo el reconocedor preciso?', `Pesa unos 700 MB y se baja una sola vez. Conviene con wifi. Si prefieres, uso el equilibrado.`, 'Bajarlo', 'Usar el equilibrado');
    S.askedPk = true; if (!ok) { if (force) return null; S.engine = 'whisper'; eng = 'whisper'; } store.saveSettings(S);
  }
  if (eng === 'whisper' && !whisperCached() && !S.askedWh) {
    const ok = await confirmView('¿Bajo el reconocedor equilibrado?', 'Pesa unos 240 MB y se baja una sola vez; después funciona sin internet. Te entiende muy bien, también en el celular. Conviene con wifi.', 'Bajarlo', 'Usar el rápido');
    S.askedWh = true; if (!ok) { if (force) return null; S.engine = 'vosk'; eng = 'vosk'; } store.saveSettings(S);
  }
  let tr = { words: [], punct: false, engine: eng };
  busyView(title, 'Preparando…', eng === 'none' ? ['asr', 'sem'] : []);
  if (eng !== 'none') {
    busyStage('asr', 0);
    try { tr = await transcribe(eng, pcm, { onStatus: (m) => busyStage('asr', 0, m), onProgress: (p) => busyStage('asr', p) }); }
    catch (err) { console.error(err); trailStep('error: ' + String(err && err.message || err).slice(0, 120), {}); toast('No pude pasar la voz a texto; analizo solo el sonido.', 4000); tr = { words: [], punct: false, engine: 'none' }; }
  }
  busyStage('voz', 0.2, 'Midiendo ritmo, pausas y tono…');
  await new Promise((r) => setTimeout(r, 30));
  const a = analyze(pcm, tr.words, { punct: tr.punct, fillerConfig: { enabled: S.fillers, custom: S.custom } });
  a.engine = tr.engine; a.asrDoubt = tr.engine === 'vosk' && voskDoubt(tr.words);
  busyStage('voz', 1);
  return { a, sc: scores(a) };
}
// Después de la transcripción: el sentido (coherencia) y los puntajes completos
async function deepen(a, ctx) {
  let sem = null;
  if (a.hasWords && ctx.mode !== 'leido') { busyStage('sem', 0.1, semCached() ? 'Entendiendo el sentido de lo que dijiste…' : 'Preparando el analizador de sentido…'); sem = await semFor(a, ctx, (m) => busyStage('sem', 0.3, m)); }
  busyStage('rep', 0.5, 'Armando tu informe…');
  const fin = await finalize(a, ctx, sem); busyStage('rep', 1);
  return { sem, fin };
}
async function processAll() {
  const { id, e, built, results } = current; current.busy = true;
  for (const r of results) Object.assign(r, await analyzeTake(r.pcm, r.take, null, results.length > 1 ? `Analizando la toma ${results.indexOf(r) + 1} de ${results.length}` : 'Analizando tu voz'));
  const seconds = results.reduce((x, r) => x + r.pcm.length / 16000, 0);
  const sid = uid();
  if (id === 'libre') {
    const r = results[0]; const ctx = { type: current.opts.type || 'general', topic: current.opts.topic || '', mode: current.opts.mode || 'improvisado' };
    const { sem, fin } = await deepen(r.a, ctx);
    const s = { id: sid, date: Date.now(), kind: 'libre', topic: ctx.topic, ctx, sem, analysis: r.a, scores: fin.scores, feedback: fin.feedback, seconds, prompt: ctx.topic ? { topics: [ctx.topic], words: [] } : null };
    await store.saveSession(s); await store.saveAudio(sid, wavBlob(r.pcm)); trailEnd(true); await store.clearPending(); await refresh(); current = null; location.hash = '#sesion/' + sid; return;
  }
  const ex = e.evaluate(results, built);
  const main = results[results.length - 1];
  const ctxE = { type: built.ctxType || 'general', topic: built.topic || '', mode: exMode(id) };
  const { sem, fin } = await deepen(main.a, ctxE);
  const s = { id: sid, date: Date.now(), kind: id, ctx: ctxE, sem, analysis: main.a, scores: fin.scores, feedback: fin.feedback, ex: { score: ex.score, lines: ex.lines, metric: ex.metric }, seconds, prompt: promptInfo(built, main.a) };
  // Sección de trabajo: el contexto de la situación y lo que dijiste en cada parte (para el informe y el mensaje para Claude)
  if (built.work) { s.work = { ...built.work, profile: S.work || null }; s.parts = results.map((r, k) => ({ title: built.takes[k].title, said: built.takes[k].speakFirst || '', text: (r.a.words || []).map((w) => w.w).join(' '), dur: Math.round(r.a.talkDur || 0) })); }
  await store.saveSession(s); await store.saveAudio(sid, wavBlob(main.pcm)); trailEnd(true); await store.clearPending(); await refresh();
  const prev = sessions.filter((x) => x.kind === id && x.ex && x.id !== sid).map((x) => x.ex.score);
  current = null;
  app.innerHTML = `<header class="bar"><a href="${backOf(id)}" class="back">${icon('back')} ${backName(id)}</a><p class="kicker">${esc(e.trains)}</p><h1>${esc(e.name)}</h1></header>
  <section class="card result">${orb(ex.score, 150, 'el reto')}<p class="sub" style="margin-top:10px">${prev.length ? `Antes: ${prev[prev.length - 1]} · tu mejor: ${Math.max(...prev)}${ex.score > Math.max(...prev) ? ' · ¡nuevo récord!' : ''}` : 'Primera vez: este es tu punto de partida.'}</p></section>
  <section class="card"><ul class="lines">${ex.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></section>
  ${fin.scores && fin.scores.general != null ? `<section class="card"><p class="hint">Esta nota mide solo el reto (${esc(e.trains.toLowerCase())}). Tu informe completo mide todo lo demás de cómo hablaste: ahí tu nota general fue <b>${fin.scores.general}</b>.</p></section>` : ''}
  <div class="row2"><button class="btn primary" data-go="ex:${id}">${icon('shuffle')} Otra vez, otro tema</button><a class="btn" href="#sesion/${sid}">Ver mi informe</a></div>
  <a class="btn ghost wide" href="${backOf(id)}">${e.work ? 'Otra situación de trabajo' : 'Otro entrenamiento'}</a>`;
}
// Si el reconocedor no entendió bien, se puede volver a transcribir la misma toma con otro motor
function retxCard(a) {
  const others = ['whisper', 'parakeet', 'vosk'].filter((k) => k !== a.engine);
  const btns = others.map((k) => `<button class="btn${a.asrDoubt && k === 'whisper' ? ' primary' : ''}" data-retx="${k}">${esc(ENGINES[k].name)}</button>`).join('');
  if (a.asrDoubt) return `<section class="card warn"><h3>Puede que no te haya entendido bien</h3><p>El reconocedor rápido dudó en muchas palabras, así que las muletillas y el texto pueden estar mal. Vuelve a pasar esta misma toma a texto con otro motor: tus medidas de ritmo, tono y volumen no cambian.</p><div class="row2">${btns}</div></section>`;
  if (a.engine === 'vosk') return `<section class="card warn"><h3>¿El texto es lo que dijiste?</h3><p>Esta toma la pasó a texto el reconocedor rápido, que se equivoca seguido con el micrófono del celular o al hablar natural. Si ves palabras raras, pásala con el Equilibrado: tus medidas de ritmo, tono y volumen no cambian.</p><div class="row2">${btns.replace('class="btn" data-retx="whisper"', 'class="btn primary" data-retx="whisper"')}</div></section>`;
  const same = a.engine && ENGINES[a.engine] ? `<button class="btn" data-retx="${a.engine}">${icon('shuffle')} Recalcular con el mismo motor (${esc(ENGINES[a.engine].name)})</button><p class="hint">Vuelve a pasar esta toma a texto y rehace todo el informe con la versión actual de la app. Sirve para revisar una toma vieja después de una actualización.</p>` : '';
  return `<details class="card retx"><summary>Recalcular esta toma o pasarla a texto con otro motor</summary>${same}<p class="lbl">Con otro motor</p><div class="row2">${btns}</div></details>`;
}
async function retranscribe(id, eng) {
  const s = sessions.find((x) => x.id === id) || await store.getSession(id); const blob = await store.getAudio(id); if (!s || !blob) return;
  const pcm = await decodeFile(new File([blob], 'toma.wav'));
  current = { busy: true }; let ended = false;
  try {
    const r = await analyzeTake(pcm, null, eng, 'Pasando a texto otra vez');
    if (!r) return;
    if (r.a.engine !== eng) { trailEnd(false); ended = true; toast('No se pudo usar ese motor. Dejé la transcripción que tenías.', 4000); return; }
    s.analysis = r.a;
    if (s.prompt && (s.prompt.words || []).length) { s.prompt.words = findPrompt(r.a, s.prompt.words.map(({ w, at }) => ({ w, at }))); if (s.kind === 'palabras' && s.ex) { const e2 = palabrasEval(r.a, s.prompt.words.filter((x) => x.at != null).map(({ w, at }) => ({ w, at }))); s.ex = { score: e2.score, lines: e2.lines, metric: e2.metric }; } }
    const { sem, fin } = await deepen(r.a, s.ctx || { type: 'general', topic: s.kind === 'libre' ? s.topic || '' : '', mode: 'preparado' }); s.sem = sem; s.scores = fin.scores; s.feedback = fin.feedback;
    await store.saveSession(s); trailEnd(true); ended = true; await refresh();
  } catch (err) { console.error(err); trailEnd(false); ended = true; toast('No pude recalcularla. Tu toma y su informe anterior siguen guardados.', 4500);
  } finally { if (!ended) trailEnd(false); current = null; sessionView(id); }
}
function confirmView(title, msg, yes, no) {
  return new Promise((res) => {
    const d = document.createElement('div'); d.className = 'modal'; d.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><h2>${esc(title)}</h2><p>${esc(msg)}</p><div class="row2"><button class="btn primary" data-y>${esc(yes)}</button><button class="btn" data-n>${esc(no)}</button></div></div>`;
    document.body.appendChild(d); d.querySelector('[data-y]').onclick = () => { d.remove(); res(true); }; d.querySelector('[data-n]').onclick = () => { d.remove(); res(false); };
  });
}

// ---------- informe de una toma ----------
async function sessionView(id) {
  document.body.classList.remove('working');
  const s = sessions.find((x) => x.id === id) || await store.getSession(id);
  if (!s) { location.hash = '#inicio'; return; }
  await freqReady;
  const a = s.analysis;
  if (!s.ctx) s.ctx = { type: 'general', topic: s.kind === 'libre' ? s.topic || '' : '', mode: 'preparado' };
  if (!s.ctx.mode) s.ctx.mode = s.kind === 'libre' ? 'preparado' : exMode(s.kind) || 'preparado';
  const blob = await store.getAudio(id); const aurl = blob ? URL.createObjectURL(blob) : '';
  const b0 = baseline(sessions); const base = b0 && b0.dims ? b0.dims : null;
  const R0 = fullReport(a, { ...s.ctx, sem: s.sem || null });
  const prompt = a.hasWords ? correctionPrompt(a, R0.D, { ...s.ctx, typeName: (TYPES[s.ctx.type] || TYPES.general).as || (TYPES[s.ctx.type] || TYPES.general).name.toLowerCase() }, R0, historyPattern(id), { kind: s.kind, name: (EXERCISES[s.kind] || {}).name, trains: (EXERCISES[s.kind] || {}).trains, desc: (EXERCISES[s.kind] || {}).desc, prompt: s.prompt, ex: s.ex, work: s.work || null, parts: s.parts || null, secs: (() => { try { const b = EXERCISES[s.kind] && s.kind !== 'libre' ? EXERCISES[s.kind].build({ last: lastLibre() }) : null; return b && b.takes ? b.takes.map((t) => t.seconds || 0) : null; } catch (e) { return null; } })() }) : '';
  const exLine = s.ex ? `<section class="card"><h3>${icon('train')} Nota del reto ${esc(EXERCISES[s.kind] ? EXERCISES[s.kind].name : 'Entrenamiento')}: ${s.ex.score}/100</h3><p class="hint">Mide solo lo que pedía el reto. La nota grande de arriba mide cómo hablaste en general.</p><ul class="lines">${s.ex.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></section>` : '';
  const actions = `<div class="row2"><button class="btn" data-go="ex:repite:${id}" ${a.hasWords ? '' : 'disabled'}>Repetir mi frase más floja</button><button class="btn" data-go="ex:libre">${icon('mic')} Otra toma</button></div>`;
  const { html, R } = reportHTML(s, { hasAudio: !!blob, base, prompt, extra: exLine + (blob ? retxCard(a) : '') + actions, prevAvg: recentAvg(5, id) });
  const dlName = `coach-${new Date(s.date).toISOString().slice(0, 16).replace(/[-:T]/g, '')}-${(s.kind || 'toma').replace(/[^a-z0-9]/gi, '')}.wav`;
  app.innerHTML = `<header class="bar"><a href="#inicio" class="back">${icon('back')} Inicio</a><p class="sub" style="margin:0">${fmtDate(s.date)} · ${Math.round(a.talkDur)} s${s.ex ? ' · ' + esc(EXERCISES[s.kind] ? EXERCISES[s.kind].name : '') : s.kind === 'archivo' ? ' · audio importado' : ''}${blob ? ` · <a class="dl" href="${aurl}" download="${dlName}">Descargar audio</a>` : ''}</p></header>
  <div id="rep">${html}</div>
  <div class="row2"><button class="btn primary" data-go="ex:libre">${icon('mic')} Otra toma</button><button class="btn ghost" data-del="${id}">Borrar esta toma</button></div>`;
  const root = $('#rep');
  const rep = bindReport(root, { audioUrl: aurl, a, F: R.F, onCtx: async (ctx) => {
    S.lastType = ctx.type; if (ctx.mode !== 'leido') S.lastMode = ctx.mode; store.saveSettings(S);
    current = { busy: true }; busyView('Recalculando tu informe', '', a.hasWords ? [] : ['asr', 'sem']); busyStage('voz', 1);
    try {
      let sem = s.sem;
      if (a.hasWords && ctx.mode !== 'leido') {
        if (!sem || !sem.units || !sem.units.length) sem = await semFor(a, ctx, (m) => busyStage('sem', 0.3, m));
        else if (ctx.topic !== (sem.topic || '')) { busyStage('sem', 0.4, 'Midiendo la relación con el tema…'); try { sem = { ...sem, topic: ctx.topic, topicV: ctx.topic ? (await embed([ctx.topic]))[0] : null }; } catch (e) { void e; } }
      }
      busyStage('rep', 0.5); s.ctx = ctx; s.sem = sem; const fin = await finalize(a, ctx, sem); s.scores = fin.scores; s.feedback = fin.feedback; await store.saveSession(s); await refresh();
    } finally { current = null; await sessionView(id); }
  } });
  current = { view: 'session', s, prompt, rep }; current.busy = false;
}
// Lo que se repite en tus últimas tomas (para el mensaje a Claude)
function historyPattern(exclude) {
  const L = libres().filter((s) => s.id !== exclude).slice(-5); if (L.length < 2) return [];
  const cnt = {}; for (const s of L) { const f = s.feedback; if (!f) continue; [f.worst, ...(f.others || [])].filter(Boolean).forEach((x) => { const k = (x.text || '').split('.')[0].replace(/\d+(,\d+)?/g, 'N').slice(0, 60); cnt[k] = (cnt[k] || 0) + 1; }); }
  return Object.entries(cnt).filter(([, n]) => n >= 2).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, n]) => `${k} (${n} de ${L.length})`);
}
// ---------- informe técnico del equipo ----------
async function equipoView() {
  app.innerHTML = `<header class="bar"><a href="#ajustes" class="back">${icon('back')} Ajustes</a><p class="kicker">Informe técnico</p><h1>Tu equipo</h1><p class="sub">Si la app se cierra al analizar, aquí queda dónde iba y cuánta memoria usaba. Sirve para corregirlo.</p></header><section class="card"><p class="hint">Revisando…</p></section>`;
  const info = await deviceInfo(); const tr = lastTrail();
  const rows = Object.entries(info).map(([k, v]) => `<li><b>${esc(k)}:</b> ${esc(v)}</li>`).join('');
  let trHtml = '<p class="hint">Todavía no hay análisis registrados.</p>';
  if (tr) {
    const st = tr.steps || []; const peakW = Math.max(0, ...st.map((x) => x.pico || x.wasm || 0)); const peakT = Math.max(0, ...st.map((x) => x.total || 0));
    trHtml = `<p><b>${tr.done ? `El último análisis terminó ${esc(tr.done)}.` : 'El último análisis NO terminó: la app se cerró antes de acabar (por falta de memoria o porque se salió de ella).'}</b></p><p class="hint">${esc(new Date(tr.start).toLocaleString())} · ${esc(JSON.stringify(tr.info))} · memoria de modelos máx. ${peakW} MB${peakT ? ` · total máx. ${peakT} MB` : ''}</p><ol class="lines" style="font:12px monospace">${st.slice(-30).map((x) => `<li>${x.t}s${x.t2 ? '–' + x.t2 + 's' : ''} · ${esc(x.stage2 || x.stage)} · modelos ${x.wasm ?? '?'} MB${x.total ? ` · total ${x.total} MB` : ''}</li>`).join('')}</ol>`;
  }
  const text = `Equipo:\n${Object.entries(info).map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nÚltimo análisis:\n${tr ? JSON.stringify(tr) : 'ninguno'}`;
  app.innerHTML = `<header class="bar"><a href="#ajustes" class="back">${icon('back')} Ajustes</a><p class="kicker">Informe técnico</p><h1>Tu equipo</h1><p class="sub">Si la app se cierra al analizar, aquí queda dónde iba y cuánta memoria usaba. Sirve para corregirlo.</p></header>
  <section class="card"><h3>Último análisis</h3>${trHtml}</section>
  <section class="card"><h3>Este equipo</h3><ul class="lines" style="font-size:13px">${rows}</ul></section>
  <button class="btn primary wide" data-act="copyinfo">Copiar el informe</button>`;
  equipoText = text;
}
let equipoText = '';

// ---------- preparar la app: bajar los modelos antes de usarlos ----------
const engCached = (e) => (e === 'whisper' ? whisperCached() : e === 'parakeet' ? parakeetCached() : true);
const appReady = () => engCached(engineNow()) && semCached();
let preparing = false;
function prepView() {
  const eng = engineNow(); const E = ENGINES[eng];
  const items = [{ k: 'asr', name: `Reconocedor de voz: ${E.name}`, mb: E.mb, desc: eng === 'parakeet' ? 'Pasa tu voz a texto casi perfecto. Recomendado en computador.' : 'Pasa tu voz a texto muy bien y es liviano. Recomendado en celular.', ok: engCached(eng) || eng === 'vosk' || eng === 'none' },
    { k: 'sem', name: 'Analizador de sentido', mb: 120, desc: 'Entiende si te mantienes en el tema y si tus ideas se relacionan.', ok: semCached() }];
  const left = items.filter((x) => !x.ok).reduce((a, x) => a + x.mb, 0);
  app.innerHTML = `<header class="bar"><a href="#inicio" class="back">${icon('back')} Inicio</a><p class="kicker">Preparar la app</p><h1>Descarga los modelos una sola vez</h1><p class="sub">Lo ideal es hacerlo ahora, con wifi: así cada análisis empieza de una, funciona sin internet y el celular no tiene que descargar y analizar al mismo tiempo.</p></header>
  ${items.map((x) => `<section class="card"><h3>${x.ok ? icon('check') : icon('upload')} ${esc(x.name)}</h3><p class="hint">${esc(x.desc)} Unos ${x.mb} MB.</p><div class="bar-p" style="margin:10px 0 0;width:100%"><i id="pb-${x.k}" style="width:${x.ok ? 100 : 0}%"></i></div><p class="hint" id="pt-${x.k}">${x.ok ? 'Listo en tu equipo.' : 'Falta descargarlo.'}</p></section>`).join('')}
  ${left ? `<button class="btn primary wide" data-act="prepgo" ${preparing ? 'disabled' : ''}>${icon('upload')} Descargar ahora (unos ${left} MB)</button><p class="hint center">Si no los bajas ahora, se descargan solos la primera vez que analices.</p>` : `<section class="card"><h3>${icon('check')} Todo listo</h3><p class="hint">Los modelos están guardados en tu equipo. Tus análisis empiezan de una.</p></section><a class="btn primary wide" href="#inicio">Volver al inicio</a>`}
  <p class="hint center">El reconocedor recomendado depende del equipo; puedes cambiarlo en Ajustes.</p>`;
}
async function runPrepare() {
  if (preparing) return; preparing = true; const btn = $('[data-act="prepgo"]'); if (btn) btn.disabled = true;
  try { await navigator.storage.persist(); } catch (e) { void e; }
  const set = (k, pct, txt) => { const b = $('#pb-' + k); if (b) b.style.width = pct + '%'; const t = $('#pt-' + k); if (t && txt) t.textContent = txt; };
  const eng = engineNow();
  try {
    if (!engCached(eng)) { set('asr', 2, 'Descargando…'); await prepareEngine(eng, (p) => set('asr', p, `Descargando: ${p} %`)); set('asr', 100, 'Listo en tu equipo.'); }
    if (!semCached()) { set('sem', 2, 'Descargando…'); await prepareSem((p) => set('sem', p, `Descargando: ${p} %`)); set('sem', 100, 'Listo en tu equipo.'); }
    toast('Listo: los modelos quedaron guardados.');
  } catch (err) { console.error(err); toast(errText(err), 5000); }
  finally { preparing = false; if ((location.hash || '').startsWith('#preparar')) prepView(); }
}

// Retomar una toma que quedó guardada sin analizar (por ejemplo, si el navegador se cerró)
async function resumePending() {
  const m = store.pendingMeta(); if (!m) return;
  const blobs = await store.pendingBlobs(); if (blobs.some((b) => !b)) { await store.clearPending(); toast('No encontré la grabación.'); home(); return; }
  const e = EXERCISES[m.id];
  if (m.id === 'archivo' || !e) { current = { busy: true }; const pcm = await decodeFile(new File([blobs[0]], 'toma.wav')); try { const { a } = await analyzeTake(pcm, null); const sid = uid(); const ctx = { type: S.lastType || 'general', topic: '', mode: 'preparado' }; const { sem, fin } = await deepen(a, ctx); await store.saveSession({ id: sid, date: Date.now(), kind: 'archivo', topic: m.name || 'Audio', ctx, sem, analysis: a, scores: fin.scores, feedback: fin.feedback, seconds: pcm.length / 16000 }); await store.saveAudio(sid, wavBlob(pcm)); trailEnd(true); await store.clearPending(); await refresh(); current = null; location.hash = '#sesion/' + sid; } catch (err) { console.error(err); trailEnd(false); current = null; toast('No pude analizarla. Intenta otra vez.'); home(); } return; }
  const results = []; for (let i = 0; i < blobs.length; i++) results.push({ pcm: await decodeFile(new File([blobs[i]], 'toma.wav')), take: m.built.takes[i] });
  current = { id: m.id, e, built: m.built, i: results.length, results, opts: m.opts || {}, resumed: true, run: m.run || uid() };
  if (results.length < m.built.takes.length) { takeView(); return; } // entrenamiento a medias: sigue en la toma que falta
  try { await processAll(); } catch (err) { console.error(err); trailEnd(false); current = null; toast('No pude analizarla. Intenta otra vez.'); home(); }
}

// ---------- progreso ----------
function progressView() {
  const L = sessions.filter((s) => s.scores && (s.kind === 'libre' || s.kind === 'archivo'));
  const series = [['Puntaje general', (s) => s.scores.general, true], ['Muletillas por minuto', (s) => s.analysis.perMin.muletillas + s.analysis.perMin.rellenos, false], ['Pausas de duda por minuto', (s) => s.analysis.perMin.pausasDuda, false], ['Variedad de tono', (s) => s.analysis.pitch.sdSt, true], ['Sílabas por segundo', (s) => s.analysis.rate.sps, null]];
  const exs = Object.keys(EXERCISES).filter((k) => k !== 'libre').map((k) => ({ k, list: sessions.filter((s) => s.kind === k && s.ex) })).filter((x) => x.list.length);
  const avg = recentAvg(5), first = L.length >= 4 ? L.slice(0, 3) : null;
  const firstAvg = first ? Math.round(first.reduce((x, s) => x + s.scores.general, 0) / first.length) : null;
  app.innerHTML = `<header class="bar"><p class="kicker">Progreso</p><h1>Cómo vas cambiando</h1><p class="sub">${L.length} tomas libres · ${streak()} días seguidos</p></header>
  ${avg ? `<section class="card hero2">${orb(avg.general, 118, 'nivel')}<div><h2>${firstAvg != null ? (avg.general - firstAvg >= 0 ? `+${avg.general - firstAvg} desde que empezaste` : `${avg.general - firstAvg} desde que empezaste`) : 'Tu nivel actual'}</h2><div class="dims">${DIMS.filter((d) => avg[d.id] != null).map((d) => `<div class="dm ${avg[d.id] < 60 ? 'low' : ''}"><span>${esc(d.name)}</span><i><b style="width:${avg[d.id]}%"></b></i><em>${avg[d.id]}</em></div>`).join('')}</div></div></section>` : ''}
  ${L.length < 2 ? '<section class="card"><p>Con dos o más tomas de "Hablar libre" aquí ves cómo vas cambiando.</p></section>' : series.map(([t], i) => `<section class="card"><h3>${t}</h3><canvas class="chart" data-i="${i}" height="110"></canvas></section>`).join('')}
  ${exs.length ? `<section class="card"><h3>Ejercicios</h3><table class="tbl"><thead><tr><th>Ejercicio</th><th>Veces</th><th>Última</th><th>Mejor</th></tr></thead><tbody>${exs.map((x) => `<tr><td>${esc(EXERCISES[x.k].name)}</td><td>${x.list.length}</td><td>${x.list[x.list.length - 1].ex.score}</td><td>${Math.max(...x.list.map((s) => s.ex.score))}</td></tr>`).join('')}</tbody></table></section>` : ''}
  <a class="btn wide" href="#historial">Ver todas las tomas</a>
  ${nav('progreso')}`;
  if (L.length >= 2) document.querySelectorAll('canvas.chart').forEach((c) => { const [, f, upGood] = series[+c.dataset.i]; drawLine(c, L.map(f), upGood); });
}
function drawLine(c, vals, upGood) {
  const W = c.clientWidth || 320, H = 110; c.width = W * devicePixelRatio; c.height = H * devicePixelRatio; const g = c.getContext('2d'); g.scale(devicePixelRatio, devicePixelRatio);
  const css = getComputedStyle(document.body); const lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo) * 0.15 || 1;
  const x = (i) => 10 + (i / (vals.length - 1)) * (W - 50), y = (v) => H - 14 - ((v - lo + pad) / (hi - lo + 2 * pad)) * (H - 28);
  g.strokeStyle = css.getPropertyValue('--line'); g.lineWidth = 1; g.beginPath(); g.moveTo(10, H - 14); g.lineTo(W - 40, H - 14); g.stroke();
  g.strokeStyle = css.getPropertyValue('--accent'); g.lineWidth = 2.5; g.beginPath(); vals.forEach((v, i) => (i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v)))); g.stroke();
  g.fillStyle = css.getPropertyValue('--accent'); vals.forEach((v, i) => { g.beginPath(); g.arc(x(i), y(v), 3, 0, 7); g.fill(); });
  const last = vals[vals.length - 1], first = vals[0]; const better = upGood == null ? null : upGood ? last >= first : last <= first;
  g.fillStyle = better == null ? css.getPropertyValue('--ink') : better ? css.getPropertyValue('--good') : css.getPropertyValue('--bad'); g.font = '600 14px Manrope, sans-serif'; g.fillText(String(+last.toFixed(1)), W - 34, y(last) + 5);
}
function historyView() {
  const list = [...sessions].reverse();
  app.innerHTML = `<header class="bar"><a href="#progreso" class="back">${icon('back')} Progreso</a><h1>Todas las tomas</h1></header>
  <section class="list">${list.map((s) => `<a class="item" href="#sesion/${s.id}"><div><b>${esc(s.kind === 'libre' ? 'Hablar libre' : s.kind === 'archivo' ? 'Audio importado' : (EXERCISES[s.kind] || {}).name || s.kind)}</b><span>${fmtDate(s.date)} · ${Math.round(s.seconds || 0)} s${s.ctx && s.ctx.topic ? ' · ' + esc(s.ctx.topic.slice(0, 40)) : ''}</span></div><em>${s.ex ? s.ex.score : s.scores ? s.scores.general : '–'}</em></a>`).join('') || '<p class="card">Todavía no hay tomas.</p>'}</section>`;
}

// ---------- ajustes ----------
function settingsView() {
  const eng = S.engine;
  app.innerHTML = `<header class="bar"><p class="kicker">Ajustes</p><h1>Tu coach, a tu medida</h1></header>
  ${standalone() ? '' : `<section class="card"><h3>${icon('upload')} Instalar la app</h3><p class="hint">Queda en tu pantalla de inicio, abre como una app y funciona sin internet.</p><button class="btn primary wide" data-act="install">Instalar</button></section>`}
  <section class="card"><h3>Pasar la voz a texto</h3>
    ${[['auto', 'Automático (recomendado)', `Usa el ${ENGINES[autoEngine()].name} en este ${isPhone() ? 'celular' : 'computador'}`], ...Object.entries(ENGINES).filter(([k]) => !NATIVE || k === 'whisper' || k === 'none').map(([k, v]) => [k, v.name, NATIVE && k === 'whisper' ? 'Whisper small dentro del teléfono · unos 260 MB la primera vez · sin límites del navegador' : v.detail])].map(([k, n, d]) => `<label class="radio"><input type="radio" name="eng" value="${k}" ${eng === k ? 'checked' : ''}><span><b>${n}</b><small>${esc(d)}</small></span></label>`).join('')}
    ${whSize() === 'base' ? `<p class="hint">${icon('shield')} En este celular el Equilibrado usa su versión liviana (Whisper base), porque la completa se quedó sin memoria. <button class="btn ghost" data-act="whfull">Volver a la completa</button></p>` : ''}<p class="hint">Todo se procesa en tu equipo. Tu voz no sale a internet.</p>
    <div class="row2"><a class="btn primary" href="#preparar">${icon('upload')} Descargar modelos</a><button class="btn" data-act="lab">Probar con mi voz</button></div><a class="btn ghost wide" href="#equipo">Informe técnico de este equipo</a></section>
  <section class="card"><h3>Aviso de "eh" mientras hablas</h3>
    ${[['off', 'Apagado (recomendado al empezar)'], ['vibrate', 'Vibración suave'], ['sound', 'Sonido corto']].map(([k, n]) => `<label class="radio"><input type="radio" name="live" value="${k}" ${S.liveFiller === k ? 'checked' : ''}><span><b>${n}</b></span></label>`).join('')}
    <p class="hint">El informe al terminar siempre te muestra todo. El aviso en vivo ayuda a algunos y distrae a otros.</p></section>
  <section class="card"><h3>Qué cuenta como muletilla</h3><div class="toggles">${CATALOG.map((c) => `<label class="tg"><input type="checkbox" data-fill="${c.id}" ${(S.fillers[c.id] ?? c.on) ? 'checked' : ''}><span>${esc(c.label)}</span></label>`).join('')}</div>
    <label class="lbl" for="custom">Tus propias muletillas (separadas por coma)</label><input id="custom" class="inp" value="${esc((S.custom || []).join(', '))}" placeholder="por ejemplo: parce, de una, o sea que"></section>
  <section class="card"><h3>Tus preguntas para la simulación</h3><p>Con un solo mensaje a tu Claude traes 15 preguntas que te duran muchas sesiones.</p>
    <input id="qtopic" class="inp" placeholder="Situación: entrevista para una beca, exposición de biología…"><div class="row2"><button class="btn" data-act="askq">Pedir a Claude</button><button class="btn" data-act="askt">Pedir temas</button></div>
    <label class="lbl" for="qpaste">Pega aquí la respuesta de Claude</label><textarea id="qpaste" class="inp" rows="4"></textarea><button class="btn" data-act="saveq">Guardar preguntas</button>
    <p class="hint">${(S.questions || []).length} preguntas y ${(S.topics || []).length} temas guardados.</p></section>
  <section class="card"><h3>Meta diaria</h3><input type="range" id="goal" min="5" max="30" step="5" value="${S.minutesGoal}"><p class="hint" id="goalv">${S.minutesGoal} minutos al día</p></section>
  <section class="card"><h3>Espacio de los modelos</h3><p class="hint" id="stg">Calculando…</p><p class="hint">Los motores se guardan en tu equipo para funcionar sin internet. Si borras su espacio, se vuelven a bajar la próxima vez que los uses. Tus tomas no se tocan.</p><button class="btn ghost" data-act="freemodels">Liberar el espacio de los modelos</button></section>
  <section class="card"><h3>Tus datos</h3><div class="row2"><button class="btn" data-act="export">Guardar copia</button><button class="btn" data-act="import">Cargar copia</button></div><input type="file" id="impf" accept=".json,application/json" hidden><button class="btn ghost" data-act="wipe">Borrar todo</button></section>
  <p class="foot">Coach de oratoria · Hecho con herramientas libres: Whisper (OpenAI), Parakeet (NVIDIA), Vosk, MiniLM multilingüe, Transformers.js, pitchy, ONNX Runtime.</p>
  ${nav('ajustes')}`;
}

// ---------- laboratorio: probar motores ----------
async function labView() {
  const withAudio = []; for (const s of [...sessions].reverse().slice(0, 8)) { if (await store.getAudio(s.id)) withAudio.push(s); }
  app.innerHTML = `<header class="bar"><a href="#ajustes" class="back">${icon('back')} Ajustes</a><h1>Probar los motores</h1><p class="sub">Compara cuánto tardan y qué tan bien te entienden en este equipo.</p></header>
  <section class="card">${withAudio.length ? `<label class="lbl" for="labs">Toma para probar</label><select id="labs" class="inp">${withAudio.map((s) => `<option value="${s.id}">${fmtDate(s.date)} · ${Math.round(s.seconds)} s</option>`).join('')}</select>` : '<p>Primero haz una toma de "Hablar libre".</p>'}
  <div class="row2"><button class="btn" data-lab="vosk" ${withAudio.length ? '' : 'disabled'}>Probar rápido</button><button class="btn" data-lab="whisper" ${withAudio.length ? '' : 'disabled'}>Probar equilibrado</button></div><button class="btn wide" data-lab="parakeet" ${withAudio.length ? '' : 'disabled'}>Probar preciso</button></section>
  <section id="labout"></section>
  <section class="card"><h3>IA local (experimental)</h3><p>Un modelo pequeño (Qwen 2.5 de 1,5B, 1 GB) que corre en tu equipo y escribe una corrección sin usar Claude. En mis pruebas los modelos chicos a veces cambian lo que dijiste o inventan consejos, así que tómalo como prueba.</p><button class="btn" data-act="llm" ${withAudio.length ? '' : 'disabled'}>Probar con mi última toma</button><div id="llmout"></div></section>`;
}
async function runLab(engine) {
  const id = $('#labs').value; const s = sessions.find((x) => x.id === id); const blob = await store.getAudio(id);
  const pcm = await decodeFile(new File([blob], 'a.wav')); const out = $('#labout');
  const box = document.createElement('div'); box.className = 'card'; box.innerHTML = `<h3>${ENGINES[engine].name}</h3><p id="lb-${engine}">Cargando…</p>`; out.prepend(box);
  try {
    const t0 = performance.now(); const r = await transcribe(engine, pcm, { onStatus: (m) => { $('#lb-' + engine).textContent = m; } });
    const secs = (performance.now() - t0) / 1000;
    $('#lb-' + engine).innerHTML = `<b>${secs.toFixed(1)} s</b> para ${Math.round(pcm.length / 16000)} s de audio · ${r.words.length} palabras<br><span class="hint">${esc(r.words.map((w) => w.w).join(' '))}</span>`;
    void s;
  } catch (err) { $('#lb-' + engine).textContent = 'Falló: ' + errText(err); }
}
function errText(err) {
  const m = String(err && err.message ? err.message : err);
  if (/quota|space|espacio|QuotaExceeded/i.test(m)) return 'Este navegador no tiene espacio para guardar el modelo. En Ajustes, "Espacio de los modelos", puedes liberar el de los otros motores y volver a intentarlo.';
  if (/fetch|network|Failed to load/i.test(m)) return 'No se pudo bajar el modelo. Revisa tu conexión y vuelve a intentarlo.';
  return m;
}
async function freeModels() {
  try { for (const k of await caches.keys()) if (!k.startsWith('shell-')) await caches.delete(k); } catch (e) { void e; }
  try { const root = await navigator.storage.getDirectory(); for await (const name of root.keys()) await root.removeEntry(name, { recursive: true }); } catch (e) { void e; }
  await new Promise((res) => { const r = indexedDB.deleteDatabase('parakeet-cache-db'); r.onsuccess = r.onerror = r.onblocked = () => res(); });
  localStorage.removeItem('pk-ok'); localStorage.removeItem('wh-ok'); localStorage.removeItem('sem-ok');
}
async function showStorage() {
  const el = $('#stg'); if (!el || !navigator.storage || !navigator.storage.estimate) return;
  const { usage = 0, quota = 0 } = await navigator.storage.estimate();
  el.textContent = `Usado: ${(usage / 1e9).toFixed(2)} GB de ${(quota / 1e9).toFixed(1)} GB disponibles en este navegador.`;
}
async function runLLM() {
  const out = $('#llmout'); const s = lastLibre(); if (!s) { out.textContent = 'Necesito una toma con transcripción.'; return; }
  out.innerHTML = '<p>Cargando el modelo (1 GB la primera vez)…</p>';
  try { await navigator.storage.persist(); } catch (e) { void e; }
  try {
    const { Wllama } = await import('@wllama/wllama');
    const w = new Wllama({ default: new URL('wllama/wllama.wasm', location.href).href });
    await w.loadModelFromHF({ repo: 'Qwen/Qwen2.5-1.5B-Instruct-GGUF', file: 'qwen2.5-1.5b-instruct-q4_k_m.gguf' }, { progressCallback: ({ loaded, total }) => { out.innerHTML = `<p>Bajando el modelo: ${Math.round((loaded / total) * 100)} %</p>`; } });
    out.innerHTML = '<p>Escribiendo la corrección…</p>'; const t0 = performance.now();
    const r = await w.createChatCompletion({ messages: [{ role: 'user', content: correctionPrompt(s.analysis, s.scores) }], max_tokens: 350, temperature: 0.3 });
    out.innerHTML = `<p class="hint">${((performance.now() - t0) / 1000).toFixed(0)} s</p><p class="clean">${esc(r.choices[0].message.content)}</p>`;
  } catch (err) { out.textContent = 'No se pudo: ' + errText(err); }
}

// ---------- analizar un archivo ----------
async function analyzeFile(file) {
  current = { busy: true }; busyView('Abriendo el archivo', file.name); 
  try {
    const pcm = await decodeFile(file); try { await store.savePending({ id: 'archivo', name: file.name }, [wavBlob(pcm)]); } catch (e) { void e; } const { a } = await analyzeTake(pcm, null); const sid = uid(); const ctx = { type: S.lastType || 'general', topic: '', mode: 'preparado' }; const { sem, fin } = await deepen(a, ctx);
    await store.saveSession({ id: sid, date: Date.now(), kind: 'archivo', topic: file.name, ctx, sem, analysis: a, scores: fin.scores, feedback: fin.feedback, seconds: pcm.length / 16000 });
    await store.saveAudio(sid, wavBlob(pcm)); trailEnd(true); await store.clearPending(); await refresh(); current = null; location.hash = '#sesion/' + sid;
  } catch (err) { console.error(err); current = null; toast('No pude abrir ese archivo.'); route(); }
}

// ---------- eventos ----------
document.addEventListener('click', async (ev) => {
  const go = ev.target.closest('[data-go]'); if (go) { ev.preventDefault(); const [k, v, from] = go.dataset.go.split(':'); if (k === 'ex') startExercise(v, from ? { from } : {}); return; }
  const opt = ev.target.closest('[data-opt]'); if (opt) { const [id, o] = opt.dataset.opt.split('|'); startExercise(id, { option: isNaN(+o) ? o : +o }); return; }
  const rx = ev.target.closest('[data-retx]'); if (rx) { const m = location.hash.match(/sesion\/([^/?]+)/); if (m) retranscribe(m[1], rx.dataset.retx); return; }
  const del = ev.target.closest('[data-del]'); if (del) { if (await confirmView('¿Borrar esta toma?', 'Se borran sus medidas y su audio.', 'Borrar', 'Cancelar')) { await store.deleteSession(del.dataset.del); await refresh(); location.hash = '#inicio'; } return; }
  const lab = ev.target.closest('[data-lab]'); if (lab) { runLab(lab.dataset.lab); return; }
  const cat = ev.target.closest('[data-cat]'); if (cat && !ev.target.closest('#rep')) { S.exCat = cat.dataset.cat; store.saveSettings(S); exercisesView(cat.dataset.cat); return; }
  const iv = ev.target.closest('#imode [data-v], #itype [data-v]'); if (iv && current) { iv.parentElement.querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('on', b === iv)); if (iv.parentElement.id === 'imode') { const tp = $('#topic'); if (tp && tp.value.trim()) current.opts.topic = tp.value.trim(); current.opts.mode = iv.dataset.v; introView(); return; } if (false) { $('#imoded').textContent = MODES[iv.dataset.v].desc + (iv.dataset.v === 'improvisado' ? ' La app es más paciente con las pausas y te pide una idea clara con razón y ejemplo.' : ' La app espera un buen inicio, un cierre claro y menos dudas.'); } else current.opts.type = iv.dataset.v; return; }
  const wl = ev.target.closest('#wlevel [data-v]'); if (wl) { wl.parentElement.querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('on', b === wl)); return; }
  const act = ev.target.closest('[data-act]'); if (!act) return; const a = act.dataset.act;
  if (a === 'savework') { const lv = $('#wlevel .on'); S.work = { role: ($('#wrole').value || '').trim(), field: ($('#wfield').value || '').trim(), level: lv ? lv.dataset.v : '' }; store.saveSettings(S); toast('Listo, uso tu trabajo para personalizar.'); workView(); return; }
  if (a === 'begin') { if (current.id === 'libre') { const t = (($('#topic') || {}).value || '').trim(); current.opts.topic = t || current.opts.topic; current.built = current.e.build({ topic: current.opts.topic }); S.lastType = current.opts.type; S.lastMode = current.opts.mode; store.saveSettings(S); } takeView(); return; }
  if (a === 'dice') { const b = act; b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); const kind = { debate: 'opinion', exposicion: 'explicar', historia: 'historia', venta: 'venta', entrevista: 'pregunta' }[current.opts.type] || 'libre'; current.opts.topic = freshTopic(kind); $('#topic').value = current.opts.topic; return; }
  if (a === 'setprompt') {
    const m = location.hash.match(/sesion\/([^/?]+)/); const inp = $('#pwin'); if (!m || !inp) return;
    const list = inp.value.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean).slice(0, 12); if (!list.length) { toast('Escribe al menos una palabra.'); return; }
    const s = sessions.find((x) => x.id === m[1]) || await store.getSession(m[1]); if (!s) return;
    const ws = list.map((w, i) => ({ w, at: s.kind === 'palabras' ? 5 + i * 10 : null }));
    const tp = (($('#ptin') || {}).value || '').trim();
    s.prompt = { ...(s.prompt || {}), topics: tp ? [tp] : (s.prompt && s.prompt.topics) || [], words: findPrompt(s.analysis, ws) };
    if (s.kind === 'palabras' && s.ex) { const e2 = palabrasEval(s.analysis, ws); s.ex = { score: e2.score, lines: e2.lines, metric: e2.metric }; }
    await store.saveSession(s); await refresh(); sessionView(s.id); return;
  }
  if (a === 'owntopic') { current.opts.own = true; introView(); return; }
  if (a === 'install') { doInstall(); return; }
  if (a === 'resume') { resumePending(); return; }
  if (a === 'prepgo') { runPrepare(); return; }
  if (a === 'copyinfo') { try { await navigator.clipboard.writeText(equipoText); toast('Informe copiado'); } catch (e) { toast('No pude copiar; toma una captura de pantalla.'); } return; }
  if (a === 'okback') { localStorage.removeItem('mem-back'); home(); return; }
  if (a === 'okfallback') { localStorage.removeItem('mem-fallback'); home(); return; }
  if (a === 'whfull') { localStorage.setItem('wh-size', 'small'); localStorage.removeItem('mem-crash'); localStorage.removeItem('mem-fallback'); applyMlCfg(); toast('Listo: vuelvo al Equilibrado completo.'); settingsView(); return; }
  if (a === 'dropPending') { if (await confirmView('¿Descartar la toma?', 'Se borra la grabación que no alcanzó a analizarse.', 'Descartar', 'Cancelar')) { await store.clearPending(); home(); } return; }
  if (a === 'surprise') { const recent = new Set(sessions.slice(-8).map((s) => s.kind)); const pool = Object.keys(EXERCISES).filter((k) => k !== 'libre' && !recent.has(k) && !EXERCISES[k].needsLast && !EXERCISES[k].work); startExercise(pool[Math.floor(Math.random() * pool.length)] || 'minuto'); return; }
  if (a === 'rec') { beginTake(); return; }
  if (a === 'cancel') { if (current && current.rec) { liveDrop(current.live); await current.rec.stop(); } const m = store.pendingMeta(); if (current && current.run && m && m.run === current.run) store.clearPending(); current = null; return; }
  if (a === 'file') { $('#file').click(); return; }
  if (a === 'say' && current && current.s) { const u = new SpeechSynthesisUtterance(current.s.analysis.clean); u.lang = 'es'; const v = speechSynthesis.getVoices().find((x) => /^es/i.test(x.lang)); if (v) u.voice = v; speechSynthesis.cancel(); speechSynthesis.speak(u); return; }
  if (a === 'copyclean' && current && current.s) { try { await navigator.clipboard.writeText(current.s.analysis.clean); toast('Copiado'); } catch { toast('No pude copiar'); } return; }
  if (a === 'claude' && current && current.prompt) { const ok = await sendToClaude(current.prompt); toast(ok ? 'Mensaje copiado. Si no aparece escrito en Claude, pégalo.' : 'Abrí Claude; copia el mensaje desde "Ver lo que se envía".', 4500); return; }
  if (a === 'lab') { labView(); return; }
  if (a === 'llm') { runLLM(); return; }
  if (a === 'askq' || a === 'askt') { const t = $('#qtopic').value.trim() || 'una presentación en el colegio'; const ok = await sendToClaude(questionsPrompt(t, a === 'askt' ? 'temas' : 'preguntas')); toast(ok ? 'Copiado. Cuando Claude responda, copia la lista y pégala aquí.' : 'Abrí Claude.', 4500); return; }
  if (a === 'saveq') { const list = parseList($('#qpaste').value); if (!list.length) { toast('No encontré preguntas en lo que pegaste.'); return; } const isQ = list.filter((l) => /\?$/.test(l)).length >= list.length / 2; if (isQ) S.questions = [...new Set([...(S.questions || []), ...list])]; else S.topics = [...new Set([...(S.topics || []), ...list])]; store.saveSettings(S); toast(`Guardé ${list.length} ${isQ ? 'preguntas' : 'temas'}.`); settingsView(); return; }
  if (a === 'export') { const data = await store.exportAll(); const b = new Blob([data], { type: 'application/json' }); const u = URL.createObjectURL(b); const l = document.createElement('a'); l.href = u; l.download = `coach-copia-${new Date().toISOString().slice(0, 10)}.json`; l.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); return; }
  if (a === 'import') { $('#impf').click(); return; }
  if (a === 'freemodels') { if (await confirmView('¿Liberar el espacio?', 'Se borran los motores guardados. Se vuelven a bajar cuando los uses.', 'Liberar', 'Cancelar')) { await freeModels(); route(); } return; }
  if (a === 'wipe') { if (await confirmView('¿Borrar todo?', 'Se borran todas tus tomas, audios y ajustes de este equipo.', 'Borrar todo', 'Cancelar')) { for (const s of sessions) await store.deleteSession(s.id); localStorage.removeItem('coach-settings'); S = store.settings(); await refresh(); location.hash = '#inicio'; route(); } return; }
});
document.addEventListener('change', async (ev) => {
  const t = ev.target;
  if (t.id === 'file' && t.files[0]) analyzeFile(t.files[0]);
  if (t.id === 'impf' && t.files[0]) { try { const n = await store.importAll(await t.files[0].text()); S = store.settings(); await refresh(); toast(`Cargué ${n} tomas.`); } catch (e) { toast(e.message || 'No pude cargar la copia.'); } }
  if (t.name === 'eng') { S.engine = t.value; store.saveSettings(S); }
  if (t.name === 'live') { S.liveFiller = t.value; store.saveSettings(S); }
  if (t.dataset && t.dataset.fill) { S.fillers = { ...S.fillers, [t.dataset.fill]: t.checked }; store.saveSettings(S); }
  if (t.id === 'custom') { S.custom = t.value.split(',').map((x) => x.trim()).filter(Boolean); store.saveSettings(S); toast('Guardado'); }
  if (t.id === 'goal') { S.minutesGoal = +t.value; store.saveSettings(S); }
});
document.addEventListener('input', (ev) => { if (ev.target.id === 'goal') $('#goalv').textContent = `${ev.target.value} minutos al día`; });


if ('serviceWorker' in navigator && !NATIVE) navigator.serviceWorker.register('sw.js').catch(() => {});
// Al abrir: si quedó una toma sin analizar (por ejemplo, porque el navegador se cerró), se muestra en el inicio
(async () => { checkCrash(); if (standalone()) { try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { void e; } } await refresh(); const m = await store.loadPending(); if (m && (location.hash || '#inicio') !== '#inicio') history.replaceState(null, '', '#inicio'); route(); })();
