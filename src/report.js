// El informe de una toma: resumen, radar de áreas, todos los hallazgos con sus momentos, transcripción por capas y gráficas.
// Todo se puede tocar: cada momento, palabra, barra o punto de la gráfica te lleva a escuchar ese instante.
import { CATS, DIMS, mmss, fullReport } from './insights.js';
import { TYPES, CONNECTORS } from './lexicon.js';
import { EXERCISES } from './exercises.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const catName = Object.fromEntries(CATS.map((c) => [c.id, c.name]));
const KIND = { mejorar: 'Para mejorar', idea: 'Para pensar', fuerte: 'Fortaleza' };

function ring(v, size = 128) {
  const r = size / 2 - 8, c = 2 * Math.PI * r, off = c * (1 - v / 100);
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Puntaje general ${v} de 100"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-bg"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 ${size / 2} ${size / 2})"/><text x="50%" y="52%" text-anchor="middle" dominant-baseline="middle" class="ring-num">${v}</text></svg>`;
}

// Radar de las áreas (SVG). Cada punta se puede tocar para filtrar los hallazgos de esa área.
function radar(D, base, hide = []) {
  const dims = DIMS.filter((d) => D[d.id] != null && !hide.includes(d.id)); const n = dims.length; if (n < 3) return '';
  const S = 300, cx = S / 2, cy = S / 2 + 4, R = 102;
  const pt = (k, v) => { const ang = -Math.PI / 2 + (k * 2 * Math.PI) / n; return [cx + Math.cos(ang) * R * v / 100, cy + Math.sin(ang) * R * v / 100]; };
  const poly = (vals) => vals.map((v, k) => pt(k, v).map((x) => x.toFixed(1)).join(',')).join(' ');
  const rings = [25, 50, 75, 100].map((r) => `<polygon class="rd-grid" points="${poly(dims.map(() => r))}"/>`).join('');
  const axes = dims.map((_, k) => { const [x, y] = pt(k, 100); return `<line class="rd-grid" x1="${cx}" y1="${cy}" x2="${x}" y2="${y}"/>`; }).join('');
  const labels = dims.map((d, k) => { const [x, y] = pt(k, 128); const v = D[d.id]; return `<g class="rd-lab" data-cat="${d.id === 'voz' ? 'voz' : d.id}"><text x="${x}" y="${y - 6}" text-anchor="middle">${esc(d.name)}</text><text x="${x}" y="${y + 9}" text-anchor="middle" class="rd-v ${v < 60 ? 'low' : v >= 85 ? 'hi' : ''}">${v}</text></g>`; }).join('');
  const prev = base ? `<polygon class="rd-base" points="${poly(dims.map((d) => base[d.id] ?? 0))}"/>` : '';
  return `<svg class="radar" viewBox="0 0 ${S} ${S + 8}" role="img" aria-label="Puntaje por área">${rings}${axes}${prev}<polygon class="rd-area" points="${poly(dims.map((d) => D[d.id]))}"/>${labels}</svg>`;
}

function momentBtns(f) {
  if (!f.moments.length) return '';
  return `<div class="moms">${f.moments.map((m) => `<button class="mom" data-play="${m.t0.toFixed(2)},${m.t1.toFixed(2)}" title="${esc(m.label)}">▶ ${mmss(m.t0)}<small>${esc(String(m.label).replace(/[.,;:]+$/, '').slice(0, 28))}</small></button>`).join('')}</div>`;
}
function findingCard(f, open = false) {
  const ex = f.ex && EXERCISES[f.ex] ? `<button class="btn small" data-go="ex:${f.ex}">Practicar: ${esc(EXERCISES[f.ex].name)}</button>` : '';
  return `<details class="fd ${f.kind}" data-cat="${f.cat}" data-kind="${f.kind}" ${open ? 'open' : ''}><summary><span class="fd-k">${KIND[f.kind]} · ${esc(catName[f.cat])}</span><b>${esc(f.title)}</b>${f.moments.length ? `<span class="fd-n">▶ ${f.moments.length}</span>` : ''}</summary><p>${esc(f.text)}</p>${momentBtns(f)}${ex}</details>`;
}

