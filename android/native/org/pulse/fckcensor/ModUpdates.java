package org.pulse.fckcensor;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.Toast;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

final class ModUpdates {
    private static final String REPO = "https://github.com/Kamilhik/Volna-Uncensored/releases/download/";
    private static final String FEED = "https://raw.githubusercontent.com/Kamilhik/Volna-Uncensored/main/releases/stable.json";
    private static final String VERSION_ASSET = "volna-version.txt";
    private static final long CHECK_INTERVAL = 6 * 60 * 60 * 1000L;
    private static final long MAX_APK = 200L * 1024 * 1024;
    private static final AtomicBoolean busy = new AtomicBoolean();
    private static long lastCheck;

    static void check(Activity activity, boolean manual) {
        long now = android.os.SystemClock.elapsedRealtime();
        if (!manual && lastCheck != 0 && now - lastCheck < CHECK_INTERVAL) return;
        if (!busy.compareAndSet(false, true)) return;
        lastCheck = now;
        new Thread(() -> {
            try {
                String installed;
                try (InputStream input = activity.getAssets().open(VERSION_ASSET)) {
                    installed = readSmall(input).trim();
                }
                JSONObject feed = fetchFeed();
                Update update = parse(feed, installed);
                activity.runOnUiThread(() -> {
                    if (activity.isFinishing() || activity.isDestroyed()) return;
                    if (update == null) {
                        if (manual) message(activity, "Обновлений Volna пока нет");
                        return;
                    }
                    new AlertDialog.Builder(activity)
                            .setTitle("Доступна Volna " + update.version)
                            .setMessage("Скачать обновление с GitHub?")
                            .setNegativeButton("Позже", null)
                            .setPositiveButton("Скачать", (dialog, button) -> download(activity, update))
                            .show();
                });
            } catch (Exception error) {
                if (manual) activity.runOnUiThread(() -> message(activity, "Не удалось проверить обновления Volna"));
            } finally {
                busy.set(false);
            }
        }, "Volna update check").start();
    }

    private static JSONObject fetchFeed() throws Exception {
        HttpsURLConnection connection = connect(new URL(FEED));
        try (InputStream input = connection.getInputStream()) {
            return new JSONObject(readSmall(input));
        } finally {
            connection.disconnect();
        }
    }

    private static Update parse(JSONObject feed, String installed) throws Exception {
        if (!"Volna Uncensored".equals(feed.optString("product"))) return null;
        String version = feed.optString("version");
        if (!newer(version, installed)) return null;
        JSONObject android = feed.optJSONObject("android");
        if (android == null) return null;
        long size = android.optLong("bytes");
        String hash = android.optString("sha256");
        long base = android.optLong("versionCode");
        String url = REPO + "v" + version + "/Volna-Uncensored-" + base + ".apk";
        if (base <= 0 || size <= 0 || size > MAX_APK || !hash.matches("[0-9a-f]{64}")
                || !url.equals(android.optString("url"))) return null;
        return new Update(version, base, size, hash, new URL(url));
    }

    private static boolean newer(String candidate, String installed) {
        String pattern = "[0-9]{1,6}(\\.[0-9]{1,6}){2}";
        if (!candidate.matches(pattern) || !installed.matches(pattern)) return false;
        String[] available = candidate.split("\\."), current = installed.split("\\.");
        for (int i = 0; i < 3; i++) {
            int order = Integer.compare(Integer.parseInt(available[i]), Integer.parseInt(current[i]));
            if (order != 0) return order > 0;
        }
        return false;
    }

    static void selfTest() throws Exception {
        String version = "1.10.0";
        String url = REPO + "v" + version + "/Volna-Uncensored-24026582.apk";
        JSONObject asset = new JSONObject().put("bytes", 10000).put("versionCode", 24026582)
                .put("sha256", String.format(Locale.ROOT, "%064d", 0)).put("url", url);
        JSONObject feed = new JSONObject().put("product", "Volna Uncensored").put("version", version).put("android", asset);
        if (parse(feed, "1.9.9") == null || parse(feed, "1.10.0") != null || parse(feed, "2.0.0") != null
                || parse(feed, "broken") != null || parse(feed, "1.9.9").base != 24026582) {
            throw new IllegalStateException("Volna release version comparison failed");
        }
        asset.put("url", "https://example.com/Volna.apk");
        if (parse(feed, "1.9.9") != null) throw new IllegalStateException("Untrusted update accepted");
        android.util.Log.i(Catalog.TAG, "UPDATE SELFTEST PASS: release version, GitHub asset URL and checksum metadata");
    }

