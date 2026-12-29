package app.coach.oratoria;

import java.io.BufferedReader;
import java.io.FileReader;

// Funciones de whisper.cpp compiladas para el teléfono. Hay dos versiones: la rápida usa i8mm
// (procesadores de 2021 en adelante) y la otra sirve en cualquier celular de 64 bits.
public class WhisperNative {
    public static final boolean FAST;
    static {
        boolean fast = false;
        if (hasI8mm()) { try { System.loadLibrary("coachwhisper_rapido"); fast = true; } catch (Throwable e) { fast = false; } }
        if (!fast) System.loadLibrary("coachwhisper");
        FAST = fast;
    }
    private static boolean hasI8mm() {
        try (BufferedReader r = new BufferedReader(new FileReader("/proc/cpuinfo"))) {
            String l; boolean any = false, all = true;
            while ((l = r.readLine()) != null) {
                if (l.startsWith("Features")) { any = true; if (!(" " + l + " ").contains(" i8mm ")) all = false; }
            }
            return any && all; // todos los núcleos deben tenerlo
        } catch (Exception e) { return false; }
    }
    public interface Progress { void onProgress(int pct); }
    public static native long init(String modelPath);
    public static native void free(long ctx);
    public static native byte[] transcribe(long ctx, float[] pcm, int threads, String lang, Progress cb);
    public static native String sysinfo();
}
