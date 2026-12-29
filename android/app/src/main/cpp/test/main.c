#include "core.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
static void pg(int p, void * u) { (void) u; fprintf(stderr, "progreso %d\n", p); }
int main(int argc, char ** argv) {
  FILE * f = fopen(argv[2], "rb"); fseek(f, 0, SEEK_END); long sz = ftell(f); fseek(f, 44, SEEK_SET);
  int n = (sz - 44) / 2; short * s = malloc(n * 2); fread(s, 2, n, f); fclose(f);
  float * x = malloc(n * 4); for (int i = 0; i < n; i++) x[i] = s[i] / 32768.0f;
  struct whisper_context * c = cw_init(argv[1]); if (!c) { puts("init falló"); return 1; }
  int len; char * out = cw_transcribe(c, x, n, 4, argc > 3 ? argv[3] : "es", pg, NULL, &len);
  puts(out ? out : "NULL"); return 0;
}
