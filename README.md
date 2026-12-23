# Coach de oratoria

App gratuita para practicar a hablar en público. Graba tu voz y te dice dónde dudas, qué muletillas usas, si vas muy rápido, si tu tono suena plano y si tu voz se apaga al final de las frases. Trae 15 ejercicios que miden si mejoras.

- **Todo en tu equipo:** el audio se analiza en el celular o el computador; no sale a internet.
- **Gratis:** usa herramientas libres (Vosk, Whisper de OpenAI con Transformers.js, Parakeet de NVIDIA, pitchy, ONNX Runtime, llama.cpp).
- **Claude, solo si quieres:** para una corrección a fondo, la app arma un mensaje corto que pegas en tu propio chat de Claude. Un mensaje por toma.

Se instala como app desde el navegador (Agregar a pantalla de inicio).

## Desarrollo

```
npm install
node test/check.mjs   # pruebas
node build.mjs        # construye dist/
```

Al subir a `main`, GitHub Actions descarga el modelo de voz en español y publica en GitHub Pages.

## Datos de terceros

- `public/data/frecuencias.txt`: las 30 000 palabras más frecuentes del español, tomadas de [FrequencyWords](https://github.com/hermitdave/FrequencyWords) de Hermit Dave (subtítulos de OpenSubtitles), con licencia CC BY-SA 4.0. Se usa para saber qué palabras son poco comunes.
