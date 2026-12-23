// Coach de oratoria: pantallas y flujo. Todo corre en el equipo; Claude solo si la persona lo pide.
import { Recorder, decodeFile, wavBlob } from './recorder.js';
import { analyze } from './analysis.js';
import { scores, feedback, baseline } from './score.js';
import { transcribe, ENGINES, autoEngine, parakeetCached, whisperCached, voskDoubt, isPhone } from './asr.js';
import { EXERCISES, CATEGORIES } from './exercises.js';
import { CATALOG } from './fillers.js';
import { TEMAS, pick } from './content.js';
import { correctionPrompt, questionsPrompt, parseList, sendToClaude } from './claude.js';
import * as store from './store.js';

const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let S = store.settings();
let sessions = [];
let current = null; // flujo de ejercicio en curso
const toast = (m, ms = 2600) => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), ms); };
const engineNow = () => (S.engine === 'auto' ? autoEngine() : S.engine);
const fmtDate = (d) => new Date(d).toLocaleDateString('es', { day: 'numeric', month: 'short' });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

async function refresh() { sessions = await store.listSessions(); }
const lastLibre = () => [...sessions].reverse().find((s) => s.analysis && s.analysis.hasWords && (s.kind === 'libre' || s.kind === 'archivo'));
const streak = () => { const days = new Set(sessions.map((s) => new Date(s.date).toDateString())); let n = 0; const d = new Date(); if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1); while (days.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); } return n; };

// ---------- navegación ----------
const ROUTES = { inicio: home, ejercicios: exercisesView, progreso: progressView, ajustes: settingsView, historial: historyView };
function nav(active) {
  return `<nav class="tabs">${[['inicio', 'Inicio'], ['ejercicios', 'Ejercicios'], ['progreso', 'Progreso'], ['ajustes', 'Ajustes']].map(([k, l]) => `<a href="#${k}" class="${active === k ? 'on' : ''}">${l}</a>`).join('')}</nav>`;
}
function route() {
  if (current && current.busy) return;
  const h = (location.hash || '#inicio').slice(1); const [r, arg] = h.split('/');
  if (r === 'sesion' && arg) return sessionView(arg);
  (ROUTES[r] || home)();
  if (r === 'ajustes') showStorage();
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route);

// ---------- inicio ----------
function scoreRing(v, size = 120, label = '') {
  const r = size / 2 - 8, c = 2 * Math.PI * r, off = c * (1 - v / 100);
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${label} ${v} de 100"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-bg"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 ${size / 2} ${size / 2})"/><text x="50%" y="52%" text-anchor="middle" dominant-baseline="middle" class="ring-num">${v}</text></svg>`;
}
function home() {
  const libres = sessions.filter((s) => s.scores && (s.kind === 'libre' || s.kind === 'archivo'));
  const last = libres[libres.length - 1];
  const fb = last && last.feedback;
  const today = sessions.filter((s) => new Date(s.date).toDateString() === new Date().toDateString()).reduce((a, s) => a + (s.seconds || 0), 0) / 60;
  const sug = fb && fb.exercise && EXERCISES[{ minuto: 'minuto', cambia: 'cambia', pausas: 'pausas', ritmo: 'ritmo', intenciones: 'intenciones', clave: 'clave', proyeccion: 'proyeccion', improvisa: 'prep' }[fb.exercise] || 'minuto'];
  const sugId = sug ? Object.keys(EXERCISES).find((k) => EXERCISES[k] === sug) : 'minuto';
  app.innerHTML = `
  <header class="hero">
    <div class="hero-txt"><p class="kicker">Coach de oratoria</p><h1>${last ? 'Sigue entrenando tu voz' : 'Habla mejor, un poco cada día'}</h1>
    <p class="sub">${last ? `Última toma: ${last.scores.general}/100. Hoy llevas ${today.toFixed(0)} de ${S.minutesGoal} minutos.` : 'Graba, mira dónde dudas y practica con ejercicios que miden si mejoras. Todo queda en tu equipo.'}</p></div>
    ${last ? scoreRing(last.scores.general, 112, 'Puntaje de tu última toma') : '<div class="wave" aria-hidden="true">' + Array.from({ length: 28 }, (_, i) => `<i style="--h:${20 + Math.round(60 * Math.abs(Math.sin(i * 0.7)))}%"></i>`).join('') + '</div>'}
  </header>
  <section class="main-actions">
    <button class="big primary" data-go="ex:libre">Hablar libre<span>Un tema al azar o el tuyo. Recibes tu informe completo.</span></button>
    <div class="row2">
      <button class="big" data-go="ex:${sugId}">${last ? 'Ejercicio para ti' : 'Empieza por aquí'}<span>${esc(EXERCISES[sugId].name)}</span></button>
      <button class="big" data-act="file">Analizar un audio<span>Un video o audio que ya grabaste</span></button>
    </div>
    <input type="file" id="file" accept="audio/*,video/*" hidden>
  </section>
  ${fb ? `<section class="card"><h2>Lo que más te frena ahora</h2><p>${esc(fb.worst ? fb.worst.text : fb.best.text)}</p></section>` : `<section class="card"><h2>Cómo empezar</h2><ol class="steps"><li>Haz 3 tomas de "Hablar libre": con eso saco tu punto de partida.</li><li>Practica el ejercicio que te sugiere el informe.</li><li>Vuelve a hablar libre y compara.</li></ol></section>`}
  <section class="stats3"><div><b>${streak()}</b><span>días seguidos</span></div><div><b>${sessions.length}</b><span>tomas</span></div><div><b>${Math.round(sessions.reduce((a, s) => a + (s.seconds || 0), 0) / 60)}</b><span>minutos</span></div></section>
  ${nav('inicio')}`;
}

