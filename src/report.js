// El informe de una toma, en tres partes: tu plan (qué hacer ahora), escuchar (tu voz y tu texto, momento a momento)
// y datos (todas las medidas). Todo se puede tocar: cada momento, palabra o barra te lleva a escuchar ese instante.
import { CATS, DIMS, mmss, fullReport, trainPlan } from './insights.js';
import { TYPES, CONNECTORS, MODES } from './lexicon.js';
import { EXERCISES } from './exercises.js';
import { orb, icon } from './ui.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const catName = Object.fromEntries(CATS.map((c) => [c.id, c.name]));
const KIND = { mejorar: 'Para mejorar', idea: 'Para pensar', fuerte: 'Fortaleza' };
const low1 = (t) => t.charAt(0).toLowerCase() + t.slice(1);

// Radar de las áreas (SVG). Cada punta se puede tocar para ver los hallazgos de esa área.
function radar(D, base, hide = []) {
  const dims = DIMS.filter((d) => D[d.id] != null && !hide.includes(d.id)); const n = dims.length; if (n < 3) return '';
  const S = 300, cx = S / 2, cy = S / 2 + 4, R = 100;
  const pt = (k, v) => { const ang = -Math.PI / 2 + (k * 2 * Math.PI) / n; return [cx + Math.cos(ang) * R * v / 100, cy + Math.sin(ang) * R * v / 100]; };
  const poly = (vals) => vals.map((v, k) => pt(k, v).map((x) => x.toFixed(1)).join(',')).join(' ');
  const rings = [25, 50, 75, 100].map((r) => `<polygon class="rd-grid" points="${poly(dims.map(() => r))}"/>`).join('');
  const axes = dims.map((_, k) => { const [x, y] = pt(k, 100); return `<line class="rd-grid" x1="${cx}" y1="${cy}" x2="${x}" y2="${y}"/>`; }).join('');
  const labels = dims.map((d, k) => { const [x, y] = pt(k, 128); const v = D[d.id]; return `<g class="rd-lab" data-cat="${d.id}"><text x="${x}" y="${y - 6}" text-anchor="middle">${esc(d.name)}</text><text x="${x}" y="${y + 9}" text-anchor="middle" class="rd-v ${v < 60 ? 'low' : v >= 85 ? 'hi' : ''}">${v}</text></g>`; }).join('');
  const prev = base ? `<polygon class="rd-base" points="${poly(dims.map((d) => base[d.id] ?? 0))}"/>` : '';
  return `<svg class="radar" viewBox="0 0 ${S} ${S + 8}" role="img" aria-label="Puntaje por área"><defs><radialGradient id="rg"><stop offset="0" stop-color="rgba(34,211,238,.05)"/><stop offset="1" stop-color="rgba(139,92,246,.38)"/></radialGradient></defs>${rings}${axes}${prev}<polygon class="rd-area" points="${poly(dims.map((d) => D[d.id]))}"/>${labels}</svg>`;
}

