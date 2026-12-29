#include "core.h"
#include <stdlib.h>
#include <string.h>
#include <stdio.h>

typedef struct { char * p; int n, cap; } buf_t;
static void put(buf_t * b, const char * s, int n) {
    if (n < 0) n = (int) strlen(s);
    if (b->n + n + 1 > b->cap) { int c = b->cap ? b->cap * 2 : 4096; while (c < b->n + n + 1) c *= 2; b->p = (char *) realloc(b->p, c); b->cap = c; }
    memcpy(b->p + b->n, s, n); b->n += n; b->p[b->n] = 0;
}
static void put_json_str(buf_t * b, const char * s, int n) {
    put(b, "\"", 1);
    for (int i = 0; i < n; i++) {
        unsigned char c = (unsigned char) s[i]; char tmp[8];
        if (c == '"' || c == '\\') { tmp[0] = '\\'; tmp[1] = (char) c; put(b, tmp, 2); }
        else if (c < 0x20) { snprintf(tmp, sizeof tmp, "\\u%04x", c); put(b, tmp, 6); }
        else put(b, (const char *) &s[i], 1);
    }
    put(b, "\"", 1);
}
static void put_num(buf_t * b, double v) { char tmp[32]; snprintf(tmp, sizeof tmp, "%.2f", v); put(b, tmp, -1); }

struct whisper_context * cw_init_opts(const char * model_path, int flash, int dtw, int aheads) {
    struct whisper_context_params cp = whisper_context_default_params();
    cp.use_gpu = false;
    cp.flash_attn = flash ? true : false;
    cp.dtw_token_timestamps = dtw && !flash;
    cp.dtw_aheads_preset = (enum whisper_alignment_heads_preset) aheads;
    struct whisper_context * ctx = whisper_init_from_file_with_params(model_path, cp);
    if (!ctx && cp.dtw_token_timestamps) { cp.dtw_token_timestamps = false; ctx = whisper_init_from_file_with_params(model_path, cp); }
    return ctx;
}
struct whisper_context * cw_init(const char * model_path) { return cw_init_opts(model_path, 1, 0, WHISPER_AHEADS_SMALL); }

typedef struct { cw_progress_fn cb; void * ud; } prog_t;
static void on_progress(struct whisper_context * ctx, struct whisper_state * st, int pct, void * ud) {
    (void) ctx; (void) st; prog_t * p = (prog_t *) ud; if (p && p->cb) p->cb(pct, p->ud);
}

char * cw_transcribe(struct whisper_context * ctx, const float * pcm, int n_samples, int n_threads, const char * lang, cw_progress_fn cb, void * ud, int * out_len) {
    return cw_transcribe_opts(ctx, pcm, n_samples, n_threads, lang, 1, cb, ud, out_len);
}
char * cw_transcribe_opts(struct whisper_context * ctx, const float * pcm, int n_samples, int n_threads, const char * lang, int fallback, cw_progress_fn cb, void * ud, int * out_len) {
    struct whisper_full_params wp = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    if (!fallback) wp.temperature_inc = 0.0f;
    wp.n_threads = n_threads > 0 ? n_threads : 4;
    wp.language = lang && *lang ? lang : "es";
    wp.translate = false;
    wp.no_context = true;          // cada tramo sin arrastrar el anterior: menos riesgo de que repita frases
    wp.token_timestamps = true;
    wp.print_progress = false; wp.print_realtime = false; wp.print_timestamps = false; wp.print_special = false;
    wp.suppress_blank = true;
    prog_t pr = { cb, ud };
    wp.progress_callback = on_progress; wp.progress_callback_user_data = &pr;
    if (whisper_full(ctx, wp, pcm, n_samples) != 0) return NULL;

    const whisper_token eot = whisper_token_eot(ctx);
    buf_t b = { 0 }; buf_t w = { 0 };
    put(&b, "{\"words\":[", -1);
    int first = 1;
    double w0 = -1, w1 = -1;
    const int ns = whisper_full_n_segments(ctx);
    #define FLUSH() do { if (w.n > 0) { int k = 0; while (k < w.n && w.p[k] == ' ') k++; if (k < w.n) { if (!first) put(&b, ",", 1); first = 0; put(&b, "{\"w\":", -1); put_json_str(&b, w.p + k, w.n - k); put(&b, ",\"s\":", -1); put_num(&b, w0); put(&b, ",\"e\":", -1); put_num(&b, w1 > w0 ? w1 : w0 + 0.05); put(&b, "}", 1); } w.n = 0; if (w.p) w.p[0] = 0; } w0 = w1 = -1; } while (0)
    for (int i = 0; i < ns; i++) {
        const int nt = whisper_full_n_tokens(ctx, i);
        for (int j = 0; j < nt; j++) {
            whisper_token_data td = whisper_full_get_token_data(ctx, i, j);
            if (td.id >= eot) continue;                  // tokens especiales y de tiempo
            const char * t = whisper_full_get_token_text(ctx, i, j); if (!t || !*t) continue;
            double t0 = td.t0 / 100.0, t1 = td.t1 / 100.0;
            int64_t d0 = whisper_full_get_token_dtw_t0(ctx, i, j), d1 = whisper_full_get_token_dtw_t1(ctx, i, j);
            if (d0 >= 0 && d1 >= d0) { t0 = d0 / 100.0; t1 = d1 / 100.0; }
            if (t[0] == ' ') FLUSH();
            if (w0 < 0) w0 = t0;
            if (t1 > w1) w1 = t1;
            put(&w, t, -1);
        }
        FLUSH();
    }
    put(&b, "],\"segments\":[", -1);
    for (int i = 0; i < ns; i++) {
        if (i) put(&b, ",", 1);
        const char * st = whisper_full_get_segment_text(ctx, i);
        put(&b, "{\"t0\":", -1); put_num(&b, whisper_full_get_segment_t0(ctx, i) / 100.0);
        put(&b, ",\"t1\":", -1); put_num(&b, whisper_full_get_segment_t1(ctx, i) / 100.0);
        put(&b, ",\"text\":", -1); put_json_str(&b, st ? st : "", st ? (int) strlen(st) : 0); put(&b, "}", 1);
    }
    put(&b, "]}", -1);
    free(w.p);
    if (out_len) *out_len = b.n;
    return b.p;
}
