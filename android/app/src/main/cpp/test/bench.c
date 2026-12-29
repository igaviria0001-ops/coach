// Medición: bench modelo audio.wav hilos flash dtw aheads fallback  -> tiempo y texto
#include "core.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec + t.tv_nsec / 1e9; }
int main(int argc, char ** argv) {
  if (argc < 8) { puts("uso: bench modelo wav hilos flash dtw aheads fallback"); return 1; }
  FILE * f = fopen(argv[2], "rb"); fseek(f, 0, SEEK_END); long sz = ftell(f); fseek(f, 44, SEEK_SET);
  int n = (sz - 44) / 2; short * s = malloc(n * 2); if (fread(s, 2, n, f) != (size_t) n) return 1; fclose(f);
  float * x = malloc(n * 4); for (int i = 0; i < n; i++) x[i] = s[i] / 32768.0f;
  double t0 = now();
  struct whisper_context * c = cw_init_opts(argv[1], atoi(argv[4]), atoi(argv[5]), atoi(argv[6])); if (!c) { puts("init falló"); return 1; }
  double t1 = now(); int len;
  char * out = cw_transcribe_opts(c, x, n, atoi(argv[3]), "es", atoi(argv[7]), NULL, NULL, &len);
  double t2 = now();
  fprintf(stderr, "RESULTADO audio=%.0fs carga=%.1fs transcribir=%.1fs (x%.1f más rápido que el audio)\n", n / 16000.0, t1 - t0, t2 - t1, (n / 16000.0) / (t2 - t1));
  puts(out ? out : "NULL"); return 0;
}
