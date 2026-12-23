// Prueba el análisis con audios y palabras de Parakeet (salida de sherpa) desde la línea de comandos.
import fs from 'fs'; import wf from 'wavefile'; import { analyze } from '../src/analysis.js';
const [wav, wordsFile, mode] = process.argv.slice(2);
const w = new wf.WaveFile(fs.readFileSync(wav)); w.toBitDepth('32f'); w.toSampleRate(16000);
let s = w.getSamples(); if (Array.isArray(s)) s = s[0];
let words = wordsFile ? JSON.parse(fs.readFileSync(wordsFile, 'utf8')).words : [];
let punct = true;
if (mode === 'vosk') { punct = false; words = words.map((x) => ({ ...x, w: x.w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') })).filter((x) => x.w); }
const t0 = Date.now(); const r = analyze(Float32Array.from(s), words, { punct });
const { contour, words: _w, sentences, ...rest } = r;
console.log(JSON.stringify(rest, null, 1)); console.log('frases:', sentences.map((x) => `[${x.fillers}m ${x.hesit}p fin ${x.fin} drop ${x.drop}] ${x.text}`).join('\n')); console.log('ms', Date.now() - t0);
import { scores, feedback } from '../src/score.js';
const sc = scores(r); console.log('PUNTAJES', JSON.stringify(sc)); const fb = feedback(r, sc); console.log('LO MEJOR:', fb.best.text); console.log('LO QUE FRENA:', fb.worst && fb.worst.text); fb.others.forEach((o) => console.log('  otro:', o.text)); console.log('EJERCICIO:', fb.exercise); console.log('LIMPIO:', r.clean);