function momentBtns(f) {
  if (!f.moments.length) return '';
  return `<div class="moms">${f.moments.map((m) => `<button class="mom" data-play="${m.t0.toFixed(2)},${m.t1.toFixed(2)}" title="${esc(m.label)}">▶ ${mmss(m.t0)}<small>${esc(String(m.label).replace(/[.,;:]+$/, '').slice(0, 30))}</small></button>`).join('')}</div>`;
}
const exBtn = (f) => (f.ex && EXERCISES[f.ex] ? `<button class="btn small" data-go="ex:${f.ex}">${icon('train')} Practicar: ${esc(EXERCISES[f.ex].name)}</button>` : '');
function findingCard(f, open = false) {
  return `<details class="fd ${f.kind}" data-cat="${f.cat}" data-kind="${f.kind}" ${open ? 'open' : ''}><summary><span class="fd-k">${KIND[f.kind]} · ${esc(catName[f.cat])}</span><b>${esc(f.title)}</b>${f.moments.length ? `<span class="fd-n">▶ ${f.moments.length}</span>` : ''}</summary><p>${esc(f.text)}</p>${momentBtns(f)}${exBtn(f)}</details>`;
}
// La prioridad: grande, con qué pasó, dónde escucharlo y cómo entrenarlo
function focusCard(f) {
  const e = f.ex && EXERCISES[f.ex];
  return `<section class="card focus"><span class="tagk">Tu prioridad · ${esc(catName[f.cat])}</span><h2>${esc(f.title)}</h2><p>${esc(f.text)}</p>${f.moments.length ? `<p class="hint">Escucha dónde pasó:</p>${momentBtns(f)}` : ''}
    ${e ? `<div class="how"><b>Cómo entrenarlo</b>${esc(e.desc)}</div><button class="btn primary wide" data-go="ex:${f.ex}">${icon('train')} Practicar: ${esc(e.name)}</button>` : ''}</section>`;
}
// Tu plan de entrenamiento: qué ejercicios hacer, en qué orden y por qué (sale de lo que encontré en esta toma)
function planHTML(F, D) {
  const P = trainPlan(F, D, (x) => !!EXERCISES[x]); if (!P.length) return '';
  const howMany = (i) => (i === 0 ? '3 veces esta semana' : i === 1 ? '2 veces esta semana' : '1 vez esta semana');
  return `<section class="card"><h3>${icon('train')} Tu plan de entrenamiento</h3><p class="hint">Sale de esta toma: primero lo que más te resta. Haz el primero hoy y vuelve a Hablar libre al final de la semana para ver si bajó.</p>
    <ol class="tplan">${P.map((p, i) => { const e = EXERCISES[p.ex]; return `<li><div><b>${esc(e.name)}</b><span class="hint">${esc(e.trains)} · ${e.min} min · ${howMany(i)}</span><span>Por qué: ${esc(low1(p.why))}${p.score != null && p.score < 85 ? ` (${esc(catName[p.dim] || p.dim)}: ${p.score})` : ''}.</span></div><button class="btn small${i === 0 ? ' primary' : ''}" data-go="ex:${p.ex}">Hacer</button></li>`; }).join('')}</ol></section>`;
}
// Dónde aparecieron muletillas y dudas a lo largo de la toma (barras por tramos de 10 s; tocar una barra la reproduce)
function stripHTML(a) {
  const dur = a.dur || a.talkDur || 0; if (dur < 8) return '';
  const bin = dur > 150 ? 20 : 10, nb = Math.ceil(dur / bin);
  const B = Array.from({ length: nb }, (_, k) => ({ t0: k * bin, f: 0, d: 0, m: 0 }));
  for (const f of a.fillers || []) if (['muletilla', 'relleno', 'cierre', 'conector'].includes(f.kind)) { const b = B[Math.min(nb - 1, Math.floor(f.t / bin))]; if (b) b.f++; }
  for (const p of a.pauses || []) { const b = B[Math.min(nb - 1, Math.floor(p.at / bin))]; if (!b) continue; if (p.kind === 'de duda') b.d++; else if (p.kind === 'a mitad de frase') b.m++; }
  const mx = Math.max(1, ...B.map((b) => b.f + b.d + b.m)); if (B.every((b) => !b.f && !b.d && !b.m)) return `<section class="card"><h3>${icon('chart')} Muletillas y dudas en el tiempo</h3><p>Ni muletillas ni pausas de duda en toda la toma.</p></section>`;
  const worst = B.reduce((x, y) => (y.f + y.d + y.m > x.f + x.d + x.m ? y : x));
  return `<section class="card"><h3>${icon('chart')} Muletillas y dudas en el tiempo</h3><div class="strip">${B.map((b) => { const h = (v) => (v / mx) * 100; return `<button class="sb" data-play="${b.t0.toFixed(2)},${Math.min(dur, b.t0 + bin).toFixed(2)}" title="${mmss(b.t0)}: ${b.f} muletillas, ${b.d + b.m} pausas de duda"><i class="s-m" style="height:${h(b.m)}%"></i><i class="s-d" style="height:${h(b.d)}%"></i><i class="s-f" style="height:${h(b.f)}%"></i></button>`; }).join('')}</div>
    <div class="sx"><span>0:00</span><span>${mmss(dur)}</span></div><div class="legend"><span class="lg-f">Muletillas</span><span class="lg-d">Pausas de duda</span><span class="lg-m">Pausas a mitad de frase</span></div>
    <p class="hint">Cada barra son ${bin} segundos. El tramo más cargado empieza en ${mmss(worst.t0)}: tócalo para escucharlo.</p></section>`;
}
// Tus pausas por duración y por tipo
function pausesHTML(a) {
  const P = a.pauses || []; if (P.length < 2) return '';
  const bins = [['Cortas (menos de 0,5 s)', 0, 0.5], ['Medianas (0,5 a 1 s)', 0.5, 1], ['Largas (1 a 2 s)', 1, 2], ['Muy largas (más de 2 s)', 2, 99]];
  const rows = bins.map(([n, lo, hi]) => { const g = P.filter((p) => p.len >= lo && p.len < hi); return { n, ok: g.filter((p) => p.kind === 'entre ideas').length, bad: g.filter((p) => p.kind !== 'entre ideas').length, first: g[0] }; });
  const mx = Math.max(1, ...rows.map((r) => r.ok + r.bad)); const okAll = P.filter((p) => p.kind === 'entre ideas').length;
  return `<section class="card"><h3>${icon('wave')} Tus pausas</h3><div class="hbars">${rows.map((r) => `<button class="hb2" ${r.first ? `data-play="${Math.max(0, r.first.at - 1.5).toFixed(2)},${(r.first.at + r.first.len + 1).toFixed(2)}"` : ''}><span>${esc(r.n)}</span><i><b class="ok" style="width:${(r.ok / mx) * 100}%"></b><b class="bad" style="width:${(r.bad / mx) * 100}%"></b></i><em>${r.ok + r.bad}</em></button>`).join('')}</div>
    <div class="legend"><span class="lg-ok">Al terminar una idea</span><span class="lg-d">De duda o a mitad de frase</span></div><p class="hint">${okAll} de ${P.length} pausas cayeron donde deben: al terminar una idea. Esas son las que dan seguridad.</p></section>`;
}
// Cómo cambiaste del inicio al final
function thirdsHTML(a) {
  const T = a.thirds; if (!T || T.length !== 3 || (a.talkDur || 0) < 15) return '';
  const mxs = Math.max(0.1, ...T.map((t) => t.sps)); const dbs = T.map((t) => t.db).filter((x) => x != null); const dmin = Math.min(...dbs) - 3, dmax = Math.max(...dbs);
  const bar = (v, max, lbl) => `<div class="tb"><i style="height:${Math.max(6, (v / max) * 100)}%"></i><span>${lbl}</span></div>`;
  return `<section class="card"><h3>${icon('chart')} Del inicio al final</h3><div class="thirds"><div><p class="lbl">Velocidad (sílabas por segundo)</p><div class="tbars">${T.map((t, k) => bar(t.sps, mxs, `${['Inicio', 'Mitad', 'Final'][k]}<b>${t.sps.toFixed(1)}</b>`)).join('')}</div></div>
    ${dbs.length === 3 ? `<div><p class="lbl">Volumen</p><div class="tbars">${T.map((t, k) => bar(t.db - dmin, dmax - dmin || 1, `${['Inicio', 'Mitad', 'Final'][k]}<b>${t.db - T[0].db >= 0 ? '+' : ''}${(t.db - T[0].db).toFixed(0)} dB</b>`)).join('')}</div></div>` : ''}</div>
    <p class="hint">Lo ideal: un ritmo parejo o un poco más lento al final, y la misma energía hasta la última frase.</p></section>`;
}
// Lo que te tocó en la toma (tema, preguntas, palabras) y en qué momento dijiste cada palabra
const WORD_EX = new Set(['palabras', 'historia3', 'coherencia']);
function promptHTML(s) {
  const P = s.prompt;
  if (WORD_EX.has(s.kind) && !(P && (P.words || []).length) && s.analysis && s.analysis.hasWords) return `<section class="card prompt"><h3>${icon('target')} Lo que te tocó</h3><p class="hint">Esta toma es de antes de que la app guardara las palabras del reto. Escribe el tema y las palabras${s.kind === 'palabras' ? ' en el orden en que salieron' : ''}, separadas por comas, y las busco y marco en tu transcripción${s.kind === 'palabras' ? ' (también recalculo la nota del reto)' : ''}.</p><label class="lbl" for="ptin">Tema o frase inicial</label><input id="ptin" class="inp" placeholder="El tema que te salió al empezar" maxlength="200"><label class="lbl" for="pwin">Palabras</label><input id="pwin" class="inp" placeholder="montaña, reloj, hielo…" maxlength="200"><button class="btn primary wide" data-act="setprompt" style="margin-top:8px">${icon('check')} Marcar estas palabras</button></section>`;
  if (!P || (!(P.topics || []).length && !(P.words || []).length)) return '';
  const ws = P.words || [], said = ws.filter((x) => x.i >= 0).length;
  return `<section class="card prompt"><h3>${icon('target')} Lo que te tocó</h3>
    ${(P.topics || []).map((t, k) => `<p class="topic-s">${P.topics.length > 1 ? `<b>${k + 1}.</b> ` : ''}${esc(t)}</p>`).join('')}
    ${ws.length ? `<p class="lbl">Palabras · dijiste ${said} de ${ws.length}</p><div class="pwords">${ws.map((x) => x.i >= 0 ? `<button class="pw ok" data-play="${Math.max(0, x.t - 1.5).toFixed(2)},${(x.t + 2).toFixed(2)}"><b>${esc(x.w)}</b><span>${x.at != null ? `salió ${mmss(x.at)} · ` : ''}la dijiste ${mmss(x.t)} ▶</span></button>` : `<span class="pw no"><b>${esc(x.w)}</b><span>${x.at != null ? `salió ${mmss(x.at)} · ` : ''}no la encontré</span></span>`).join('')}</div><p class="hint">En «Escuchar», tu transcripción tiene marcadas estas palabras. Si dijiste una y aparece como no encontrada, revisa cómo la escribió el reconocedor ahí.</p>` : ''}</section>`;
}
function verdict(D, S) {
  const g = D.general;
  const head = g >= 85 ? 'Muy buena toma.' : g >= 70 ? 'Buena toma.' : g >= 55 ? 'Vas bien, con cosas claras por mejorar.' : 'Hay bastante por mejorar, y está claro por dónde empezar.';
  const good = S.goods[0] ? ` Lo más fuerte: ${low1(S.goods[0].title)}.` : '';
  const fix = S.fixes[0] ? ` Tu prioridad: ${low1(S.fixes[0].title)}.` : ' No encontré nada importante que corregir.';
  return head + good + fix;
}

