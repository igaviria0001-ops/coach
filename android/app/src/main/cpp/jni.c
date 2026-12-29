// Puente entre Java y whisper.cpp
#include <jni.h>
#include <stdlib.h>
#include <android/log.h>
#include "core.h"
#define TAG "CoachWhisper"

JNIEXPORT jlong JNICALL Java_app_coach_oratoria_WhisperNative_init(JNIEnv * env, jclass cls, jstring path) {
    (void) cls; const char * p = (*env)->GetStringUTFChars(env, path, NULL);
    struct whisper_context * ctx = cw_init(p);
    (*env)->ReleaseStringUTFChars(env, path, p);
    if (!ctx) __android_log_print(ANDROID_LOG_ERROR, TAG, "no pude cargar el modelo");
    return (jlong) ctx;
}
JNIEXPORT void JNICALL Java_app_coach_oratoria_WhisperNative_free(JNIEnv * env, jclass cls, jlong ctx) {
    (void) env; (void) cls; if (ctx) whisper_free((struct whisper_context *) ctx);
}
typedef struct { JNIEnv * env; jobject cb; jmethodID m; } jcb_t;
static void prog(int pct, void * ud) { jcb_t * c = (jcb_t *) ud; if (c && c->cb && c->m) (*c->env)->CallVoidMethod(c->env, c->cb, c->m, (jint) pct); }
JNIEXPORT jbyteArray JNICALL Java_app_coach_oratoria_WhisperNative_transcribe(JNIEnv * env, jclass cls, jlong ctx, jfloatArray pcm, jint threads, jstring lang, jobject cb) {
    (void) cls; if (!ctx) return NULL;
    jsize n = (*env)->GetArrayLength(env, pcm);
    jfloat * data = (*env)->GetFloatArrayElements(env, pcm, NULL);
    const char * l = (*env)->GetStringUTFChars(env, lang, NULL);
    jcb_t c = { env, cb, NULL };
    if (cb) { jclass k = (*env)->GetObjectClass(env, cb); c.m = (*env)->GetMethodID(env, k, "onProgress", "(I)V"); }
    int len = 0; char * out = cw_transcribe((struct whisper_context *) ctx, data, n, threads, l, prog, &c, &len);
    (*env)->ReleaseStringUTFChars(env, lang, l);
    (*env)->ReleaseFloatArrayElements(env, pcm, data, JNI_ABORT);
    if (!out) return NULL;
    jbyteArray arr = (*env)->NewByteArray(env, len);
    (*env)->SetByteArrayRegion(env, arr, 0, len, (const jbyte *) out);
    free(out);
    return arr;
}
JNIEXPORT jstring JNICALL Java_app_coach_oratoria_WhisperNative_sysinfo(JNIEnv * env, jclass cls) {
    (void) cls; return (*env)->NewStringUTF(env, whisper_print_system_info());
}
