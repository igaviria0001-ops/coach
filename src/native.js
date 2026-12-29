// Cuando la app corre como app de Android, Whisper corre dentro del teléfono (whisper.cpp), sin los límites de memoria del navegador.
import { Capacitor, registerPlugin } from '@capacitor/core';
export const NATIVE = (() => { try { return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Whisper'); } catch (e) { return false; } })();
const W = NATIVE ? registerPlugin('Whisper') : null;
let ready = null;
export async function nativeStatus() { if (!W) return { modelReady: false }; const r = await W.status(); ready = !!r.modelReady; try { if (r.cpu) localStorage.setItem('nwh-cpu', `${r.fast ? 'versión rápida (i8mm)' : 'versión general'} · ${r.cores} núcleos · ${r.cpu}`); } catch (e) { void e; } return r; }
// Carga el modelo en segundo plano para que el primer análisis empiece de una
export function nativeWarm() { if (!W) return; nativeStatus().catch(() => {}); if (nativeReadyCached()) W.warm().catch(() => {}); }
export const nativeReadyCached = () => ready === true || localStorage.getItem('nwh-ok') === '1';
export async function nativeDownload(onPct) {
  if (!W) throw new Error('sin motor nativo');
  const h = await W.addListener('progress', (e) => { if (e.kind === 'download' && e.total) onPct && onPct(Math.round((e.loaded / e.total) * 100)); });
  try { await W.download(); ready = true; localStorage.setItem('nwh-ok', '1'); } finally { h.remove(); }
}
// pcm: Float32Array a 16 kHz → palabras { w, start, end }
export async function nativeTranscribe(pcm, onPct, threads = 0) {
  if (!nativeReadyCached()) { const s = await nativeStatus(); if (!s.modelReady) throw new Error('falta el modelo'); }
  const i16 = new Int16Array(pcm.length); for (let i = 0; i < pcm.length; i++) { const v = Math.max(-1, Math.min(1, pcm[i])); i16[i] = v < 0 ? v * 32768 : v * 32767; }
  const u8 = new Uint8Array(i16.buffer); let bin = ''; for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  const h = await W.addListener('progress', (e) => { if (e.kind === 'asr') onPct && onPct(Math.max(0, Math.min(100, e.pct)) / 100); });
  try {
    const r = await W.transcribe({ pcm: btoa(bin), lang: 'es', threads });
    const j = JSON.parse(r.json);
    return (j.words || []).map((x) => ({ w: x.w, start: x.s, end: Math.max(x.e, x.s + 0.05) }));
  } finally { h.remove(); }
}
export async function nativeRelease() { if (W) try { await W.release(); } catch (e) { void e; } }