// Transcripción con capas: cada palabra lleva sus marcas y se elige qué capas ver.
const LAYERS = [
  { id: 'fill', name: 'Muletillas', on: true }, { id: 'pz', name: 'Pausas', on: true }, { id: 'gram', name: 'Errores', on: true }, { id: 'off', name: 'Fuera del tema', on: true },
  { id: 'rep', name: 'Repeticiones', on: false }, { id: 'vag', name: 'Vagas', on: false }, { id: 'con', name: 'Conectores', on: false }, { id: 'rich', name: 'Precisas', on: false },
  { id: 'inf', name: 'Informal', on: false }, { id: 'hed', name: 'Restan seguridad', on: false }, { id: 'key', name: 'Clave', on: false },
];
function transcript(a, L, P = null) {
  const W = a.words; const cls = W.map(() => new Set());
  if (P && P.words) P.words.forEach((x) => { if (x.i >= 0 && cls[x.i]) cls[x.i].add('reto'); });
  const mark = (i, n, c) => { for (let k = 0; k < Math.max(1, n); k++) if (cls[i + k]) cls[i + k].add(c); };
  for (const f of a.fillers) if (f.i >= 0) mark(f.i, f.n, f.kind === 'estirada' ? 'str' : f.kind === 'repeticion' ? 'rep' : 'fill');
  if (L && L.ok) {
    L.repeated.forEach((r) => r.moments.forEach((m) => mark(m.i, 1, r.isKey ? 'key' : 'rep')));
    L.closeRep.forEach((c) => c.moments.forEach((m) => mark(m.i, 1, 'rep')));
    L.keywords.forEach((k) => W.forEach((w, i) => { if (cls[i] && w.w.toLowerCase().replace(/[^\p{L}]/gu, '') === k.form) cls[i].add('key'); }));
    L.clarity.vague.forEach((v) => mark(v.i, v.n, 'vag')); L.clarity.intens.forEach((v) => mark(v.i, v.n, 'vag'));
    L.connectors.forEach((c) => mark(c.i, c.n, 'con')); L.vocab.rich.forEach((r) => mark(r.i, 1, 'rich'));
    L.register.informal.forEach((r) => mark(r.i, r.n, 'inf')); L.register.vulgar.forEach((r) => mark(r.i, r.n, 'inf'));
    L.clarity.hedges.forEach((h) => mark(h.i, h.n, 'hed')); L.clarity.apologies.forEach((h) => mark(h.i, h.n, 'hed'));
    (L.grammar || []).forEach((g) => mark(g.i, g.n, 'gram')); ((L.connUse && L.connUse.pairs) || []).forEach((g) => mark(g.i, g.n, 'gram'));
    const sm = L.coherence.sem; if (sm) sm.off.forEach((o) => mark(o.i, o.n, 'off'));
  }
  const pauseAfter = new Map(); for (const p of a.pauses) { let j = -1; for (let k = 0; k < W.length; k++) { if (W[k].s < p.at - 0.05) j = k; else break; } if (j >= 0) pauseAfter.set(j, p); }
  const ehAt = a.fillers.filter((f) => f.byEar && f.i < 0);
  return W.map((w, k) => {
    const ehs = ehAt.filter((f) => f.t >= (W[k - 1] ? W[k - 1].e - 0.05 : -1) && f.t < w.s + 0.05).map(() => '<span class="tag fill">eh</span>').join('');
    const p = pauseAfter.get(k);
    return `${ehs}<span class="w ${[...cls[k]].join(' ')}" data-i="${k}" data-t="${w.s}" data-e="${w.e}">${esc(w.w)}</span>${p ? `<span class="pz ${p.kind === 'entre ideas' ? 'ok' : 'bad'}" title="pausa de ${p.len.toFixed(1)} s, ${p.kind}">${p.len >= 1 ? '‖' : '|'}</span>` : ''}`;
  }).join(' ');
}

