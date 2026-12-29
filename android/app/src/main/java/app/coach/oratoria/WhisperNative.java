package app.coach.oratoria;

// Funciones de whisper.cpp compiladas para el teléfono
public class WhisperNative {
    static { System.loadLibrary("coachwhisper"); }
    public interface Progress { void onProgress(int pct); }
    public static native long init(String modelPath);
    public static native void free(long ctx);
    public static native byte[] transcribe(long ctx, float[] pcm, int threads, String lang, Progress cb);
}