// Transcripción con capas: cada palabra lleva sus marcas y se elige qué capas ver.
const LAYERS = [
  { id: 'fill', name: 'Muletillas', on: true }, { id: 'pz', name: 'Pausas', on: true }, { id: 'rep', name: 'Repeticiones', on: true },
  { id: 'vag', name: 'Palabras vagas', on: false }, { id: 'con', name: 'Conectores', on: false }, { id: 'rich', name: 'Palabras precisas', on: false },
  { id: 'inf', name: 'Informal', on: false }, { id: 'hed', name: 'Restan seguridad', on: false }, { id: 'key', name: 'Palabras clave', on: false },
];
function transcript(a, L) {
  const W = a.words; const cls = W.map(() => new Set());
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
  }
  const pauseAfter = new Map(); for (const p of a.pauses) { let j = -1; for (let k = 0; k < W.length; k++) { if (W[k].s < p.at - 0.05) j = k; else break; } if (j >= 0) pauseAfter.set(j, p); }
  const ehAt = a.fillers.filter((f) => f.byEar && f.i < 0);
  return W.map((w, k) => {
    const ehs = ehAt.filter((f) => f.t >= (W[k - 1] ? W[k - 1].e - 0.05 : -1) && f.t < w.s + 0.05).map(() => '<span class="tag fill">eh</span>').join('');
    const p = pauseAfter.get(k);
    return `${ehs}<span class="w ${[...cls[k]].join(' ')}" data-i="${k}" data-t="${w.s}" data-e="${w.e}">${esc(w.w)}</span>${p ? `<span class="pz ${p.kind === 'entre ideas' ? 'ok' : 'bad'}" title="pausa de ${p.len.toFixed(1)} s, ${p.kind}">${p.len >= 1 ? '‖' : '|'}</span>` : ''}`;
  }).join(' ');
}