// El hilo del discurso: una barra por idea; su altura es cuánto tiene que ver con el tema (o con lo demás que dijiste)
function flowHTML(L) {
  const co = L.coherence; const sm = co.sem;
  if (sm && sm.units.length >= 2) {
    const val = (u) => (u.topic != null ? u.topic : u.central);
    const hi = co.topicGiven ? 0.3 : 0.4, lo = co.topicGiven ? 0.14 : 0.2;
    const offSet = new Set(sm.off.map((o) => o.i));
    return `<section class="card"><h3>${icon('link')} El hilo de tu discurso</h3>
      <div class="flow">${sm.units.map((u) => { const v = val(u); const c = offSet.has(u.from) ? 'out' : v >= hi ? 'in' : v >= lo ? 'mid' : 'out'; return `<button class="${c}" style="height:${Math.round(18 + Math.max(0, Math.min(1, v / 0.6)) * 82)}%" data-play="${u.t0.toFixed(2)},${u.t1.toFixed(2)}" title="${esc(u.text.slice(0, 80))}"></button>`; }).join('')}</div>
      <p class="hint">Cada barra es una idea. ${co.topicGiven ? `Su altura es cuánto tiene que ver con "${esc(co.topic)}"` : 'Su altura es cuánto se relaciona con lo demás que dijiste'}: azul va al centro, amarillo se aleja un poco y rojo se sale. Toca una para escucharla.${co.topicGiven && sm.topicSim != null ? ` Relación con el tema: <b>${({ alto: 'alta', medio: 'media', bajo: 'baja' })[sm.topicLevel]}</b>.` : ''}</p></section>`;
  }
  if (co.segs.length > 1) return `<section class="card"><h3>${icon('link')} El hilo de tu discurso</h3><div class="flow">${co.segs.map((g) => `<button class="${g.hitKey || g.hitTopic ? 'in' : g.nContent >= 6 ? 'out' : 'mid'}" style="height:${Math.min(100, 25 + (g.hitKey + g.hitTopic) * 18)}%" data-play="${g.t0.toFixed(2)},${g.t1.toFixed(2)}"></button>`).join('')}</div><p class="hint">Cada barra es un tramo: más alta donde aparecen tus palabras clave o tu tema. Con el analizador de sentido (se baja una vez) la app entiende el tema aunque uses otras palabras.</p></section>`;
  return '';
}

