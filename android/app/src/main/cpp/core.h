// Transcripción con whisper.cpp que devuelve JSON con las palabras y sus tiempos (lo usa la app de Android y la prueba de escritorio).
#pragma once
#include "whisper.h"
#ifdef __cplusplus
extern "C" {
#endif
typedef void (*cw_progress_fn)(int pct, void * ud);
struct whisper_context * cw_init(const char * model_path);
// Con opciones: flash = atención rápida; dtw = tiempos por palabra con DTW (no va junto con flash); aheads = preset de DTW
struct whisper_context * cw_init_opts(const char * model_path, int flash, int dtw, int aheads);
// Devuelve un texto JSON (en UTF-8) que hay que liberar con free(); NULL si falló.
char * cw_transcribe(struct whisper_context * ctx, const float * pcm, int n_samples, int n_threads, const char * lang, cw_progress_fn cb, void * ud, int * out_len);
// fallback = reintentar con temperatura si un tramo sale dudoso (más lento, menos errores raros)
char * cw_transcribe_opts(struct whisper_context * ctx, const float * pcm, int n_samples, int n_threads, const char * lang, int fallback, cw_progress_fn cb, void * ud, int * out_len);
#ifdef __cplusplus
}
#endif
