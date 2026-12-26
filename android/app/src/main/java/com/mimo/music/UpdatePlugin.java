package com.mimo.music;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Updates Mimo from its own GitHub releases (lib/update.ts decides when to ask). The page only names a version: where
 * it's downloaded from is fixed here (AndroidManifest "mimo.updates"). Android itself refuses an update that isn't
 * signed with the same key as the installed app.
 */
@CapacitorPlugin(name = "Update")
public class UpdatePlugin extends Plugin {

    static final String VERSION = "\\d{1,3}\\.\\d{1,2}\\.\\d{1,2}";
    private static UpdatePlugin instance; // for UpdateReceiver's answers
    private final ExecutorService io = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        instance = this;
        UpdateJob.schedule(getContext());
        handleOnNewIntent(getActivity().getIntent());
    }

    /** Opened from the "is available" notification: the page shows the update (kept until it's listening). */
    @Override
    protected void handleOnNewIntent(Intent i) {
        if (i == null || !i.getBooleanExtra("update", false)) return;
        i.removeExtra("update"); // once
        notifyListeners("open", new JSObject(), true);
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) instance = null;
        io.shutdown(); // a download under way finishes; it's reused next time
    }

    static File file(Context c) {
        return new File(c.getCacheDir(), "update.apk");
    }

    private static String base(Context c) throws PackageManager.NameNotFoundException {
        Bundle meta = c.getPackageManager().getApplicationInfo(c.getPackageName(), PackageManager.GET_META_DATA).metaData;
        return meta.getString("mimo.updates");
    }

    private static HttpURLConnection open(String url) throws IOException {
        return openFollow(url, 5);
    }

    private static HttpURLConnection openFollow(String url, int left) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(15_000);
        c.setReadTimeout(45_000);
        c.setUseCaches(false);
        c.setRequestProperty("Accept-Encoding", "identity");
        c.setRequestProperty("User-Agent", "Mimo-Android");
        int code = c.getResponseCode();
        if (left > 0 && (code == 301 || code == 302 || code == 303 || code == 307 || code == 308)) {
            String loc = c.getHeaderField("Location");
            c.disconnect();
            if (loc != null && !loc.isEmpty()) {
                return openFollow(new URL(new URL(url), loc).toString(), left - 1);
            }
        }
        return c;
    }

    /** The newest release's latest.json, as text. "" = nothing has been released. */
    static String fetchLatest(Context ctx) throws Exception {
        HttpURLConnection c = open(base(ctx) + "/latest/download/latest.json");
        try {
            int code = c.getResponseCode();
            if (code == 404) return "";
            if (code != 200) throw new IOException("status " + code);
            ByteArrayOutputStream text = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            try (InputStream in = c.getInputStream()) {
                for (int n; (n = in.read(buf)) > 0 && text.size() < 100_000; ) text.write(buf, 0, n);
            }
            return text.toString("UTF-8");
        } finally {
            c.disconnect();
        }
    }

    @PluginMethod
    public void latest(final PluginCall call) {
        io.execute(() -> {
            try {
                String json = fetchLatest(getContext());
                // the page shows it now, so no notification about the same version later
                if (!json.isEmpty()) {
                    String version = new org.json.JSONObject(json).optString("version");
                    if (UpdateJob.newer(getContext(), version)) UpdateJob.tell(getContext(), version);
                }
                JSObject out = new JSObject();
                out.put("json", json);
                call.resolve(out);
            } catch (Exception e) {
                call.reject("offline");
            }
        });
    }

    /** Download that version (or reuse the finished download), check it, and hand it to Android to install. */
    @PluginMethod
    public void install(final PluginCall call) {
        final String version = call.getString("version", "");
        final String sha = call.getString("sha256", "");
        final long expectedSize = Math.max(0L, Math.round(call.getDouble("size", 0.0)));
        if (!version.matches(VERSION) || !sha.matches("[0-9a-f]{64}")) {
            call.reject("bad request");
            return;
        }
        io.execute(() -> {
            Context ctx = getContext();
            File apk = file(ctx);
            File part = new File(ctx.getCacheDir(), "update.apk.part");
            try {
                PackageManager pm = ctx.getPackageManager();
                if (Build.VERSION.SDK_INT >= 26 && !pm.canRequestPackageInstalls()) {
                    Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    if (getActivity() != null) getActivity().startActivity(settings);
                    else ctx.startActivity(settings);
                    call.reject("permission");
                    return;
                }
                if (!apk.exists() || !sha.equals(sha256(apk))) {
                    download(base(ctx) + "/download/v" + version + "/Mimo.apk", part, expectedSize);
                    if (!sha.equals(sha256(part))) {
                        part.delete();
                        call.reject("damaged");
                        return;
                    }
                    if (apk.exists()) apk.delete();
                    if (!part.renameTo(apk)) {
                        try (InputStream in = new FileInputStream(part); OutputStream out = new FileOutputStream(apk)) {
                            byte[] buf = new byte[65536];
                            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                        }
                        part.delete();
                    }
                }
                JSObject full = new JSObject();
                full.put("done", 1.0);
                notifyListeners("progress", full);
                PackageInfo now = pm.getPackageInfo(ctx.getPackageName(), 0);
                PackageInfo next = pm.getPackageArchiveInfo(apk.getPath(), 0);
                long nowCode = Build.VERSION.SDK_INT >= 28 ? now.getLongVersionCode() : now.versionCode;
                long nextCode = next == null ? -1 : (Build.VERSION.SDK_INT >= 28 ? next.getLongVersionCode() : next.versionCode);
                if (next == null || !now.packageName.equals(next.packageName) || nextCode <= nowCode) {
                    apk.delete();
                    call.reject("damaged"); // not a newer Mimo
                    return;
                }
                handOver(apk);
                call.resolve();
            } catch (Exception e) {
                part.delete();
                android.util.Log.w("Mimo", "update", e);
                call.reject(e.getMessage() == null || e.getMessage().isEmpty() ? "offline" : e.getMessage());
            }
        });
    }

    private void download(String url, File to, long expectedSize) throws IOException {
        HttpURLConnection c = open(url);
        try {
            int code = c.getResponseCode();
            if (code != 200) throw new IOException("status " + code);
            long contentLen = Build.VERSION.SDK_INT >= 24 ? c.getContentLengthLong() : c.getContentLength();
            long total = contentLen > 0 ? contentLen : expectedSize;
            long done = 0, told = 0;
            byte[] buf = new byte[65536];
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(to)) {
                for (int n; (n = in.read(buf)) > 0; ) {
                    out.write(buf, 0, n);
                    done += n;
                    if (total > 0 && (told == 0 || System.currentTimeMillis() - told > 200)) {
                        told = System.currentTimeMillis();
                        JSObject p = new JSObject();
                        p.put("done", Math.min(1.0, (double) done / total));
                        notifyListeners("progress", p);
                    }
                }
            }
        } finally {
            c.disconnect();
        }
    }

    private static String sha256(File f) throws Exception {
        MessageDigest d = MessageDigest.getInstance("SHA-256");
        byte[] buf = new byte[65536];
        try (InputStream in = new FileInputStream(f)) {
            for (int n; (n = in.read(buf)) > 0; ) d.update(buf, 0, n);
        }
        StringBuilder s = new StringBuilder();
        for (byte b : d.digest()) s.append(String.format("%02x", b));
        return s.toString();
    }

    private void handOver(File apk) throws IOException {
        Context ctx = getContext();
        PackageInstaller installer = ctx.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(ctx.getPackageName());
        p.setSize(apk.length());
        // Android 12+: no question once Mimo has installed itself before. Android still decides
        if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = installer.createSession(p);
        try (PackageInstaller.Session s = installer.openSession(id)) {
            try (InputStream in = new FileInputStream(apk); OutputStream out = s.openWrite("mimo", 0, apk.length())) {
                byte[] buf = new byte[65536];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                s.fsync(out);
            }
            UpdateReceiver.expect(ctx, true);
            // mutable: Android fills in the result
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(ctx, id, new Intent(ctx, UpdateReceiver.class).setAction(UpdateReceiver.RESULT), flags).getIntentSender());
        }
    }

    /** Android wants a yes first: show its question (or fall back to a notification if background launch is blocked). */
    static void ask(Context ctx, Intent question) {
        if (question == null) return;
        try {
            UpdatePlugin p = instance;
            if (p != null && p.getActivity() != null && !p.getActivity().isFinishing()) {
                p.getActivity().startActivity(question);
                return;
            }
            ctx.startActivity(new Intent(question).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            android.util.Log.w("Mimo", "update prompt", e);
            PendingIntent pi = PendingIntent.getActivity(ctx, 4, new Intent(question).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            UpdateReceiver.notify(ctx, 4, "Update ready to install", "Tap to finish updating Mimo", pi);
        }
    }

    /** It wasn't installed. `cancelled`: you said no. */
    static void failed(boolean cancelled, int status, String message) {
        UpdatePlugin p = instance;
        if (p == null) return;
        JSObject o = new JSObject();
        o.put("cancelled", cancelled);
        o.put("status", status);
        o.put("message", message == null ? "" : message);
        p.notifyListeners("failed", o);
    }
}