export function reportHTML(s, { hasAudio, base, prompt, extra = '', prevAvg = null }) {
  const a = s.analysis; const ctx = { type: 'general', topic: '', mode: 'preparado', ...(s.ctx || {}) };
  const R = fullReport(a, { ...ctx, sem: s.sem || null }); const { L, F, D, S } = R;
  const T = TYPES[ctx.type] || TYPES.general;
  const nBy = (k) => F.filter((f) => f.kind === k).length;
  const catsWith = CATS.filter((c) => F.some((f) => f.cat === c.id));
  const hide = T.wantsAudience ? [] : ['publico'];
  const LY = s.prompt && s.prompt.words && s.prompt.words.some((x) => x.i >= 0) ? [{ id: 'reto', name: 'Palabras del reto', on: true }, ...LAYERS] : LAYERS;
  const dimsShown = DIMS.filter((d) => D[d.id] != null && !hide.includes(d.id));
  const deltas = prevAvg ? dimsShown.map((d) => ({ d, x: D[d.id] - prevAvg[d.id] })).filter((x) => prevAvg[x.d.id] != null && Math.abs(x.x) >= 5).sort((p, q) => Math.abs(q.x) - Math.abs(p.x)).slice(0, 3) : [];
  const gDelta = prevAvg && prevAvg.general != null ? D.general - prevAvg.general : null;
  const html = `
  <section class="card rhero">${orb(D.general, 136, 'general')}
    <div><p class="kicker">Tu informe</p><p class="verdict">${esc(verdict(D, S))}</p>
    <div class="ctxchips"><span class="chip">${esc(T.name)}</span><span class="chip">${esc((MODES[ctx.mode] || MODES.preparado).name)}</span>${ctx.topic ? `<span class="chip">${esc(ctx.topic.length > 38 ? ctx.topic.slice(0, 36) + '…' : ctx.topic)}</span>` : ''}<button class="chip edit" data-act="ctxedit">${icon('edit')} Ajustar</button></div>
    ${gDelta != null || deltas.length ? `<div class="delta">${gDelta != null ? `<span class="${gDelta >= 0 ? 'up' : 'dn'}">General ${gDelta >= 0 ? '+' : ''}${gDelta} vs. tu promedio</span>` : ''}${deltas.map((x) => `<span class="${x.x > 0 ? 'up' : 'dn'}">${esc(x.d.name)} ${x.x > 0 ? '+' : ''}${x.x}</span>`).join('')}</div>` : ''}</div></section>
  <section class="card ctxpanel" id="ctxp"><p class="hint">Dime cómo fue esta toma y recalculo todo: no se espera lo mismo de una entrevista improvisada que de una exposición preparada.</p>
    <label class="lbl">Tipo de discurso</label><div class="typegrid" id="rtype">${Object.entries(TYPES).filter(([k0, t]) => !t.hidden || k0 === ctx.type).map(([k, t]) => `<button data-v="${k}" class="${k === ctx.type ? 'on' : ''}">${esc(t.name)}</button>`).join('')}</div>
    <label class="lbl">Cómo lo hiciste</label><div class="seg" id="rmode">${Object.entries(MODES).map(([k, m]) => `<button data-v="${k}" class="${k === ctx.mode ? 'on' : ''}">${esc(m.name)}</button>`).join('')}</div>
    <label class="lbl" for="rtopic">Tema</label><input id="rtopic" class="inp" value="${esc(ctx.topic || '')}" placeholder="Escríbelo para medir si te mantuviste en él" maxlength="140">
    <button class="btn primary wide" data-act="ctxapply">${icon('check')} Recalcular</button></section>
  <nav class="rtabs" role="tablist"><button data-tab="plan" class="on">Tu plan</button><button data-tab="oir">Escuchar</button><button data-tab="datos">Datos</button></nav>
  <div class="pane on" id="p-plan">
    ${promptHTML(s)}
    ${S.fixes.length ? focusCard(S.fixes[0]) : '<section class="card"><h3>Nada urgente que corregir</h3><p>Prueba un tipo de discurso más exigente o un entrenamiento nuevo para seguir subiendo.</p></section>'}
    ${planHTML(F, D)}
    ${S.fixes.length > 1 ? `<p class="sect">Después</p>${S.fixes.slice(1).map((f) => findingCard(f, false)).join('')}` : ''}
    ${S.goods.length ? `<p class="sect">Lo que ya dominas</p><div class="goodgrid">${S.goods.map((f) => `<div class="gd"><b>${esc(f.title)}</b><span>${esc(f.text)}</span></div>`).join('')}</div>` : ''}
    ${extra}
    ${a.hasWords && prompt ? `<section class="card claude"><h3>${icon('chat')} Corrección a fondo con Claude</h3><p>La app ya hizo el análisis. Claude lo completa con lo que una app no puede juzgar: si tus ideas convencen, si el razonamiento se sostiene y cómo quedaría tu discurso reescrito. Va todo en <b>un solo mensaje</b> (unas ${prompt.split(/\s+/).length} palabras).</p><details><summary>Ver lo que se envía</summary><pre class="prompt">${esc(prompt)}</pre></details><button class="btn primary wide" data-act="claude">${icon('copy')} Copiar y abrir Claude</button><p class="hint">Si el mensaje no aparece escrito en Claude, pégalo (mantén presionado y "Pegar").</p></section>` : ''}
    <p class="sect">Todo lo que encontré · ${F.length}</p>
    <div class="chips filt" id="fk"><button class="chip on" data-fk="all">Todo</button><button class="chip" data-fk="mejorar">Mejorar ${nBy('mejorar')}</button><button class="chip" data-fk="idea">Pensar ${nBy('idea')}</button><button class="chip" data-fk="fuerte">Fortalezas ${nBy('fuerte')}</button></div>
    <div class="chipbar filt" id="fc"><button class="chip on" data-fc="all">Todas las áreas</button>${catsWith.map((c) => `<button class="chip" data-fc="${c.id}">${esc(c.name)}</button>`).join('')}</div>
    <div id="flist">${F.map((f) => findingCard(f)).join('')}</div>
  </div>
  <div class="pane" id="p-oir">
    ${hasAudio ? `<section class="card player" id="player"><button class="pbtn" data-act="pp" aria-label="Reproducir">${icon('play')}</button><div class="ptrack" id="ptrack"><canvas id="wave"></canvas><i class="ph" id="ph"></i></div><span class="ptime" id="ptime">0:00</span></section><p class="nowp" id="nowp">Toca cualquier palabra, barra o punto para escuchar ese momento.</p>` : ''}
    ${a.hasWords ? `<section class="card"><h3>${icon('book')} Tu transcripción</h3><div class="chips layers" id="lay">${LY.map((l) => `<button class="chip lay-${l.id} ${l.on ? 'on' : ''}" data-lay="${l.id}">${esc(l.name)}</button>`).join('')}</div>
      <div class="tx ${LY.filter((l) => l.on).map((l) => 'show-' + l.id).join(' ')}" id="tx">${transcript(a, L, s.prompt)}</div></section>` : '<section class="card"><p>Esta toma no tiene transcripción, así que el informe muestra solo lo que se mide por el sonido.</p></section>'}
    <section class="card"><h3>${icon('wave')} Tu voz en el tiempo</h3><canvas id="tl" height="190"></canvas>
      <div class="legend"><span class="lg-pitch">Tono</span><span class="lg-vol">Volumen</span><span class="lg-pace">Velocidad</span><span class="lg-bad">Pausa de duda</span><span class="lg-mark">Momento a mejorar</span></div></section>
    ${a.clean ? `<section class="card"><h3>Tu texto sin muletillas</h3><p class="clean">${esc(a.clean)}</p><div class="row2"><button class="btn" data-act="say">${icon('speaker')} Escucharlo</button><button class="btn" data-act="copyclean">${icon('copy')} Copiar</button></div></section>` : ''}
  </div>
  <div class="pane" id="p-datos">
    <section class="card"><h3>${icon('target')} Tus áreas</h3>${radar(D, base, hide)}${base ? '<p class="hint center">La línea punteada es tu punto de partida (tus primeras tomas).</p>' : ''}
      <div class="dims">${dimsShown.map((d) => `<button class="dm ${D[d.id] < 60 ? 'low' : ''}" data-fc="${d.id}"><span>${esc(d.name)}</span><i><b style="width:${D[d.id]}%"></b>${prevAvg && prevAvg[d.id] != null ? `<u style="left:${prevAvg[d.id]}%"></u>` : ''}</i><em>${D[d.id]}${prevAvg && prevAvg[d.id] != null && D[d.id] !== prevAvg[d.id] ? `<small class="${D[d.id] > prevAvg[d.id] ? 'up' : 'dn'}">${D[d.id] > prevAvg[d.id] ? '+' : ''}${D[d.id] - prevAvg[d.id]}</small>` : ''}</em></button>`).join('')}</div>
      <p class="hint">Toca un área para ver sus hallazgos.${prevAvg ? ' La rayita blanca es tu promedio de las últimas tomas.' : ''}</p></section>
    ${stripHTML(a)}${pausesHTML(a)}${thirdsHTML(a)}
    ${L && L.ok ? flowHTML(L) + vocabHTML(L) + connHTML(L) + sentHTML(L) : ''}
    <section class="nums">
      <div><b>${a.rate.wpm || '–'}</b><span>palabras por minuto</span></div>
      <div><b>${a.rate.sps}</b><span>sílabas por segundo</span></div>
      <div><b>${a.counts.muletillas + a.counts.rellenos}</b><span>muletillas y "eh"</span></div>
      <div><b>${a.pauses.filter((p) => p.kind !== 'entre ideas').length}</b><span>pausas de duda</span></div>
      <div><b>${a.pitch.sdSt}</b><span>variedad de tono (semitonos)</span></div>
      <div><b>${a.finals.statements ? `${a.finals.rising}/${a.finals.statements}` : '–'}</b><span>afirmaciones que suben al final</span></div>
      ${L && L.ok ? `<div><b>${L.nWords}</b><span>palabras</span></div><div><b>${Math.round(L.vocab.mattr * 100)} %</b><span>variedad de vocabulario</span></div>
      <div><b>${L.sentences.avg}</b><span>palabras por frase</span></div><div><b>${L.nConnTypes}/8</b><span>tipos de conectores</span></div><div><b>${L.register.score}</b><span>formalidad: ${esc(L.register.label)}</span></div><div><b>${(L.grammar || []).length}</b><span>errores del idioma</span></div>` : ''}
    </section>
  </div>`;
  return { html, R };
}