    private static void download(Activity activity, Update update) {
        if (Build.VERSION.SDK_INT >= 26 && !activity.getPackageManager().canRequestPackageInstalls()) {
            try {
                activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES)
                        .setData(Uri.parse("package:" + activity.getPackageName())));
                message(activity, "Разрешите установку обновлений для Volna и повторите скачивание");
            } catch (Exception error) {
                message(activity, "Android не разрешил установку из Volna");
            }
            return;
        }
        if (!busy.compareAndSet(false, true)) return;
        message(activity, "Скачиваем Volna " + update.version + "…");
        new Thread(() -> {
            File apk = null;
            try {
                apk = File.createTempFile("volna-update-", ".apk", activity.getCacheDir());
                fetchApk(update, apk);
                verifyPackage(activity, update, apk);
                install(activity, apk);
            } catch (Exception error) {
                activity.runOnUiThread(() -> message(activity, "Не удалось подготовить обновление Volna"));
            } finally {
                if (apk != null) apk.delete();
                busy.set(false);
            }
        }, "Volna update download").start();
    }

    private static void fetchApk(Update update, File file) throws Exception {
        URL url = update.url;
        for (int attempt = 0; attempt < 5; attempt++) {
            HttpsURLConnection connection = connect(url);
            try {
                int status = connection.getResponseCode();
                if (status >= 300 && status < 400) {
                    String location = connection.getHeaderField("Location");
                    if (location == null) throw new IOException("Missing asset redirect");
                    url = new URL(url, location);
                    continue;
                }
                if (status != 200) throw new IOException("GitHub asset unavailable");
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                long total = 0;
                try (InputStream input = connection.getInputStream(); OutputStream output = new FileOutputStream(file)) {
                    byte[] buffer = new byte[65536];
                    for (int count; (count = input.read(buffer)) != -1; ) {
                        total += count;
                        if (total > update.bytes) throw new IOException("Unexpected asset size");
                        digest.update(buffer, 0, count);
                        output.write(buffer, 0, count);
                    }
                }
                StringBuilder hex = new StringBuilder(64);
                for (byte b : digest.digest()) hex.append(String.format(Locale.ROOT, "%02x", b & 255));
                if (total != update.bytes || !update.sha256.contentEquals(hex)) {
                    throw new IOException("APK checksum mismatch");
                }
                return;
            } finally {
                connection.disconnect();
            }
        }
        throw new IOException("Too many asset redirects");
    }

    private static HttpsURLConnection connect(URL url) throws IOException {
        String host = url.getHost();
        if (!"https".equals(url.getProtocol()) || url.getUserInfo() != null
                || (url.getPort() != -1 && url.getPort() != 443)
                || !Arrays.asList("github.com", "raw.githubusercontent.com", "release-assets.githubusercontent.com",
                "objects.githubusercontent.com").contains(host)) throw new IOException("Unsupported GitHub host");
        HttpsURLConnection connection = (HttpsURLConnection) url.openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(20000);
        return connection;
    }

    private static String readSmall(InputStream input) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] buffer = new byte[4096];
        for (int count; (count = input.read(buffer)) != -1; ) {
            if (output.size() + count > 32768) throw new IOException("Release metadata too large");
            output.write(buffer, 0, count);
        }
        return new String(output.toByteArray(), StandardCharsets.UTF_8);
    }

    @SuppressWarnings("deprecation")
    private static void verifyPackage(Context context, Update update, File file) throws Exception {
        PackageManager manager = context.getPackageManager();
        PackageInfo running = manager.getPackageInfo(context.getPackageName(), PackageManager.GET_SIGNATURES);
        PackageInfo candidate = manager.getPackageArchiveInfo(file.getPath(), PackageManager.GET_SIGNATURES);
        if (candidate == null || !running.packageName.equals(candidate.packageName)
                || candidate.signatures == null || candidate.signatures.length != 1
                || !Arrays.equals(running.signatures, candidate.signatures)
                || versionCode(candidate) != update.base || versionCode(candidate) < versionCode(running)) {
            throw new IOException("Incompatible APK");
        }
        try (java.util.zip.ZipFile zip = new java.util.zip.ZipFile(file);
             InputStream input = zip.getInputStream(zip.getEntry("assets/" + VERSION_ASSET))) {
            if (!update.version.equals(readSmall(input).trim())) throw new IOException("Wrong Volna version");
        }
    }

    @SuppressWarnings("deprecation")
    private static long versionCode(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    private static void install(Context context, File apk) throws IOException {
        PackageInstaller installer = context.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(context.getPackageName());
        params.setSize(apk.length());
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_REQUIRED);
        int sessionId = installer.createSession(params);
        boolean committed = false;
        try (PackageInstaller.Session session = installer.openSession(sessionId)) {
            try (InputStream input = new FileInputStream(apk); OutputStream output = session.openWrite("base.apk", 0, apk.length())) {
                byte[] buffer = new byte[65536];
                for (int count; (count = input.read(buffer)) != -1; ) output.write(buffer, 0, count);
                session.fsync(output);
            }
            Intent callback = new Intent(context, UpdateResult.class);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
            session.commit(PendingIntent.getBroadcast(context, sessionId, callback, flags).getIntentSender());
            committed = true;
        } finally {
            if (!committed) installer.abandonSession(sessionId);
        }
    }

    static void message(Context context, String text) {
        Toast.makeText(context, text, Toast.LENGTH_LONG).show();
    }

    private static final class Update {
        final String version, sha256;
        final long base, bytes;
        final URL url;

        Update(String version, long base, long bytes, String sha256, URL url) {
            this.version = version;
            this.base = base;
            this.bytes = bytes;
            this.sha256 = sha256;
            this.url = url;
        }
    }
}
