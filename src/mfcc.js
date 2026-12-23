// MFCC simple (FFT 512, 26 filtros mel, 12 coeficientes) para medir cuánto cambia el timbre
export function makeMfcc(SR = 16000, N = 512) {
  const mel = f => 2595 * Math.log10(1 + f / 700), imel = m => 700 * (10 ** (m / 2595) - 1);
  const nf = 26, lo = mel(100), hi = mel(4000), pts = Array.from({ length: nf + 2 }, (_, i) => Math.floor((N + 1) * imel(lo + (hi - lo) * i / (nf + 1)) / SR));
  const win = Float32Array.from({ length: N }, (_, i) => 0.54 - 0.46 * Math.cos(2 * Math.PI * i / (N - 1)));
  const re = new Float64Array(N), im = new Float64Array(N);
  function fft() { for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let len = 2; len <= N; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), xr = re[i + k + len / 2] * c - im[i + k + len / 2] * s, xi = re[i + k + len / 2] * s + im[i + k + len / 2] * c; re[i + k + len / 2] = re[i + k] - xr; im[i + k + len / 2] = im[i + k] - xi; re[i + k] += xr; im[i + k] += xi; } } }
  return (pcm, center) => { const a0 = Math.max(0, Math.min(pcm.length - N, center - N / 2)); for (let i = 0; i < N; i++) { re[i] = (pcm[a0 + i] - 0.97 * (pcm[a0 + i - 1] || 0)) * win[i]; im[i] = 0; } fft();
    const P = Array.from({ length: N / 2 + 1 }, (_, k) => re[k] * re[k] + im[k] * im[k]); const E = [];
    for (let m = 1; m <= nf; m++) { let s = 0; for (let k = pts[m - 1]; k < pts[m + 1]; k++) { const w = k < pts[m] ? (k - pts[m - 1]) / (pts[m] - pts[m - 1] || 1) : (pts[m + 1] - k) / (pts[m + 1] - pts[m] || 1); s += w * P[k]; } E.push(Math.log(s + 1e-10)); }
    const c = []; for (let q = 1; q <= 12; q++) { let s = 0; for (let m = 0; m < nf; m++) s += E[m] * Math.cos(Math.PI * q * (m + 0.5) / nf); c.push(s); } return c; };
}
export const dist = (a, b) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0));