function vocabHTML(L) {
  const reps = L.repeated.slice(0, 6);
  return `<section class="card"><h3>${icon('book')} Tu vocabulario</h3>
    <div class="meter"><span>Variedad</span><div class="bar-s"><i style="width:${Math.round(L.vocab.mattr * 100)}%"></i></div><b>${Math.round(L.vocab.mattr * 100)} %</b></div>
    ${L.vocab.freq ? `<div class="meter"><span>Palabras poco comunes</span><div class="bar-s"><i style="width:${Math.min(100, Math.round(L.vocab.richShare * 400))}%"></i></div><b>${Math.round(L.vocab.richShare * 100)} %</b></div>` : ''}
    ${L.keywords.length ? `<p class="lbl">Tus palabras clave</p><div class="chips">${L.keywords.map((k) => `<button class="chip" data-hl="${esc(k.form)}">${esc(k.form)} <b>${k.n}</b></button>`).join('')}</div>` : ''}
    ${reps.length ? `<p class="lbl">Las que más repetiste</p><ul class="reps">${reps.map((r) => `<li><button class="chip ${r.isKey ? '' : 'warn'}" data-hl="${esc(r.form)}">${esc(r.form)} <b>${r.count}</b></button>${r.syn ? ` <span class="hint">prueba: ${esc(r.syn.slice(0, 4).join(', '))}</span>` : ''}</li>`).join('')}</ul>` : ''}
    ${(L.grammar || []).length ? `<p class="lbl">Errores del idioma</p><ul class="reps">${L.grammar.map((g) => `<li><button class="chip warn" data-play="${g.t0},${g.t1}">${esc(g.label)}</button> <span class="hint">→ ${esc(g.fix)}</span></li>`).join('')}</ul>` : ''}
    ${L.vocab.rich.length ? `<p class="lbl">Palabras precisas que usaste</p><div class="chips">${L.vocab.rich.slice(0, 12).map((r) => `<button class="chip good" data-play="${r.t0},${r.t1}">${esc(r.w.toLowerCase())}</button>`).join('')}</div>` : ''}
  </section>`;
}
function connHTML(L) {
  const max = Math.max(1, ...Object.values(L.connTypes));
  return `<section class="card"><h3>${icon('link')} Cómo unes las ideas</h3><div class="hbars">${Object.entries(CONNECTORS).map(([k, c]) => { const n = L.connTypes[k] || 0; const ex = L.connectors.filter((x) => x.type === k); return `<button class="hb ${n ? '' : 'zero'}" ${ex[0] ? `data-play="${ex[0].t0},${ex[0].t1}"` : ''}><span>${esc(c.name)}</span><i style="width:${(n / max) * 100}%"></i><b>${n}</b></button>`; }).join('')}</div>
    <p class="hint">${L.connectors.length ? `Usaste: ${esc([...new Set(L.connectors.map((c) => c.label.toLowerCase().replace(/[.,;:]/g, '')))].slice(0, 10).join(', '))}.` : 'No usaste conectores.'} Los tipos en gris son los que te faltaron.</p></section>`;
}
function sentHTML(L) {
  const ls = L.sentences.lens; if (ls.length < 2) return '';
  const max = Math.max(...ls.map((x) => x.len), 12);
  return `<section class="card"><h3>${icon('chart')} Tus frases</h3><div class="vbars">${ls.map((x) => `<button class="vb ${x.len > 32 ? 'long' : x.len < 4 ? 'short' : ''}" style="height:${Math.max(6, (x.len / max) * 100)}%" data-play="${x.t0},${x.t1}" title="${x.len} ${x.len === 1 ? 'palabra' : 'palabras'}"></button>`).join('')}</div>
    <p class="hint">Cada barra es una frase: ${ls.length} frases, ${L.sentences.avg} palabras en promedio. En rojo, las de más de 32 palabras. Toca una para escucharla.</p></section>`;
}

