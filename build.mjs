// Construye la app en dist/ (lo que se publica en GitHub Pages).
import * as esbuild from 'esbuild';
import fs from 'fs';
const native = process.argv.includes('--native');
const prod = process.argv.includes('--prod') || native;
fs.rmSync('dist', { recursive: true, force: true });
fs.cpSync('public', 'dist', { recursive: true });
await esbuild.build({ entryPoints: { app: 'src/main.js', mlworker: 'src/mlworker.js' }, bundle: true, splitting: true, format: 'esm', outdir: 'dist', chunkNames: 'chunks/[name]-[hash]', minify: prod, sourcemap: !prod, target: ['chrome110', 'safari16.4', 'firefox115'], logLevel: 'warning', external: ['fs', 'path', 'url', 'worker_threads', 'os', 'crypto', 'module'] });
fs.copyFileSync('src/app.css', 'dist/app.css');
fs.mkdirSync('dist/fonts', { recursive: true });
for (const f of ['@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2', '@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2']) fs.copyFileSync('node_modules/' + f, 'dist/fonts/' + f.split('/').pop());
fs.writeFileSync('dist/sw.js', fs.readFileSync('src/sw.js', 'utf8').replace('__VERSION__', Date.now().toString(36)));
// motor de ONNX (para Parakeet) y de llama.cpp (IA local), servidos desde la propia app
fs.mkdirSync('dist/ort', { recursive: true });
for (const f of fs.readdirSync('node_modules/onnxruntime-web/dist')) if (/^ort-wasm-simd-threaded(\.jsep)?\.(wasm|mjs)$/.test(f)) fs.copyFileSync('node_modules/onnxruntime-web/dist/' + f, 'dist/ort/' + f);
{ const d = 'node_modules/@huggingface/transformers/node_modules/onnxruntime-web/dist'; fs.mkdirSync('dist/ort-tf', { recursive: true }); for (const f of fs.readdirSync(d)) if (/^ort-wasm-simd-threaded.*\.(wasm|mjs)$/.test(f)) fs.copyFileSync(d + '/' + f, 'dist/ort-tf/' + f); }
fs.mkdirSync('dist/wllama', { recursive: true });
fs.copyFileSync('node_modules/@wllama/wllama/esm/wasm/wllama.wasm', 'dist/wllama/wllama.wasm');
if (fs.existsSync('models')) fs.cpSync('models', 'dist/models', { recursive: true });
// App de Android: Whisper va dentro del teléfono, así que no hacen falta Parakeet ni los mapas de depuración
if (native) { fs.rmSync('dist/ort', { recursive: true, force: true }); for (const f of fs.readdirSync('dist', { recursive: true })) if (String(f).endsWith('.map')) fs.rmSync('dist/' + f); }
console.log('ok');