// ---------- ejercicios ----------
function exercisesView() {
  app.innerHTML = `<header class="bar"><h1>Ejercicios</h1><p class="sub">Cada uno mide algo concreto, así sabes si mejoraste.</p></header>
  ${CATEGORIES.map((c) => `<section class="cat"><h2>${c.name}</h2>${c.ids.map((id) => { const e = EXERCISES[id]; const best = sessions.filter((s) => s.kind === id && s.ex).map((s) => s.ex.score); return `<button class="ex" data-go="ex:${id}"><b>${esc(e.name)}</b><span>${esc(e.trains)} · ${e.min} min${best.length ? ` · mejor ${Math.max(...best)}` : ''}</span></button>`; }).join('')}</section>`).join('')}
  ${nav('ejercicios')}`;
}

// ---------- flujo de un ejercicio ----------
async function startExercise(id, opts = {}) {
  const e = EXERCISES[id];
  if (e.options && opts.option == null) return optionsView(id);
  const built = e.build({ last: lastLibre(), topic: opts.topic, option: opts.option, ownQuestions: S.questions || [] });
  if (built.error) { app.innerHTML = `<header class="bar"><a href="#ejercicios" class="back">‹ Ejercicios</a><h1>${esc(e.name)}</h1></header><section class="card"><p>${esc(built.error)}</p><button class="btn primary" data-go="ex:libre">Hablar libre</button></section>`; return; }
  current = { id, e, built, i: 0, results: [], opts };
  introView();
}
function optionsView(id) {
  const e = EXERCISES[id];
  app.innerHTML = `<header class="bar"><a href="#ejercicios" class="back">‹ Ejercicios</a><h1>${esc(e.name)}</h1><p class="sub">${esc(e.desc)}</p></header>
  <section class="opts">${e.options.map((o) => `<button class="big" data-opt="${id}|${o.id}">${esc(o.label)}${o.id === 'propias' ? `<span>${(S.questions || []).length} guardadas en Ajustes</span>` : ''}</button>`).join('')}</section>`;
}
function introView() {
  const { e, id } = current;
  const topicPick = id === 'libre';
  app.innerHTML = `<header class="bar"><a href="#ejercicios" class="back" data-act="cancel">‹ Salir</a><h1>${esc(e.name)}</h1><p class="sub">${esc(e.desc)}</p></header>
  ${topicPick ? `<section class="card"><label class="lbl" for="topic">Tema (opcional)</label><input id="topic" class="inp" placeholder="Déjalo vacío para uno al azar" maxlength="140"><p class="hint">O di lo que tengas que presentar: una exposición, una entrevista, un discurso.</p></section>` : ''}
  <section class="card meta"><p>${current.built.takes.length > 1 ? `${current.built.takes.length} tomas cortas` : 'Una toma'} · motor: ${esc(ENGINES[engineNow()].name)}${(EXERCISES[id].needsWords && engineNow() === 'none') ? ' · <b>este ejercicio necesita transcripción</b>' : ''}</p></section>
  <button class="btn primary wide" data-act="begin">Empezar</button>`;
}
function takeView() {
  const { built, i } = current; const t = built.takes[i];
  app.innerHTML = `<header class="bar slim"><span class="step">${esc(t.title)}</span><span class="count">${i + 1}/${built.takes.length}</span></header>
  <section class="stage">${t.karaoke ? `<p class="read karaoke">${t.karaoke.map((k, j) => `<span data-k="${j}">${esc(k.w)}</span>`).join(' ')}</p>` : t.html || ''}</section>
  <section class="meters" id="meters" hidden>
    <div class="m"><span>Volumen</span><div class="vu"><i id="vu"></i></div></div>
    <div class="m"><span>Ritmo</span><b id="sps">–</b></div>
    <div class="m"><span>Tono</span><canvas id="pc" width="160" height="36"></canvas></div>
    ${t.liveCount ? '<div class="m"><span>"Eh"</span><b id="eh">0</b></div>' : ''}
  </section>
  <div class="rec-zone"><p class="timer" id="timer">${t.seconds ? `${t.seconds} s` : ''}</p>
  <button class="rec" id="recbtn" data-act="rec" aria-label="Grabar"><span></span></button><p class="hint" id="rechint">${t.speakFirst ? 'Toca para escuchar y luego responde' : 'Toca para grabar'}</p></div>`;
}
async function beginTake() {
  const { built, i } = current; const t = built.takes[i];
  const btn = $('#recbtn'), hint = $('#rechint');
  if (current.rec) return stopTake();
  if (t.speakFirst && 'speechSynthesis' in window) {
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
  try { await rec.start(); } catch (err) { toast(err && err.name === 'NotAllowedError' ? 'Necesito permiso para usar el micrófono.' : 'No pude abrir el micrófono.'); return; }
  current.rec = rec; current.busy = true; $('#meters').hidden = false; btn.classList.add('on'); hint.textContent = 'Toca para terminar';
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
  if (current.wake) { current.wake.release().catch(() => {}); current.wake = null; }
  if (pcm.length / 16000 < (t.minSec || 1)) { toast('La toma quedó muy corta. Intenta otra vez.'); return takeView(); }
  current.results[current.i] = { pcm, take: t };
  current.i++;
  if (current.i < current.built.takes.length) return takeView();
  await processAll();
}
function busyView(title, msg) { app.innerHTML = `<section class="busy"><div class="spin" aria-hidden="true"></div><h2>${esc(title)}</h2><p id="busymsg">${esc(msg || '')}</p><div class="bar-p"><i id="busyp"></i></div></section>`; }
async function analyzeTake(pcm, take, force) {
  let eng = force || (take && take.noAsr ? 'none' : engineNow());
  if (eng === 'parakeet' && !parakeetCached() && !S.askedPk) {
    const ok = await confirmView('¿Bajo el reconocedor preciso?', `Pesa unos 700 MB y se baja una sola vez. Conviene con wifi. Si prefieres, uso el rápido (39 MB).`, 'Bajarlo', 'Usar el rápido');
    S.askedPk = true; if (!ok) { if (force) return null; S.engine = 'vosk'; eng = 'vosk'; } store.saveSettings(S);
  }
  if (eng === 'whisper' && !whisperCached() && !S.askedWh) {
    const ok = await confirmView('¿Bajo el reconocedor equilibrado?', 'Pesa unos 240 MB y se baja una sola vez. Te entiende mucho mejor que el rápido. Conviene con wifi. Si prefieres, uso el rápido (39 MB).', 'Bajarlo', 'Usar el rápido');
    S.askedWh = true; if (!ok) { if (force) return null; S.engine = 'vosk'; eng = 'vosk'; } store.saveSettings(S);
  }
  let tr = { words: [], punct: false, engine: eng };
  if (eng !== 'none') {
    busyView('Analizando tu voz', 'Preparando…');
    try { tr = await transcribe(eng, pcm, { onStatus: (m) => { const b = $('#busymsg'); if (b) b.textContent = m; }, onProgress: (p) => { const b = $('#busyp'); if (b) b.style.width = Math.round(p * 100) + '%'; } }); }
    catch (err) { console.error(err); toast('No pude pasar la voz a texto; analizo solo el sonido.', 4000); tr = { words: [], punct: false, engine: 'none' }; }
  } else busyView('Analizando tu voz', 'Midiendo ritmo, pausas y tono…');
  await new Promise((r) => setTimeout(r, 30));
  const a = analyze(pcm, tr.words, { punct: tr.punct, fillerConfig: { enabled: S.fillers, custom: S.custom } });
  a.engine = tr.engine; a.asrDoubt = tr.engine === 'vosk' && voskDoubt(tr.words);
  return { a, sc: scores(a) };
}
async function processAll() {
  const { id, e, built, results } = current; current.busy = true;
  for (const r of results) Object.assign(r, await analyzeTake(r.pcm, r.take));
  const seconds = results.reduce((x, r) => x + r.pcm.length / 16000, 0);
  const sid = uid();
  if (id === 'libre') {
    const r = results[0]; const fb = feedback(r.a, r.sc);
    const s = { id: sid, date: Date.now(), kind: 'libre', topic: current.opts.topic || '', analysis: r.a, scores: r.sc, feedback: fb, seconds };
    await store.saveSession(s); await store.saveAudio(sid, wavBlob(r.pcm)); await refresh(); current = null; location.hash = '#sesion/' + sid; return;
  }
  const ex = e.evaluate(results, built);
  const main = results[results.length - 1];
  const s = { id: sid, date: Date.now(), kind: id, analysis: main.a, scores: main.sc, ex: { score: ex.score, lines: ex.lines, metric: ex.metric }, seconds };
  await store.saveSession(s); await store.saveAudio(sid, wavBlob(main.pcm)); await refresh();
  const prev = sessions.filter((x) => x.kind === id && x.ex && x.id !== sid).map((x) => x.ex.score);
  current = null;
  app.innerHTML = `<header class="bar"><a href="#ejercicios" class="back">‹ Ejercicios</a><h1>${esc(e.name)}</h1></header>
  <section class="result">${scoreRing(ex.score, 140, 'Puntaje del ejercicio')}<p class="sub">${prev.length ? `Antes: ${prev[prev.length - 1]} · mejor: ${Math.max(...prev)}` : 'Primera vez: este es tu punto de partida.'}</p></section>
  <section class="card"><ul class="lines">${ex.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></section>
  <div class="row2"><button class="btn primary" data-go="ex:${id}">Otra vez</button><a class="btn" href="#sesion/${sid}">Ver la toma</a></div>
  <a class="btn ghost wide" href="#ejercicios">Otro ejercicio</a>`;
}
// Si el reconocedor no entendió bien, se puede volver a transcribir la misma toma con otro motor
function retxCard(a) {
  const others = ['whisper', 'parakeet', 'vosk'].filter((k) => k !== a.engine);
  const btns = others.map((k) => `<button class="btn${a.asrDoubt && k === 'whisper' ? ' primary' : ''}" data-retx="${k}">${esc(ENGINES[k].name)}</button>`).join('');
  if (a.asrDoubt) return `<section class="card warn"><h3>Puede que no te haya entendido bien</h3><p>El reconocedor rápido dudó en muchas palabras, así que las muletillas y el texto pueden estar mal. Vuelve a pasar esta misma toma a texto con otro motor: tus medidas de ritmo, tono y volumen no cambian.</p><div class="row2">${btns}</div></section>`;
  if (a.engine === 'vosk') return `<section class="card warn"><h3>¿El texto es lo que dijiste?</h3><p>Esta toma la pasó a texto el reconocedor rápido, que se equivoca seguido con el micrófono del celular o al hablar natural. Si ves palabras raras, pásala con el Equilibrado: tus medidas de ritmo, tono y volumen no cambian.</p><div class="row2">${btns.replace('class="btn" data-retx="whisper"', 'class="btn primary" data-retx="whisper"')}</div></section>`;
  return `<details class="card retx"><summary>¿El texto no es lo que dijiste? Pásalo a texto con otro motor</summary><div class="row2">${btns}</div></details>`;
}
async function retranscribe(id, eng) {
  const s = sessions.find((x) => x.id === id) || await store.getSession(id); const blob = await store.getAudio(id); if (!s || !blob) return;
  const pcm = await decodeFile(new File([blob], 'toma.wav'));
  current = { busy: true };
  try {
    const r = await analyzeTake(pcm, null, eng);
    if (!r) return;
    if (r.a.engine !== eng) { toast('No se pudo usar ese motor. Dejé la transcripción que tenías.', 4000); return; }
    s.analysis = r.a; s.scores = r.sc; if (s.feedback || s.kind === 'libre') s.feedback = feedback(r.a, r.sc);
    await store.saveSession(s); await refresh();
  } finally { current = null; sessionView(id); }
}
function confirmView(title, msg, yes, no) {
  return new Promise((res) => {
    const d = document.createElement('div'); d.className = 'modal'; d.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><h2>${esc(title)}</h2><p>${esc(msg)}</p><div class="row2"><button class="btn primary" data-y>${esc(yes)}</button><button class="btn" data-n>${esc(no)}</button></div></div>`;
    document.body.appendChild(d); d.querySelector('[data-y]').onclick = () => { d.remove(); res(true); }; d.querySelector('[data-n]').onclick = () => { d.remove(); res(false); };
  });
}

// ---------- informe de una toma ----------
async function sessionView(id) {
  const s = sessions.find((x) => x.id === id) || await store.getSession(id);
  if (!s) { location.hash = '#inicio'; return; }
  const a = s.analysis, sc = s.scores, fb = s.feedback || feedback(a, sc);
  const base = baseline(sessions);
  const delta = (k, v) => (base && base[k] != null ? `<em class="${v >= base[k] ? 'up' : 'down'}">${v >= base[k] ? '+' : ''}${Math.round(v - base[k])}</em>` : '');
  const blob = await store.getAudio(id); const aurl = blob ? URL.createObjectURL(blob) : '';
  // transcripción marcada
  let tx = '';
  if (a.hasWords) {
    const marks = new Map(); for (const f of a.fillers) if (f.i >= 0) for (let k = 0; k < Math.max(1, f.n); k++) marks.set(f.i + k, f.kind);
    const pauseAfter = new Map(); for (const p of a.pauses) { let j = -1; a.words.forEach((w, k) => { if (w.s < p.at - 0.05) j = k; }); if (j >= 0) pauseAfter.set(j, p); }
    const ehAt = a.fillers.filter((f) => f.byEar);
    tx = a.words.map((w, k) => {
      const ehs = ehAt.filter((f) => f.t >= (a.words[k - 1] ? a.words[k - 1].e - 0.05 : -1) && f.t < w.s + 0.05).map(() => '<span class="tag fill" title="eh por sonido">eh</span>').join('');
      const cls = marks.get(k); const p = pauseAfter.get(k);
      return `${ehs}<span class="w${cls ? ' ' + (cls === 'estirada' ? 'str' : cls === 'repeticion' ? 'rep' : 'fill') : ''}" data-t="${w.s}">${esc(w.w)}</span>${p ? `<span class="pz ${p.kind === 'entre ideas' ? 'ok' : 'bad'}" title="pausa de ${p.len.toFixed(1)} s, ${p.kind}">${p.len >= 1 ? '‖' : '|'}</span>` : ''}`;
    }).join(' ');
  }
  const cnt = {}; a.fillers.filter((f) => f.kind !== 'estirada').forEach((f) => { cnt[f.label] = (cnt[f.label] || 0) + 1; });
  const fillList = Object.entries(cnt).sort((x, y) => y[1] - x[1]);
  const prompt = a.hasWords ? correctionPrompt(a, sc) : '';
  app.innerHTML = `<header class="bar"><a href="#inicio" class="back">‹ Inicio</a><h1>Tu informe</h1><p class="sub">${fmtDate(s.date)} · ${Math.round(a.talkDur)} s${s.topic ? ' · ' + esc(s.topic) : ''}${s.ex ? ' · ' + esc(EXERCISES[s.kind] ? EXERCISES[s.kind].name : '') : ''}</p></header>
  <section class="report-top">${scoreRing(sc.general, 132, 'Puntaje general')}
    <div class="subs">${[['Fluidez', sc.fluidez], ['Ritmo', sc.ritmo], ['Expresividad', sc.expresividad], ['Proyección', sc.proyeccion], ['Seguridad', sc.seguridad]].map(([k, v]) => `<div class="sb"><span>${k}</span><div class="bar-s"><i style="width:${v}%"></i></div><b>${v}</b></div>`).join('')}${base ? `<p class="hint">Frente a tu punto de partida: general ${delta('general', sc.general)} · seguridad ${delta('seguridad', sc.seguridad)}</p>` : ''}</div></section>
  ${a.snr < 15 ? '<section class="card warn"><p>Había bastante ruido de fondo: algunas medidas pueden fallar. Si puedes, graba en un lugar más tranquilo.</p></section>' : ''}
  <section class="three">
    <div class="card good"><h3>Lo mejor</h3><p>${esc(fb.best.text)}</p></div>
    ${fb.worst ? `<div class="card bad"><h3>Lo que más te frena</h3><p>${esc(fb.worst.text)}</p></div>` : ''}
    <div class="card"><h3>Para practicar</h3><p>${esc((EXERCISES[{ minuto: 'minuto', cambia: 'cambia', pausas: 'pausas', ritmo: 'ritmo', intenciones: 'intenciones', clave: 'clave', proyeccion: 'proyeccion', improvisa: 'prep' }[fb.exercise] || 'minuto'] || {}).name || '')}</p><div class="row2"><button class="btn primary" data-go="ex:${{ minuto: 'minuto', cambia: 'cambia', pausas: 'pausas', ritmo: 'ritmo', intenciones: 'intenciones', clave: 'clave', proyeccion: 'proyeccion', improvisa: 'prep' }[fb.exercise] || 'minuto'}">Practicar</button>${a.hasWords ? '<button class="btn" data-go="ex:repite">Repetir la frase más floja</button>' : ''}</div></div>
  </section>
  ${fb.others && fb.others.length ? `<section class="card"><h3>También</h3><ul class="lines">${fb.others.map((o) => `<li>${esc(o.text)}</li>`).join('')}</ul></section>` : ''}
  ${aurl ? `<section class="card"><audio id="aud" src="${aurl}" controls preload="metadata"></audio>${a.hasWords ? '<p class="hint">Toca cualquier palabra para oír ese momento. <span class="w fill">rojo</span> muletilla · <span class="w str">ámbar</span> sílaba estirada · <span class="pz bad">|</span> pausa de duda · <span class="pz ok">|</span> pausa entre ideas</p>' : ''}</section>` : ''}
  ${blob ? retxCard(a) : ''}
  ${a.hasWords ? `<section class="card tx" id="tx">${tx}</section>` : '<section class="card"><p>Esta toma no tiene transcripción, así que muestro solo lo que se mide por el sonido.</p></section>'}
  <section class="card"><h3>Cómo sonó tu tono</h3><canvas id="contour" height="120"></canvas><p class="hint">Línea: tono. Barras grises: volumen. Franjas rojas: pausas de duda o a mitad de frase. Mientras más sube y baja la línea en las palabras importantes, menos plano suena.</p></section>
  <section class="nums">
    <div><b>${a.rate.wpm || '–'}</b><span>palabras por minuto</span></div>
    <div><b>${a.rate.sps}</b><span>sílabas por segundo</span></div>
    <div><b>${a.counts.muletillas + a.counts.rellenos}</b><span>muletillas y "eh"</span></div>
    <div><b>${a.pauses.filter((p) => p.kind !== 'entre ideas').length}</b><span>pausas de duda</span></div>
    <div><b>${a.pitch.sdSt}</b><span>variedad de tono (semitonos)</span></div>
    <div><b>${a.finals.statements ? `${a.finals.rising}/${a.finals.statements}` : '–'}</b><span>afirmaciones que terminan subiendo</span></div>
  </section>
  ${fillList.length ? `<section class="card"><h3>Tus muletillas</h3><div class="chips">${fillList.map(([k, v]) => `<span class="chip">${esc(k)} <b>${v}</b></span>`).join('')}</div></section>` : ''}
  ${a.clean ? `<section class="card"><h3>Tu texto sin muletillas</h3><p class="clean">${esc(a.clean)}</p><div class="row2"><button class="btn" data-act="say">Escucharlo</button><button class="btn" data-act="copyclean">Copiar</button></div></section>` : ''}
  ${a.hasWords ? `<section class="card claude"><h3>Corrección a fondo con Claude</h3><p>Para que te reordene las ideas y te dé consejos con tus propias palabras. Usa <b>un solo mensaje</b> de tu Claude (unas ${prompt.split(/\s+/).length} palabras), y la respuesta viene corta.</p><details><summary>Ver lo que se envía</summary><pre class="prompt">${esc(prompt)}</pre></details><button class="btn primary" data-act="claude">Copiar y abrir Claude</button><p class="hint">Si el mensaje no aparece escrito en Claude, pégalo (mantén presionado y elige Pegar).</p></section>` : ''}
  <div class="row2"><button class="btn primary" data-go="ex:libre">Otra toma</button><button class="btn ghost" data-del="${id}">Borrar esta toma</button></div>`;
  current = { view: 'session', s, prompt };
  drawContour(a);
  const aud = $('#aud'); const txEl = $('#tx');
  if (txEl && aud) txEl.addEventListener('click', (ev) => { const w = ev.target.closest('[data-t]'); if (!w) return; aud.currentTime = Math.max(0, +w.dataset.t - 0.4); aud.play(); });
  current = { view: 'session', s, prompt }; current.busy = false;
}
function drawContour(a) {
  const c = $('#contour'); if (!c) return; const W = c.clientWidth || 320; c.width = W * devicePixelRatio; c.height = 120 * devicePixelRatio; const g = c.getContext('2d'); g.scale(devicePixelRatio, devicePixelRatio);
  const pts = a.contour; if (!pts.length) return; const T = pts[pts.length - 1][0] || 1;
  const vs = pts.filter((p) => p[1] != null).map((p) => p[1]); const lo = Math.min(...vs) - 1, hi = Math.max(...vs) + 1;
  const css = getComputedStyle(document.body);
  g.fillStyle = css.getPropertyValue('--line'); for (const p of pts) { const h = Math.max(0, (p[2] + 60) * 1.4); g.fillRect((p[0] / T) * W, 120 - h * 0.6, 2, h * 0.6); }
  g.strokeStyle = css.getPropertyValue('--accent'); g.lineWidth = 2; g.beginPath(); let on = false;
  for (const p of pts) { if (p[1] == null) { on = false; continue; } const x = (p[0] / T) * W, y = 110 - ((p[1] - lo) / (hi - lo || 1)) * 100; if (!on) { g.moveTo(x, y); on = true; } else g.lineTo(x, y); }
  g.stroke();
  g.globalAlpha = 0.35; g.fillStyle = css.getPropertyValue('--bad'); for (const p of a.pauses) if (p.kind !== 'entre ideas') g.fillRect((p.at / T) * W, 0, Math.max(2, (p.len / T) * W), 120); g.globalAlpha = 1;
}

// ---------- progreso ----------
function progressView() {
  const L = sessions.filter((s) => s.scores && (s.kind === 'libre' || s.kind === 'archivo'));
  const series = [['Puntaje general', (s) => s.scores.general, true], ['Muletillas por minuto', (s) => s.analysis.perMin.muletillas + s.analysis.perMin.rellenos, false], ['Pausas de duda por minuto', (s) => s.analysis.perMin.pausasDuda, false], ['Variedad de tono', (s) => s.analysis.pitch.sdSt, true], ['Sílabas por segundo', (s) => s.analysis.rate.sps, null]];
  const exs = Object.keys(EXERCISES).filter((k) => k !== 'libre').map((k) => ({ k, list: sessions.filter((s) => s.kind === k && s.ex) })).filter((x) => x.list.length);
  app.innerHTML = `<header class="bar"><h1>Tu progreso</h1><p class="sub">${L.length} tomas libres · ${streak()} días seguidos</p></header>
  ${L.length < 2 ? '<section class="card"><p>Con dos o más tomas de "Hablar libre" aquí ves cómo vas cambiando.</p></section>' : series.map(([t], i) => `<section class="card"><h3>${t}</h3><canvas class="chart" data-i="${i}" height="110"></canvas></section>`).join('')}
  ${exs.length ? `<section class="card"><h3>Ejercicios</h3><table class="tbl"><thead><tr><th>Ejercicio</th><th>Veces</th><th>Última</th><th>Mejor</th></tr></thead><tbody>${exs.map((x) => `<tr><td>${esc(EXERCISES[x.k].name)}</td><td>${x.list.length}</td><td>${x.list[x.list.length - 1].ex.score}</td><td>${Math.max(...x.list.map((s) => s.ex.score))}</td></tr>`).join('')}</tbody></table></section>` : ''}
  <a class="btn ghost wide" href="#historial">Ver todas las tomas</a>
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
  app.innerHTML = `<header class="bar"><a href="#progreso" class="back">‹ Progreso</a><h1>Todas las tomas</h1></header>
  <section class="list">${list.map((s) => `<a class="item" href="#sesion/${s.id}"><b>${esc(s.kind === 'libre' ? 'Hablar libre' : s.kind === 'archivo' ? 'Audio importado' : (EXERCISES[s.kind] || {}).name || s.kind)}</b><span>${fmtDate(s.date)} · ${Math.round(s.seconds || 0)} s · ${s.ex ? s.ex.score : s.scores ? s.scores.general : '–'}/100</span></a>`).join('') || '<p class="card">Todavía no hay tomas.</p>'}</section>`;
}

// ---------- ajustes ----------
function settingsView() {
  const eng = S.engine;
  app.innerHTML = `<header class="bar"><h1>Ajustes</h1></header>
  <section class="card"><h3>Pasar la voz a texto</h3>
    ${[['auto', 'Automático', `Ahora: ${ENGINES[autoEngine()].name} (${isPhone() ? 'celular' : 'computador'})`], ...Object.entries(ENGINES).map(([k, v]) => [k, v.name, v.detail])].map(([k, n, d]) => `<label class="radio"><input type="radio" name="eng" value="${k}" ${eng === k ? 'checked' : ''}><span><b>${n}</b><small>${esc(d)}</small></span></label>`).join('')}
    <p class="hint">Todo se procesa en tu equipo. Tu voz no sale a internet.</p>
    <button class="btn" data-act="lab">Probar los motores con mi voz</button></section>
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
  <p class="foot">Coach de oratoria · Hecho con herramientas libres: Vosk, Whisper (OpenAI), Parakeet (NVIDIA), Transformers.js, pitchy, ONNX Runtime.</p>
  ${nav('ajustes')}`;
}

// ---------- laboratorio: probar motores ----------
async function labView() {
  const withAudio = []; for (const s of [...sessions].reverse().slice(0, 8)) { if (await store.getAudio(s.id)) withAudio.push(s); }
  app.innerHTML = `<header class="bar"><a href="#ajustes" class="back">‹ Ajustes</a><h1>Probar los motores</h1><p class="sub">Compara cuánto tardan y qué tan bien te entienden en este equipo.</p></header>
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
  localStorage.removeItem('pk-ok');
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
    const pcm = await decodeFile(file); const { a, sc } = await analyzeTake(pcm, null); const fb = feedback(a, sc); const sid = uid();
    await store.saveSession({ id: sid, date: Date.now(), kind: 'archivo', topic: file.name, analysis: a, scores: sc, feedback: fb, seconds: pcm.length / 16000 });
    await store.saveAudio(sid, wavBlob(pcm)); await refresh(); current = null; location.hash = '#sesion/' + sid;
  } catch (err) { console.error(err); current = null; toast('No pude abrir ese archivo.'); route(); }
}

// ---------- eventos ----------
document.addEventListener('click', async (ev) => {
  const go = ev.target.closest('[data-go]'); if (go) { ev.preventDefault(); const [k, v] = go.dataset.go.split(':'); if (k === 'ex') startExercise(v); return; }
  const opt = ev.target.closest('[data-opt]'); if (opt) { const [id, o] = opt.dataset.opt.split('|'); startExercise(id, { option: isNaN(+o) ? o : +o }); return; }
  const rx = ev.target.closest('[data-retx]'); if (rx) { const m = location.hash.match(/sesion\/([^/?]+)/); if (m) retranscribe(m[1], rx.dataset.retx); return; }
  const del = ev.target.closest('[data-del]'); if (del) { if (await confirmView('¿Borrar esta toma?', 'Se borran sus medidas y su audio.', 'Borrar', 'Cancelar')) { await store.deleteSession(del.dataset.del); await refresh(); location.hash = '#inicio'; } return; }
  const lab = ev.target.closest('[data-lab]'); if (lab) { runLab(lab.dataset.lab); return; }
  const act = ev.target.closest('[data-act]'); if (!act) return; const a = act.dataset.act;
  if (a === 'begin') { if (current.id === 'libre') { const t = ($('#topic') || {}).value; if (t) { current.opts.topic = t; current.built = current.e.build({ topic: t }); } } takeView(); return; }
  if (a === 'rec') { beginTake(); return; }
  if (a === 'cancel') { if (current && current.rec) await current.rec.stop(); current = null; return; }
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

// temas propios: si la persona trajo temas de Claude, a veces salen en "Hablar libre"
const origBuild = EXERCISES.libre.build; EXERCISES.libre.build = (o) => origBuild({ ...o, topic: o.topic || ((S.topics || []).length && Math.random() < 0.5 ? pick(S.topics) : pick(TEMAS)) });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
refresh().then(route);