// Línea de tiempo: tono, volumen, velocidad, pausas y momentos a mejorar. Tocarla reproduce ese instante.
export function drawTimeline(a, F) {
  const c = document.getElementById('tl'); if (!c || !c.clientWidth) return;
  const W = c.clientWidth, H = 190; c.width = W * devicePixelRatio; c.height = H * devicePixelRatio; const g = c.getContext('2d'); g.scale(devicePixelRatio, devicePixelRatio);
  const T = a.dur || 1; const X = (t) => (t / T) * W;
  g.fillStyle = 'rgba(255,255,255,.14)'; for (const p of a.contour) { const h = Math.max(0, (p[2] + 60) * 1.1); g.fillRect(X(p[0]), H - 20 - h * 0.55, 2, h * 0.55); }
  g.fillStyle = 'rgba(251,113,133,.28)'; for (const p of a.pauses) if (p.kind !== 'entre ideas') g.fillRect(X(p.at), 0, Math.max(2, X(p.len)), H - 20);
  const vs = a.contour.filter((p) => p[1] != null).map((p) => p[1]);
  if (vs.length) { const lo = Math.min(...vs) - 1, hi = Math.max(...vs) + 1; const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#22d3ee'); gr.addColorStop(0.6, '#8b5cf6'); gr.addColorStop(1, '#f472b6'); g.strokeStyle = gr; g.lineWidth = 2; g.shadowColor = 'rgba(34,211,238,.6)'; g.shadowBlur = 6; g.beginPath(); let on = false, lt = -9;
    for (const p of a.contour) { if (p[1] == null || p[0] - lt > 0.3) on = false; if (p[1] == null) continue; const x = X(p[0]), y = 12 + (1 - (p[1] - lo) / (hi - lo || 1)) * 110; if (!on) { g.moveTo(x, y); on = true; } else g.lineTo(x, y); lt = p[0]; } g.stroke(); g.shadowBlur = 0; }
  if (a.paceLine && a.paceLine.length > 1) { g.strokeStyle = '#f472b6'; g.lineWidth = 1.5; g.setLineDash([4, 3]); g.beginPath(); a.paceLine.forEach((p, k) => { const y = 12 + (1 - Math.min(7, p[2]) / 7) * 110; if (!k) g.moveTo(X(p[0]), y); else g.lineTo(X(p[0]), y); }); g.stroke(); g.setLineDash([]); }
  g.fillStyle = '#fb7185'; for (const f of F.filter((x) => x.kind === 'mejorar')) for (const m of f.moments) { g.beginPath(); g.arc(X(m.t0), H - 10, 3.5, 0, 7); g.fill(); }
  g.fillStyle = '#9aa3c7'; g.font = '10px Grotesk, sans-serif'; const step = T > 120 ? 30 : T > 40 ? 10 : 5; for (let t = 0; t < T; t += step) g.fillText(mmss(t), X(t) + 2, H - 22);
  c.onclick = (ev) => { const r = c.getBoundingClientRect(); const t = ((ev.clientX - r.left) / r.width) * T; c.dispatchEvent(new CustomEvent('seek', { bubbles: true, detail: t })); };
}
function drawWave(a) {
  const c = document.getElementById('wave'); if (!c || !c.clientWidth) return;
  const W = c.clientWidth, H = c.clientHeight || 40; c.width = W * devicePixelRatio; c.height = H * devicePixelRatio; const g = c.getContext('2d'); g.scale(devicePixelRatio, devicePixelRatio);
  const T = a.dur || 1; const n = Math.max(10, Math.floor(W / 3)); const bins = new Array(n).fill(-80);
  for (const p of a.contour) { const k = Math.min(n - 1, Math.floor((p[0] / T) * n)); bins[k] = Math.max(bins[k], p[2]); }
  const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#22d3ee'); gr.addColorStop(0.6, '#8b5cf6'); gr.addColorStop(1, '#f472b6'); g.fillStyle = gr; g.globalAlpha = 0.85;
  bins.forEach((db, k) => { const h = Math.max(2, Math.max(0, Math.min(1, (db + 55) / 45)) * (H - 4)); g.fillRect(k * 3, (H - h) / 2, 2, h); });
}

