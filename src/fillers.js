// Muletillas en español: reglas de contexto sobre las palabras reconocidas (con o sin puntuación).
// Cada palabra llega como {w, start, end}. Todo es configurable: el usuario decide qué cuenta.

export const norm = (x) => (x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zñ0-9]/g, '');

// Palabras de función: una pausa justo después de ellas cae a mitad de frase.
export const FUNCTION_WORDS = new Set(('el la los las un una unos unas lo al del de a en con por para sin sobre entre hasta desde hacia ' +
  'que y e o u ni pero sino mas como cuando donde si porque pues aunque mientras mi mis tu tus su sus nuestro nuestra nuestros nuestras ' +
  'se me te nos le les muy mas menos tan este esta estos estas ese esa esos esas aquel aquella cada otro otra ' +
  'es son era fue ser estar esta estan voy vas va vamos van hay ha he han había tengo tiene tienen puedo puede quiero quiere hacer').split(/\s+/));

const FP = new Set(['eh', 'ehh', 'ehhh', 'em', 'emm', 'ehm', 'mm', 'mmm', 'mmmm', 'hm', 'hmm', 'ah', 'aa', 'aah', 'eeh', 'eee', 'mhm']);

// Catálogo. kind: 'relleno' (eh/mmm), 'muletilla' (palabra), 'cierre' (¿no? al final), 'conector' (cuenta solo si se abusa).
export const CATALOG = [
  { id: 'eh', short: 'eh/mmm', label: '"eh" / "mmm"', kind: 'relleno', on: true },
  { id: 'osea', short: 'o sea', label: 'o sea', kind: 'muletilla', on: true },
  { id: 'este', short: 'este', label: 'este (de relleno)', kind: 'muletilla', on: true },
  { id: 'comoque', short: 'como que', label: 'como que', kind: 'muletilla', on: true },
  { id: 'pues', short: 'pues', label: 'pues (de relleno)', kind: 'muletilla', on: true },
  { id: 'bueno', short: 'bueno', label: 'bueno (al empezar)', kind: 'muletilla', on: true },
  { id: 'digamos', short: 'digamos', label: 'digamos', kind: 'muletilla', on: true },
  { id: 'tipo', short: 'tipo', label: 'tipo (de relleno)', kind: 'muletilla', on: true },
  { id: 'osealike', short: 'en plan', label: 'en plan', kind: 'muletilla', on: true },
  { id: 'basicamente', short: 'básicamente', label: 'básicamente', kind: 'muletilla', on: true },
  { id: 'literal', short: 'literal', label: 'literal / literalmente', kind: 'muletilla', on: true },
  { id: 'laverdad', short: 'la verdad', label: 'la verdad', kind: 'muletilla', on: true },
  { id: 'ynada', short: 'y nada', label: 'y nada / pues nada', kind: 'muletilla', on: true },
  { id: 'yeso', short: 'y eso', label: 'y eso / o algo así', kind: 'muletilla', on: true },
  { id: 'aver', short: 'a ver', label: 'a ver', kind: 'muletilla', on: false },
  { id: 'no', short: '¿no?', label: '¿no? / ¿sí? / ¿cierto? / ¿vale? al final', kind: 'cierre', on: true },
  { id: 'entiendes', short: '¿me entiendes?', label: '¿me entiendes? / ¿sí me entiendes?', kind: 'cierre', on: true },
  { id: 'entonces', short: 'entonces', label: 'entonces (si lo repites mucho)', kind: 'conector', on: true },
  { id: 'rep', short: 'repetición', label: 'palabras repetidas ("que, que")', kind: 'repeticion', on: true },
];

function ctx(words, i, punct) {
  const w = words[i], prev = words[i - 1], next = words[i + 1];
  const gapBefore = prev ? w.start - prev.end : 9;
  const gapAfter = next ? next.start - w.end : 9;
  const prevPunct = prev ? /[.,;:?!¿¡…]$/.test(prev.w) : true;
  const start = !prev || gapBefore >= 0.25 || (punct && prevPunct);
  const commaAfter = /[,;:.…]$/.test(w.w);
  const end = !next || gapAfter >= 0.3 || (punct && /[.?!…]$/.test(w.w));
  return { gapBefore, gapAfter, start, end, commaAfter };
}

