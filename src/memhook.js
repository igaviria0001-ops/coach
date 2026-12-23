// Mide la memoria de WebAssembly del trabajador (donde viven los modelos). Se importa antes que transformers.js.
export const mems = new Set();
const W = WebAssembly;
const keep = (r) => { try { const inst = r && (r.instance || r); const ex = inst && inst.exports; if (ex) for (const k in ex) if (ex[k] instanceof W.Memory) mems.add(ex[k]); } catch (e) { void e; } return r; };
const OM = W.Memory;
try {
  W.Memory = function (d) { const m = new OM(d); mems.add(m); return m; };
  W.Memory.prototype = OM.prototype;
  const oi = W.instantiate.bind(W); W.instantiate = (...a) => oi(...a).then(keep);
  if (W.instantiateStreaming) { const os = W.instantiateStreaming.bind(W); W.instantiateStreaming = (...a) => os(...a).then(keep); }
} catch (e) { void e; }
export const wasmBytes = () => { let t = 0; for (const m of mems) { try { t += m.buffer.byteLength; } catch (e) { void e; } } return t; };