// Interacción: reproducir momentos, resaltar palabras mientras suena, pestañas, filtros y capas.
export function bindReport(root, { audioUrl, a, F, onCtx }) {
  const aud = new Audio(); let stopAt = null; let playingBtn = null;
  if (audioUrl) aud.src = audioUrl;
  const words = [...root.querySelectorAll('#tx .w')];
  const nowp = root.querySelector('#nowp'); const ph = root.querySelector('#ph'); const pt = root.querySelector('#ptime'); const pbtn = root.querySelector('.pbtn');
  const T = a.dur || 1;
  const setBtn = () => { if (pbtn) pbtn.innerHTML = icon(aud.paused ? 'play' : 'pause'); };
  const play = (t0, t1, btn) => { if (!audioUrl) return; aud.currentTime = Math.max(0, t0 - 0.4); stopAt = t1 != null ? t1 + 0.5 : null; aud.play().catch(() => {}); if (playingBtn) playingBtn.classList.remove('playing'); playingBtn = btn || null; if (btn) btn.classList.add('playing'); if (nowp) nowp.textContent = `Escuchando ${mmss(t0)}${t1 != null ? ` a ${mmss(t1)}` : ''}`; };
  aud.addEventListener('timeupdate', () => {
    const t = aud.currentTime; if (stopAt != null && t >= stopAt) { aud.pause(); stopAt = null; }
    if (ph) ph.style.left = `${Math.min(100, (t / T) * 100)}%`; if (pt) pt.textContent = mmss(t);
    for (const w of words) { const on = t >= +w.dataset.t - 0.02 && t < +w.dataset.e + 0.05 && !aud.paused; if (w.classList.contains('now') !== on) w.classList.toggle('now', on); }
  });
  aud.addEventListener('play', setBtn); aud.addEventListener('pause', () => { setBtn(); if (playingBtn) { playingBtn.classList.remove('playing'); playingBtn = null; } words.forEach((w) => w.classList.remove('now')); });
  root.addEventListener('seek', (ev) => play(ev.detail, null));
  const track = root.querySelector('#ptrack'); if (track) track.addEventListener('click', (ev) => { const r = track.getBoundingClientRect(); play(((ev.clientX - r.left) / r.width) * T + 0.4, null); });
  const tab = (id) => { root.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === id)); root.querySelectorAll('.pane').forEach((p) => p.classList.toggle('on', p.id === 'p-' + id)); if (id === 'oir') { drawTimeline(a, F); drawWave(a); } };
  const filter = () => {
    const k = (root.querySelector('[data-fk].on') || { dataset: { fk: 'all' } }).dataset.fk, cc = (root.querySelector('#fc [data-fc].on') || { dataset: { fc: 'all' } }).dataset.fc;
    root.querySelectorAll('#flist .fd').forEach((d) => { d.hidden = !((k === 'all' || d.dataset.kind === k) && (cc === 'all' || d.dataset.cat === cc)); });
  };
  root.addEventListener('click', (ev) => {
    const p = ev.target.closest('[data-play]'); if (p) { ev.preventDefault(); const [t0, t1] = p.dataset.play.split(',').map(Number); play(t0, t1, p.classList.contains('mom') ? p : null); return; }
    const w = ev.target.closest('#tx .w'); if (w) { play(+w.dataset.t, null); return; }
    const tb = ev.target.closest('[data-tab]'); if (tb) { tab(tb.dataset.tab); return; }
    const act = ev.target.closest('[data-act]');
    if (act && act.dataset.act === 'pp') { if (aud.paused) { stopAt = null; aud.play().catch(() => {}); } else aud.pause(); return; }
    if (act && act.dataset.act === 'ctxedit') { root.querySelector('#ctxp').classList.toggle('open'); return; }
    if (act && act.dataset.act === 'ctxapply') { const ty = root.querySelector('#rtype .on'), mo = root.querySelector('#rmode .on'); aud.pause(); onCtx({ type: ty ? ty.dataset.v : 'general', mode: mo ? mo.dataset.v : 'preparado', topic: root.querySelector('#rtopic').value.trim() }); return; }
    const v = ev.target.closest('#rtype [data-v], #rmode [data-v]'); if (v) { v.parentElement.querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('on', b === v)); return; }
    const lay = ev.target.closest('[data-lay]'); if (lay) { lay.classList.toggle('on'); root.querySelector('#tx').classList.toggle('show-' + lay.dataset.lay); return; }
    const hl = ev.target.closest('[data-hl]'); if (hl) { const f = hl.dataset.hl; words.forEach((x) => x.classList.toggle('hl', x.textContent.toLowerCase().replace(/[^\p{L}]/gu, '') === f && !x.classList.contains('hl'))); tab('oir'); const tx = root.querySelector('#tx'); if (tx) tx.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const fk = ev.target.closest('[data-fk]'), fc = ev.target.closest('[data-fc]'), rl = ev.target.closest('.rd-lab');
    if (fk) { root.querySelectorAll('[data-fk]').forEach((b) => b.classList.toggle('on', b === fk)); filter(); return; }
    if (fc || rl) {
      const val = fc ? fc.dataset.fc : rl.dataset.cat; const inBar = fc && fc.closest('#fc');
      root.querySelectorAll('#fc [data-fc]').forEach((b) => b.classList.toggle('on', b.dataset.fc === val)); if (!root.querySelector('#fc .on')) root.querySelector('#fc [data-fc="all"]').classList.add('on');
      filter(); if (!inBar) { tab('plan'); root.querySelector('#fc').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }
  });
  return { stop: () => { aud.pause(); aud.removeAttribute('src'); } };
}
