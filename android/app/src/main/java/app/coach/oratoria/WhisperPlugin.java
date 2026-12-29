package app.coach.oratoria;

import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

// Whisper dentro del teléfono: baja el modelo una vez a la memoria de la app y transcribe sin pasar por el navegador
@CapacitorPlugin(name = "Whisper")
public class WhisperPlugin extends Plugin {
    static final String MODEL = "ggml-small-q8_0.bin";
    static final String URL_MODEL = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/" + MODEL;
    static final long MIN_BYTES = 200L * 1024 * 1024;
    private final ExecutorService exec = Executors.newSingleThreadExecutor();
    private long ctx = 0;

    private File model() { return new File(getContext().getFilesDir(), MODEL); }
    private boolean ready() { File f = model(); return f.exists() && f.length() > MIN_BYTES; }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("modelReady", ready());
        r.put("modelBytes", model().exists() ? model().length() : 0);
        r.put("cores", Runtime.getRuntime().availableProcessors());
        try { r.put("fast", WhisperNative.FAST); r.put("cpu", WhisperNative.sysinfo()); } catch (Throwable e) { r.put("cpu", "no cargó: " + e.getMessage()); }
        call.resolve(r);
    }

    @PluginMethod
    public void download(PluginCall call) {
        call.setKeepAlive(false);
        exec.submit(() -> {
            try {
                if (!ready()) fetchModel();
                call.resolve();
            } catch (Exception e) { call.reject("No pude bajar el motor: " + e.getMessage()); }
        });
    }

    private void fetchModel() throws Exception {
        File part = new File(getContext().getFilesDir(), MODEL + ".part");
        String url = URL_MODEL;
        for (int hop = 0; hop < 6; hop++) {
            long have = part.exists() ? part.length() : 0;
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setInstanceFollowRedirects(false); c.setConnectTimeout(20000); c.setReadTimeout(60000);
            if (have > 0) c.setRequestProperty("Range", "bytes=" + have + "-");
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) { url = new URL(new URL(url), c.getHeaderField("Location")).toString(); c.disconnect(); continue; }
            if (code != 200 && code != 206) throw new Exception("HTTP " + code);
            boolean append = code == 206; if (!append) have = 0;
            long total = have + c.getContentLengthLong();
            try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(part, append)) {
                byte[] b = new byte[1 << 16]; int n; long got = have, last = 0;
                while ((n = in.read(b)) > 0) {
                    out.write(b, 0, n); got += n;
                    long now = System.currentTimeMillis();
                    if (now - last > 300) { last = now; JSObject p = new JSObject(); p.put("kind", "download"); p.put("loaded", got); p.put("total", total); notifyListeners("progress", p); }
                }
            }
            if (part.length() < MIN_BYTES || (total > 0 && part.length() != total)) throw new Exception("descarga incompleta");
            if (!part.renameTo(model())) throw new Exception("no pude guardar el modelo");
            return;
        }
        throw new Exception("demasiadas redirecciones");
    }

    // Carga el modelo en segundo plano al abrir la app, para que el primer análisis empiece de una
    @PluginMethod
    public void warm(PluginCall call) {
        exec.submit(() -> {
            try { if (ready() && ctx == 0) ctx = WhisperNative.init(model().getAbsolutePath()); } catch (Throwable e) { /* se intenta al transcribir */ }
            call.resolve();
        });
    }

    @PluginMethod
    public void transcribe(PluginCall call) {
        String b64 = call.getString("pcm"); String lang = call.getString("lang", "es"); final int want = call.getInt("threads", 0);
        if (b64 == null) { call.reject("falta el audio"); return; }
        exec.submit(() -> {
            try {
                if (!ready()) { call.reject("falta el modelo"); return; }
                if (ctx == 0) ctx = WhisperNative.init(model().getAbsolutePath());
                if (ctx == 0) { call.reject("no pude cargar el modelo"); return; }
                byte[] raw = Base64.decode(b64, Base64.DEFAULT);
                ByteBuffer bb = ByteBuffer.wrap(raw).order(ByteOrder.LITTLE_ENDIAN);
                float[] pcm = new float[raw.length / 2];
                for (int i = 0; i < pcm.length; i++) pcm[i] = bb.getShort() / 32768f;
                int cores = Runtime.getRuntime().availableProcessors();
                int threads = want > 0 ? Math.min(want, cores) : Math.max(2, Math.min(4, cores));
                final long[] last = { 0 };
                byte[] out = WhisperNative.transcribe(ctx, pcm, threads, lang, (pct) -> {
                    long now = System.currentTimeMillis();
                    if (now - last[0] > 250) { last[0] = now; JSObject p = new JSObject(); p.put("kind", "asr"); p.put("pct", Math.min(100, pct)); notifyListeners("progress", p); }
                });
                if (out == null) { call.reject("la transcripción falló"); return; }
                JSObject r = new JSObject(); r.put("json", new String(out, StandardCharsets.UTF_8)); call.resolve(r);
            } catch (Throwable e) { call.reject("error al transcribir: " + e.getMessage()); }
        });
    }

    @PluginMethod
    public void release(PluginCall call) {
        exec.submit(() -> { if (ctx != 0) { WhisperNative.free(ctx); ctx = 0; } call.resolve(); });
    }
}