export function reportHTML(s, { hasAudio, base, prompt, extra = '' }) {
  const a = s.analysis; const ctx = s.ctx || { type: 'general', topic: s.topic || '' };
  const R = fullReport(a, ctx); const { L, F, D, S } = R;
  const T = TYPES[ctx.type] || TYPES.general;
  const nBy = (k) => F.filter((f) => f.kind === k).length;
  const catsWith = CATS.filter((c) => F.some((f) => f.cat === c.id));
  const types = Object.entries(TYPES).map(([k, t]) => `<option value="${k}" ${k === ctx.type ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
  const html = `
  <section class="card ctx"><div class="ctx-row"><label class="lbl" for="rtype">Tipo de discurso</label><select id="rtype" class="inp">${types}</select></div>
    <div class="ctx-row"><label class="lbl" for="rtopic">Tema</label><input id="rtopic" class="inp" value="${esc(ctx.topic || '')}" placeholder="Escríbelo para medir si te mantuviste en él" maxlength="140"></div>
    <p class="hint">Cambiarlos recalcula el informe al instante: lo que se espera de ${esc(T.as)} no es lo mismo que de otro discurso.</p></section>
  <section class="report-top">${ring(D.general)}<div class="radar-wrap">${radar(D, base, T.wantsAudience ? [] : ['publico'])}</div></section>
  ${base ? '<p class="hint center">La línea punteada es tu punto de partida (tus primeras tomas).</p>' : ''}
  <section class="card sum">
    <h3>Lo que más te conviene trabajar</h3>
    ${S.fixes.length ? S.fixes.map((f) => findingCard(f, true)).join('') : '<p>No encontré nada importante que corregir en esta toma.</p>'}
    ${S.goods.length ? `<h3 class="mt">Lo que ya haces bien</h3><ul class="goods">${S.goods.map((f) => `<li><b>${esc(f.title)}.</b> ${esc(f.text)}</li>`).join('')}</ul>` : ''}
  </section>
  ${extra}
  <section class="card" id="allf"><h3>Todo lo que encontré <small>(${F.length})</small></h3>
    <div class="chips filt" id="fk"><button class="chip on" data-fk="all">Todo</button><button class="chip" data-fk="mejorar">Para mejorar ${nBy('mejorar')}</button><button class="chip" data-fk="idea">Para pensar ${nBy('idea')}</button><button class="chip" data-fk="fuerte">Fortalezas ${nBy('fuerte')}</button></div>
    <div class="chips filt" id="fc"><button class="chip on" data-fc="all">Todas las áreas</button>${catsWith.map((c) => `<button class="chip" data-fc="${c.id}">${esc(c.name)}</button>`).join('')}</div>
    <div id="flist">${F.map((f) => findingCard(f)).join('')}</div></section>
  ${hasAudio ? '<section class="card player" id="player"><audio id="aud" preload="metadata" controls></audio><p class="hint" id="nowp">Toca cualquier ▶, palabra, barra o punto de las gráficas para escuchar ese momento.</p></section>' : ''}
  ${a.hasWords ? `<section class="card"><h3>Tu transcripción</h3><div class="chips layers" id="lay">${LAYERS.map((l) => `<button class="chip lay-${l.id} ${l.on ? 'on' : ''}" data-lay="${l.id}">${esc(l.name)}</button>`).join('')}</div>
    <div class="tx ${LAYERS.filter((l) => l.on).map((l) => 'show-' + l.id).join(' ')}" id="tx">${transcript(a, L)}</div></section>` : '<section class="card"><p>Esta toma no tiene transcripción, así que el informe muestra solo lo que se mide por el sonido.</p></section>'}
  <section class="card"><h3>Tu voz en el tiempo</h3><canvas id="tl" height="190"></canvas>
    <div class="legend"><span class="lg-pitch">Tono</span><span class="lg-vol">Volumen</span><span class="lg-pace">Velocidad</span><span class="lg-bad">Pausa de duda</span><span class="lg-mark">Momento a mejorar</span></div>
    ${L && L.ok && L.coherence.segs.length > 1 ? `<div class="coh" id="coh">${L.coherence.segs.map((g) => `<button class="seg ${g.hitKey || g.hitTopic ? 'in' : g.nContent >= 6 ? 'out' : 'mid'}" style="flex:${Math.max(1, g.t1 - g.t0).toFixed(1)}" data-play="${g.t0.toFixed(2)},${g.t1.toFixed(2)}" title="${g.hitKey + g.hitTopic} palabras clave"></button>`).join('')}</div><p class="hint">Franja de coherencia: verde donde aparecen tus palabras clave o tu tema; gris donde no.</p>` : ''}</section>
  ${L && L.ok ? vocabHTML(L) + connHTML(L) + sentHTML(L) : ''}
  <section class="nums">
    <div><b>${a.rate.wpm || '–'}</b><span>palabras por minuto</span></div>
    <div><b>${a.rate.sps}</b><span>sílabas por segundo</span></div>
    <div><b>${a.counts.muletillas + a.counts.rellenos}</b><span>muletillas y "eh"</span></div>
    <div><b>${a.pauses.filter((p) => p.kind !== 'entre ideas').length}</b><span>pausas de duda</span></div>
    <div><b>${a.pitch.sdSt}</b><span>variedad de tono (semitonos)</span></div>
    <div><b>${a.finals.statements ? `${a.finals.rising}/${a.finals.statements}` : '–'}</b><span>afirmaciones que suben al final</span></div>
    ${L && L.ok ? `<div><b>${L.nWords}</b><span>palabras</span></div><div><b>${L.nUnique}</b><span>palabras distintas con significado</span></div>
    <div><b>${Math.round(L.vocab.mattr * 100)} %</b><span>variedad de vocabulario</span></div><div><b>${L.sentences.avg}</b><span>palabras por frase</span></div>
    <div><b>${L.nConnTypes}/8</b><span>tipos de conectores</span></div><div><b>${L.register.score}</b><span>formalidad (0 a 100): ${esc(L.register.label)}</span></div>` : ''}
  </section>
  ${a.clean ? `<section class="card"><h3>Tu texto sin muletillas</h3><p class="clean">${esc(a.clean)}</p><div class="row2"><button class="btn" data-act="say">Escucharlo</button><button class="btn" data-act="copyclean">Copiar</button></div></section>` : ''}
  ${a.hasWords && prompt ? `<section class="card claude"><h3>Corrección a fondo con Claude</h3><p>Para que reescriba tu texto con tus ideas y te dé consejos con tus propias palabras. Usa <b>un solo mensaje</b> de tu Claude (unas ${prompt.split(/\s+/).length} palabras), y la respuesta viene corta. Todo lo demás de este informe lo hizo la app sola.</p><details><summary>Ver lo que se envía</summary><pre class="prompt">${esc(prompt)}</pre></details><button class="btn primary" data-act="claude">Copiar y abrir Claude</button><p class="hint">Si el mensaje no aparece escrito en Claude, pégalo (mantén presionado y elige Pegar).</p></section>` : ''}`;
  return { html, R };
}

function vocabHTML(L) {
  const reps = L.repeated.slice(0, 6);
  return `<section class="card"><h3>Tu vocabulario</h3>
    <div class="meter"><span>Variedad</span><div class="bar-s"><i style="width:${Math.round(L.vocab.mattr * 100)}%"></i></div><b>${Math.round(L.vocab.mattr * 100)} %</b></div>
    ${L.vocab.freq ? `<div class="meter"><span>Palabras poco comunes</span><div class="bar-s"><i style="width:${Math.min(100, Math.round(L.vocab.richShare * 400))}%"></i></div><b>${Math.round(L.vocab.richShare * 100)} %</b></div>` : ''}
    ${L.keywords.length ? `<p class="lbl">Tus palabras clave</p><div class="chips">${L.keywords.map((k) => `<button class="chip" data-hl="${esc(k.form)}">${esc(k.form)} <b>${k.n}</b></button>`).join('')}</div>` : ''}
    ${reps.length ? `<p class="lbl">Las que más repetiste</p><ul class="reps">${reps.map((r) => `<li><button class="chip ${r.isKey ? '' : 'warn'}" data-hl="${esc(r.form)}">${esc(r.form)} <b>${r.count}</b></button>${r.syn ? ` <span class="hint">prueba: ${esc(r.syn.slice(0, 4).join(', '))}</span>` : ''}</li>`).join('')}</ul>` : ''}
    ${L.vocab.rich.length ? `<p class="lbl">Palabras precisas que usaste</p><div class="chips">${L.vocab.rich.slice(0, 12).map((r) => `<button class="chip good" data-play="${r.t0},${r.t1}">${esc(r.w.toLowerCase())}</button>`).join('')}</div>` : ''}
  </section>`;
}
function connHTML(L) {
  const max = Math.max(1, ...Object.values(L.connTypes));
  return `<section class="card"><h3>Cómo unes las ideas</h3><div class="hbars">${Object.entries(CONNECTORS).map(([k, c]) => { const n = L.connTypes[k] || 0; const ex = L.connectors.filter((x) => x.type === k); return `<button class="hb ${n ? '' : 'zero'}" ${ex[0] ? `data-play="${ex[0].t0},${ex[0].t1}"` : ''}><span>${esc(c.name)}</span><i style="width:${(n / max) * 100}%"></i><b>${n}</b></button>`; }).join('')}</div>
    <p class="hint">${L.connectors.length ? `Usaste: ${esc([...new Set(L.connectors.map((c) => c.label.toLowerCase().replace(/[.,;:]/g, '')))].slice(0, 10).join(', '))}.` : 'No usaste conectores.'} Los tipos en gris son los que te faltaron.</p></section>`;
}
function sentHTML(L) {
  const ls = L.sentences.lens; if (ls.length < 2) return '';
  const max = Math.max(...ls.map((x) => x.len), 12);
  return `<section class="card"><h3>Tus frases</h3><div class="vbars">${ls.map((x) => `<button class="vb ${x.len > 32 ? 'long' : x.len < 4 ? 'short' : ''}" style="height:${Math.max(6, (x.len / max) * 100)}%" data-play="${x.t0},${x.t1}" title="${x.len} ${x.len === 1 ? 'palabra' : 'palabras'}"></button>`).join('')}</div>
    <p class="hint">Cada barra es una frase (cortada en el punto o en una pausa larga): ${ls.length} frases, ${L.sentences.avg} palabras en promedio. En rojo, las de más de 32 palabras. Toca una para escucharla.</p></section>`;
}

// Gráfica de la línea de tiempo: tono, volumen, velocidad, pausas y momentos a mejorar. Tocarla reproduce ese instante.
export function drawTimeline(a, F) {
  const c = document.getElementById('tl'); if (!c) return;
  const W = c.clientWidth || 320, H = 190; c.width = W * devicePixelRatio; c.height = H * devicePixelRatio; const g = c.getContext('2d'); g.scale(devicePixelRatio, devicePixelRatio);
  const css = getComputedStyle(document.body); const col = (v) => css.getPropertyValue(v).trim();
  const T = a.dur || 1; const X = (t) => (t / T) * W;
  // volumen
  g.fillStyle = col('--line'); for (const p of a.contour) { const h = Math.max(0, (p[2] + 60) * 1.1); g.fillRect(X(p[0]), H - 20 - h * 0.55, 2, h * 0.55); }
  // pausas
  g.globalAlpha = 0.3; g.fillStyle = col('--bad'); for (const p of a.pauses) if (p.kind !== 'entre ideas') g.fillRect(X(p.at), 0, Math.max(2, X(p.len)), H - 20); g.globalAlpha = 1;
  // tono
  const vs = a.contour.filter((p) => p[1] != null).map((p) => p[1]);
  if (vs.length) { const lo = Math.min(...vs) - 1, hi = Math.max(...vs) + 1; g.strokeStyle = col('--accent'); g.lineWidth = 2; g.beginPath(); let on = false, lt = -9;
    for (const p of a.contour) { if (p[1] == null || p[0] - lt > 0.3) on = false; if (p[1] == null) continue; const x = X(p[0]), y = 12 + (1 - (p[1] - lo) / (hi - lo || 1)) * 110; if (!on) { g.moveTo(x, y); on = true; } else g.lineTo(x, y); lt = p[0]; } g.stroke(); }
  // velocidad
  if (a.paceLine && a.paceLine.length > 1) { g.strokeStyle = col('--good'); g.lineWidth = 1.5; g.setLineDash([4, 3]); g.beginPath(); a.paceLine.forEach((p, k) => { const y = 12 + (1 - Math.min(7, p[2]) / 7) * 110; if (!k) g.moveTo(X(p[0]), y); else g.lineTo(X(p[0]), y); }); g.stroke(); g.setLineDash([]); }
  // momentos a mejorar
  g.fillStyle = col('--bad'); for (const f of F.filter((x) => x.kind === 'mejorar')) for (const m of f.moments) { g.beginPath(); g.arc(X(m.t0), H - 10, 3.5, 0, 7); g.fill(); }
  // eje de tiempo
  g.fillStyle = col('--mute'); g.font = '10px Manrope, sans-serif'; const step = T > 120 ? 30 : T > 40 ? 10 : 5; for (let t = 0; t < T; t += step) g.fillText(mmss(t), X(t) + 2, H - 22);
  c.onclick = (ev) => { const r = c.getBoundingClientRect(); const t = ((ev.clientX - r.left) / r.width) * T; c.dispatchEvent(new CustomEvent('seek', { bubbles: true, detail: t })); };
}

// Interacción: reproducir momentos, resaltar palabras mientras suena, filtros y capas.
export function bindReport(root, { audioUrl, a, F, onCtx }) {
  const aud = root.querySelector('#aud'); let stopAt = null;
  if (aud && audioUrl) aud.src = audioUrl;
  const words = [...root.querySelectorAll('#tx .w')];
  const nowp = root.querySelector('#nowp');
  const play = (t0, t1) => { if (!aud) return; aud.currentTime = Math.max(0, t0 - 0.4); stopAt = t1 != null ? t1 + 0.5 : null; aud.play().catch(() => {}); if (nowp) nowp.textContent = `Escuchando ${mmss(t0)}${t1 != null ? ` a ${mmss(t1)}` : ''}`; const p = root.querySelector('#player'); if (p && p.getBoundingClientRect().top > innerHeight) p.scrollIntoView({ block: 'nearest' }); };
  if (aud) aud.addEventListener('timeupdate', () => {
    const t = aud.currentTime; if (stopAt != null && t >= stopAt) { aud.pause(); stopAt = null; }
    for (const w of words) { const on = t >= +w.dataset.t - 0.02 && t < +w.dataset.e + 0.05 && !aud.paused; w.classList.toggle('now', on); }
  });
  root.addEventListener('seek', (ev) => play(ev.detail, null));
  root.addEventListener('click', (ev) => {
    const p = ev.target.closest('[data-play]'); if (p) { ev.preventDefault(); const [t0, t1] = p.dataset.play.split(',').map(Number); play(t0, t1); return; }
    const w = ev.target.closest('#tx .w'); if (w) { play(+w.dataset.t, null); return; }
    const lay = ev.target.closest('[data-lay]'); if (lay) { lay.classList.toggle('on'); root.querySelector('#tx').classList.toggle('show-' + lay.dataset.lay); return; }
    const hl = ev.target.closest('[data-hl]'); if (hl) { const f = hl.dataset.hl; const tx = root.querySelector('#tx'); words.forEach((x) => x.classList.toggle('hl', x.textContent.toLowerCase().replace(/[^\p{L}]/gu, '') === f && !x.classList.contains('hl'))); if (tx) tx.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const fk = ev.target.closest('[data-fk]'), fc = ev.target.closest('[data-fc]'), rl = ev.target.closest('.rd-lab');
    if (fk || fc || rl) {
      if (fk) { root.querySelectorAll('[data-fk]').forEach((b) => b.classList.toggle('on', b === fk)); }
      if (fc || rl) { const v = fc ? fc.dataset.fc : rl.dataset.cat; root.querySelectorAll('[data-fc]').forEach((b) => b.classList.toggle('on', b.dataset.fc === v)); if (rl) root.querySelector('#allf').scrollIntoView({ behavior: 'smooth' }); }
      const k = root.querySelector('[data-fk].on').dataset.fk, cc = (root.querySelector('[data-fc].on') || { dataset: { fc: 'all' } }).dataset.fc;
      root.querySelectorAll('#flist .fd').forEach((d) => { d.hidden = !((k === 'all' || d.dataset.kind === k) && (cc === 'all' || d.dataset.cat === cc)); });
    }
  });
  const ty = root.querySelector('#rtype'), tp = root.querySelector('#rtopic');
  if (ty) ty.addEventListener('change', () => onCtx({ type: ty.value, topic: tp ? tp.value.trim() : '' }));
  if (tp) tp.addEventListener('change', () => onCtx({ type: ty ? ty.value : 'general', topic: tp.value.trim() }));
  drawTimeline(a, F);
}
