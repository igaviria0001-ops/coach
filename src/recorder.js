// Grabación con medidores en vivo: volumen, tono, ritmo y aviso opcional de "eh". Todo en el equipo.
import { PitchDetector } from 'pitchy';
import { makeMfcc, dist } from './mfcc.js';

const WORKLET = `class Tap extends AudioWorkletProcessor{constructor(){super();this.buf=new Float32Array(2048);this.bi=0}
process(i){const c=i[0]&&i[0][0];if(!c)return true;for(let k=0;k<c.length;k++){this.buf[this.bi++]=c[k];if(this.bi===this.buf.length){this.port.postMessage(this.buf,[this.buf.buffer]);this.buf=new Float32Array(2048);this.bi=0}}return true}}
registerProcessor('coach-tap',Tap);`;

// Remuestreo simple a 16 kHz (promedio por bloques: suficiente para voz).
function makeResampler(inRate) {
  // promedio por tramos (filtro antialias sencillo) llevando la posición fraccionaria entre bloques, sin perder muestras
  const step = inRate / 16000; let rest = new Float32Array(0), pos = 0;
  return (pcm) => {
    const buf = new Float32Array(rest.length + pcm.length); buf.set(rest); buf.set(pcm, rest.length);
    const out = [];
    while (pos + step <= buf.length) {
      const a = pos, b = pos + step, i0 = Math.floor(a), i1 = Math.ceil(b); let acc = 0, wsum = 0;
      for (let k = i0; k < i1; k++) { const w = Math.min(k + 1, b) - Math.max(k, a); if (w > 0) { acc += buf[k] * w; wsum += w; } }
      out.push(wsum ? acc / wsum : 0); pos = b;
    }
    const keep = Math.floor(pos); rest = buf.slice(keep); pos -= keep;
    return Float32Array.from(out);
  };
}

export class Recorder {
  constructor({ onLive, live = true, filler = 'off' } = {}) { this.onLive = onLive; this.live = live; this.filler = filler; this.chunks = []; this.len = 0; this.ehCount = 0; }
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    await this.ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
    this.src = this.ctx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(this.ctx, 'coach-tap', { numberOfInputs: 1, numberOfOutputs: 0 });
    this.src.connect(this.node);
    const rs = makeResampler(this.ctx.sampleRate);
    this.det = PitchDetector.forFloat32Array(1024); this.det.minVolumeDecibels = -50;
    this.mf = makeMfcc(16000); this.hist = []; this.env = []; this.peaks = []; this.lastSus = 0; this.susRun = 0; this.mfPrev = [];
    this.t0 = performance.now(); this.paused = false;
    this.node.port.onmessage = (e) => { if (this.paused) return; const x = rs(e.data); this.chunks.push(x); this.len += x.length; if (this.live) this.liveStep(); };
    if (this.ctx.state === 'suspended') await this.ctx.resume();
  }
  pcm() { const out = new Float32Array(this.len); let o = 0; for (const c of this.chunks) { out.set(c, o); o += c.length; } return out; }
  // muestras [a, b) sin copiar toda la grabación (para escuchar por partes mientras grabas)
  range(a, b) {
    b = Math.min(b, this.len); const out = new Float32Array(Math.max(0, b - a)); let pos = 0, o = 0;
    for (const c of this.chunks) { const e = pos + c.length; if (e > a && pos < b) { const s0 = Math.max(a, pos) - pos, s1 = Math.min(b, e) - pos; out.set(c.subarray(s0, s1), o); o += s1 - s0; } pos = e; if (pos >= b) break; }
    return out;
  }
  elapsed() { return this.len / 16000; }
  // cada ~64 ms: nivel, tono, ritmo (picos de energía de las sílabas en los últimos 6 s) y "eh" (timbre quieto)
  liveStep() {
    if (this.len < 1024) return;
    const last = this.chunks[this.chunks.length - 1]; const need = 1024; let tail;
    if (last.length >= need) tail = last.subarray(last.length - need); else { tail = new Float32Array(need); let o = need, k = this.chunks.length - 1; while (o > 0 && k >= 0) { const c = this.chunks[k--]; const take = Math.min(o, c.length); tail.set(c.subarray(c.length - take), o - take); o -= take; } }
    let e = 0; for (let i = 0; i < tail.length; i++) e += tail[i] * tail[i]; const db = 10 * Math.log10(e / tail.length + 1e-12);
    const [hz, cl] = this.det.findPitch(tail, 16000); const voiced = cl > 0.85 && hz > 65 && hz < 450;
    const t = this.elapsed();
    this.env.push({ t, db }); while (this.env.length && this.env[0].t < t - 6) this.env.shift();
    // pico de sílaba: máximo local con 3 dB de caída a los lados
    const n = this.env.length;
    if (n >= 3) { const a = this.env[n - 3].db, b = this.env[n - 2].db, c = this.env[n - 1].db; const floor = Math.min(...this.env.map((x) => x.db)); if (b > a && b >= c && b > floor + 12 && b - Math.min(a, c) > 1.5 && (!this.peaks.length || this.env[n - 2].t - this.peaks[this.peaks.length - 1] > 0.09)) this.peaks.push(this.env[n - 2].t); }
    while (this.peaks.length && this.peaks[0] < t - 6) this.peaks.shift();
    const speakingSpan = Math.min(6, t);
    const sps = speakingSpan > 2 ? this.peaks.length / speakingSpan : 0;
    // "eh" en vivo: el timbre casi no cambia durante 350 ms con voz
    let eh = false;
    if (this.filler !== 'off') {
      const m = voiced ? this.mf(tail, tail.length / 2) : null; this.mfPrev.push(m); if (this.mfPrev.length > 6) this.mfPrev.shift();
      const ok = m && this.mfPrev[0] && dist(this.mfPrev[0], m) < 24;
      this.susRun = ok ? this.susRun + 1 : 0;
      if (this.susRun === 6 && t - this.lastSus > 1) { eh = true; this.lastSus = t; this.ehCount++; this.alert(); }
    }
    this.onLive && this.onLive({ t, db, hz: voiced ? hz : 0, sps, eh, ehCount: this.ehCount });
  }
  alert() {
    if (this.filler === 'vibrate' && navigator.vibrate) navigator.vibrate(60);
    if (this.filler === 'sound') { try { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = 660; g.gain.value = 0.05; o.connect(g).connect(this.ctx.destination); o.start(); o.stop(this.ctx.currentTime + 0.08); } catch { /* nada */ } }
  }
  pause(on) { this.paused = on; }
  async stop() {
    try { this.node && (this.node.port.onmessage = null); this.src && this.src.disconnect(); this.node && this.node.disconnect(); } catch { /* nada */ }
    this.stream && this.stream.getTracks().forEach((t) => t.stop());
    try { await this.ctx.close(); } catch { /* nada */ }
    return this.pcm();
  }
}

// Abrir un audio o video del equipo y pasarlo a mono 16 kHz.
export async function decodeFile(file) {
  const buf = await file.arrayBuffer();
  const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 16000, 16000);
  const ab = await ctx.decodeAudioData(buf);
  const len = Math.floor(ab.duration * 16000);
  const off = new OfflineAudioContext(1, len, 16000); const s = off.createBufferSource(); s.buffer = ab; s.connect(off.destination); s.start();
  const r = await off.startRendering(); return r.getChannelData(0).slice();
}

// WAV de 16 bits para volver a escuchar la toma.
export function wavBlob(pcm, rate = 16000) {
  const b = new ArrayBuffer(44 + pcm.length * 2), v = new DataView(b);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
  return new Blob([b], { type: 'audio/wav' });
}