// Devuelve [{i, n, id, label, kind, t, end}] (n = cuántas palabras abarca).
export function findFillers(words, { enabled = null, custom = [], punct = false } = {}) {
  const on = (id) => (enabled ? enabled[id] !== false : (CATALOG.find((c) => c.id === id) || {}).on !== false);
  const N = words.map((x) => norm(x.w));
  const out = []; const used = new Set();
  const add = (i, n, id) => { for (let k = 0; k < n; k++) used.add(i + k); const c = CATALOG.find((x) => x.id === id) || { label: id, short: id, kind: 'muletilla' }; out.push({ i, n, id, label: c.short || c.label, kind: c.kind, t: words[i].start, end: words[i + n - 1].end }); };
  const customN = custom.map((c) => c.split(/\s+/).map(norm).filter(Boolean)).filter((c) => c.length);
  for (let i = 0; i < N.length; i++) {
    if (used.has(i)) continue;
    const a = N[i], b = N[i + 1] || '', c3 = N[i + 2] || '', C = ctx(words, i, punct);
    // "e" sola es conjunción delante de i-/hi- ("padres e hijos"); si no, es un "eh"
    const conjE = a === 'e' && /^h?i/.test(b) && !/^hie/.test(b) && !/[,.;:?!…]$/.test(words[i].w);
    if (!conjE && (FP.has(a) || /^e+h*$|^m+$|^e+m+$/.test(a))) { if (on('eh')) add(i, 1, 'eh'); continue; }
    if (a === 'osea' && on('osea')) { add(i, 1, 'osea'); continue; }
    if (a === 'o' && b === 'sea' && on('osea')) { add(i, 2, 'osea'); continue; }
    if (a === 'como' && b === 'que' && on('comoque')) {
      // "como que" de relleno: no cuando es "así como que" o "tal como que"
      if (!['asi', 'tal', 'tan'].includes(N[i - 1] || '')) { add(i, 2, 'comoque'); continue; }
    }
    if (a === 'este' && on('este')) {
      const nx = ctx(words, i, punct);
      if (nx.commaAfter || nx.gapAfter >= 0.2 || FUNCTION_WORDS.has(b) || FP.has(b) || !b) { add(i, 1, 'este'); continue; }
    }
    if (a === 'pues' && on('pues') && (C.start || C.commaAfter || C.end || FP.has(b))) { add(i, 1, 'pues'); continue; }
    if (a === 'bueno' && on('bueno') && C.start && (C.commaAfter || C.gapAfter >= 0.15 || FUNCTION_WORDS.has(b) || FP.has(b))) { add(i, 1, 'bueno'); continue; }
    if (a === 'digamos' && on('digamos') && b !== 'que') { add(i, 1, 'digamos'); continue; }
    if (a === 'tipo' && on('tipo') && !['el', 'un', 'ese', 'este', 'que', 'mi', 'tu', 'su', 'otro', 'mismo', 'cada', 'algun', 'ningun', 'cualquier'].includes(N[i - 1] || '') && b !== 'de') { add(i, 1, 'tipo'); continue; }
    if (a === 'en' && b === 'plan' && on('osealike') && !['de', 'el'].includes(c3)) { add(i, 2, 'osealike'); continue; }
    if (a === 'basicamente' && on('basicamente')) { add(i, 1, 'basicamente'); continue; }
    if ((a === 'literal' || a === 'literalmente') && on('literal')) { add(i, 1, 'literal'); continue; }
    if (a === 'la' && b === 'verdad' && on('laverdad') && (C.start || ctx(words, i + 1, punct).commaAfter || ctx(words, i + 1, punct).gapAfter >= 0.2)) { add(i, 2, 'laverdad'); continue; }
    if ((a === 'y' || a === 'pues') && b === 'nada' && on('ynada') && ctx(words, i + 1, punct).end !== false) { add(i, 2, 'ynada'); continue; }
    if (a === 'y' && b === 'eso' && on('yeso') && ctx(words, i + 1, punct).end) { add(i, 2, 'yeso'); continue; }
    if (a === 'o' && b === 'algo' && c3 === 'asi' && on('yeso')) { add(i, 3, 'yeso'); continue; }
    if (a === 'a' && b === 'ver' && on('aver') && C.start) { add(i, 2, 'aver'); continue; }
    if (['no', 'si', 'cierto', 'vale', 'verdad'].includes(a) && on('no')) {
      const q = /\?$/.test(words[i].w) || /^¿/.test(words[i].w);
      if ((punct && q && i > 0) || (!punct && a !== 'si' && C.end && i > 0 && !C.start && ['no', 'cierto', 'vale'].includes(a))) { add(i, 1, 'no'); continue; }
    }
    if (a === 'me' && b === 'entiendes' && on('entiendes')) { const s = N[i - 1] === 'si' ? i - 1 : i; if (s < i) used.delete(s); add(s, i - s + 2, 'entiendes'); continue; }
    if (a === 'entiendes' && on('entiendes') && /\?$/.test(words[i].w)) { add(i, 1, 'entiendes'); continue; }
    if (a === 'entonces' && on('entonces') && (C.start || C.commaAfter)) { add(i, 1, 'entonces'); continue; }
    // propias del usuario
    let hit = false;
    for (const cw of customN) { if (cw.every((x, k) => N[i + k] === x)) { add(i, cw.length, 'custom:' + cw.join(' ')); out[out.length - 1].label = cw.join(' '); out[out.length - 1].kind = 'muletilla'; hit = true; break; } }
    if (hit) continue;
    // repeticiones: "que que", "de la de la"
    if (on('rep') && a.length > 0 && i > 0 && !used.has(i - 1) && a === N[i - 1] && !['no', 'si', 'muy', 'mas', 'ja', 'ya'].includes(a)) { add(i, 1, 'rep'); continue; }
    if (on('rep') && i > 2 && a === N[i - 2] && N[i - 1] === b && b && !used.has(i - 1) && words[i].start - words[i - 1].end < 0.6) { add(i, 2, 'rep'); i++; continue; }
  }
  // "entonces" solo cuenta si aparece mucho (más de 1 cada 30 s en una charla corta)
  const ent = out.filter((x) => x.id === 'entonces');
  const span = words.length ? words[words.length - 1].end - words[0].start : 1;
  if (ent.length < Math.max(3, span / 30)) for (const e of ent) out.splice(out.indexOf(e), 1);
  return out.sort((x, y) => x.t - y.t);
}

