// Transcripción con whisper.cpp que devuelve JSON con las palabras y sus tiempos (lo usa la app de Android y la prueba de escritorio).
#pragma once
#include "whisper.h"
#ifdef __cplusplus
extern "C" {
#endif
typedef void (*cw_progress_fn)(int pct, void * ud);
struct whisper_context * cw_init(const char * model_path);
// Devuelve un texto JSON (en UTF-8) que hay que liberar con free(); NULL si falló.
char * cw_transcribe(struct whisper_context * ctx, const float * pcm, int n_samples, int n_threads, const char * lang, cw_progress_fn cb, void * ud, int * out_len);
#ifdef __cplusplus
}
#endif