// Tu mismo texto sin muletillas, repeticiones ni "eh". No inventa nada: solo quita y arregla mayúsculas.
export function cleanText(words, fillers, punct = true) {
  if (!punct) words = words.map((x, i) => { const nx = words[i + 1]; const g = nx ? Math.max(nx.start - x.end, x.gap || 0) : 9; return { ...x, w: x.w + (FUNCTION_WORDS.has(norm(x.w)) && g < 1 ? '' : g >= 0.6 ? '.' : g >= 0.3 ? ',' : '') }; });
  const drop = new Set(); for (const f of fillers) for (let k = 0; k < f.n; k++) drop.add(f.i + k);
  const kept = []; let capNext = true;
  for (let i = 0; i < words.length; i++) {
    let w = words[i].w;
    if (drop.has(i)) {
      if (/[.?!]$/.test(w)) { capNext = true; if (kept.length && !/[.?!…]$/.test(kept[kept.length - 1])) kept[kept.length - 1] = kept[kept.length - 1].replace(/[,;:]?$/, '.'); }
      else if (/,$/.test(w) && kept.length && /,$/.test(kept[kept.length - 1])) kept[kept.length - 1] = kept[kept.length - 1].slice(0, -1);
      continue;
    }
    w = w.replace(/^[,;:]+/, '');
    if (capNext) w = w.charAt(0).toUpperCase() + w.slice(1);
    capNext = /[.?!]$/.test(w);
    kept.push(w);
  }
  let t = kept.join(' ').replace(/\s+([,.;:?!])/g, '$1').replace(/,\s*,/g, ',').replace(/([.?!]),/g, '$1').replace(/^[,\s]+/, '').replace(/¿\s*\?/g, '').replace(/\s{2,}/g, ' ').trim();
  if (t && !/[.?!…]$/.test(t)) t += '.';
  return t;
}
