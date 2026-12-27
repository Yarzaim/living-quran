package com.livingquran.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@CapacitorPlugin(name = "LivingQuranNative")
public class LivingQuranNativePlugin extends Plugin {
    private static LivingQuranNativePlugin activeInstance;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    public static void dispatchMediaAction(String action) {
        LivingQuranNativePlugin inst = activeInstance;
        if (inst != null) {
            JSObject payload = new JSObject();
            payload.put("action", action);
            inst.notifyListeners("mediaAction", payload);
        }
    }

    public static boolean dispatchBackButton() {
        LivingQuranNativePlugin inst = activeInstance;
        if (inst != null && inst.hasListeners("backButton")) {
            inst.notifyListeners("backButton", new JSObject());
            return true;
        }
        return false;
    }

    @PluginMethod
    public void exitApp(PluginCall call) {
        call.resolve();
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> getActivity().finish());
        }
    }

    @PluginMethod
    public void updateMediaSession(PluginCall call) {
        boolean isPlaying = Boolean.TRUE.equals(call.getBoolean("isPlaying", false));
        String title = call.getString("title", "Living Quran");
        String artist = call.getString("artist", "Quran Recitation");
        String album = call.getString("album", "Living Quran");

        Context ctx = getContext();
        Intent intent = new Intent(ctx, MediaPlaybackService.class);
        intent.setAction(MediaPlaybackService.ACTION_UPDATE);
        intent.putExtra(MediaPlaybackService.EXTRA_IS_PLAYING, isPlaying);
        intent.putExtra(MediaPlaybackService.EXTRA_TITLE, title);
        intent.putExtra(MediaPlaybackService.EXTRA_ARTIST, artist);
        intent.putExtra(MediaPlaybackService.EXTRA_ALBUM, album);

        try {
            ContextCompat.startForegroundService(ctx, intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to start media session: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stopMediaSession(PluginCall call) {
        if (!MediaPlaybackService.isServiceRunning()) {
            call.resolve();
            return;
        }
        Context ctx = getContext();
        Intent intent = new Intent(ctx, MediaPlaybackService.class);
        intent.setAction(MediaPlaybackService.ACTION_STOP);
        try {
            ctx.startService(intent);
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void saveToGallery(PluginCall call) {
        String base64 = call.getString("base64");
        String mimeType = call.getString("mimeType", "image/png");
        String fileName = call.getString("fileName", "living-quran-export");
        String album = call.getString("album", "Living Quran");

        if (base64 == null || base64.isEmpty()) {
            call.reject("Missing base64 media payload");
            return;
        }

        new Thread(() -> {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                boolean isVideo = mimeType.startsWith("video/");
                Context ctx = getContext();
                ContentResolver resolver = ctx.getContentResolver();

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
                    String baseDir = isVideo ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES;
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, baseDir + "/" + album);
                    values.put(MediaStore.MediaColumns.IS_PENDING, 1);

                    Uri collection = isVideo
                            ? MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                            : MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);

                    Uri itemUri = resolver.insert(collection, values);
                    if (itemUri == null) {
                        call.reject("Could not create MediaStore gallery entry");
                        return;
                    }

                    try (OutputStream out = resolver.openOutputStream(itemUri)) {
                        if (out == null) {
                            call.reject("Could not open gallery output stream");
                            return;
                        }
                        out.write(bytes);
                        out.flush();
                    }

                    ContentValues publish = new ContentValues();
                    publish.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    resolver.update(itemUri, publish, null, null);

                    JSObject ret = new JSObject();
                    ret.put("contentUri", itemUri.toString());
                    ret.put("displayName", fileName);
                    call.resolve(ret);
                } else {
                    File base = Environment.getExternalStoragePublicDirectory(
                            isVideo ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES
                    );
                    File dir = new File(base, album);
                    if (!dir.exists()) dir.mkdirs();
                    File outFile = new File(dir, fileName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                    MediaScannerConnection.scanFile(
                            ctx,
                            new String[]{outFile.getAbsolutePath()},
                            new String[]{mimeType},
                            null
                    );
                    Uri fileUri = FileProvider.getUriForFile(
                            ctx,
                            ctx.getPackageName() + ".fileprovider",
                            outFile
                    );
                    JSObject ret = new JSObject();
                    ret.put("contentUri", fileUri.toString());
                    ret.put("displayName", fileName);
                    call.resolve(ret);
                }
            } catch (Exception e) {
                call.reject("Failed to save to gallery: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void shareMedia(PluginCall call) {
        String contentUriStr = call.getString("contentUri");
        String mimeType = call.getString("mimeType", "*/*");
        String title = call.getString("title", "Share");

        if (contentUriStr == null || contentUriStr.isEmpty()) {
            call.reject("Missing contentUri");
            return;
        }

        try {
            Uri uri = Uri.parse(contentUriStr);
            Intent shareIntent = new Intent(Intent.ACTION_SEND);
            shareIntent.setType(mimeType);
            shareIntent.putExtra(Intent.EXTRA_STREAM, uri);
            shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            Intent chooser = Intent.createChooser(shareIntent, title);
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(chooser);
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to open share sheet: " + e.getMessage());
        }
    }

    @PluginMethod
    public void saveBackupFile(PluginCall call) {
        String jsonText = call.getString("jsonText");
        String fileName = call.getString("fileName", "living-quran-backup.json");
        if (jsonText == null) {
            call.reject("Missing jsonText");
            return;
        }

        new Thread(() -> {
            try {
                byte[] bytes = jsonText.getBytes(StandardCharsets.UTF_8);
                Context ctx = getContext();
                Uri shareUri;

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                    values.put(
                            MediaStore.MediaColumns.RELATIVE_PATH,
                            Environment.DIRECTORY_DOWNLOADS + "/Living Quran"
                    );
                    values.put(MediaStore.MediaColumns.IS_PENDING, 1);

                    ContentResolver resolver = ctx.getContentResolver();
                    Uri itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (itemUri == null) {
                        call.reject("Could not create backup file in Downloads");
                        return;
                    }
                    try (OutputStream out = resolver.openOutputStream(itemUri)) {
                        if (out == null) {
                            call.reject("Could not write backup file");
                            return;
                        }
                        out.write(bytes);
                        out.flush();
                    }
                    ContentValues publish = new ContentValues();
                    publish.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    resolver.update(itemUri, publish, null, null);
                    shareUri = itemUri;
                } else {
                    File dir = new File(ctx.getCacheDir(), "backups");
                    if (!dir.exists()) dir.mkdirs();
                    File outFile = new File(dir, fileName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                    shareUri = FileProvider.getUriForFile(
                            ctx,
                            ctx.getPackageName() + ".fileprovider",
                            outFile
                    );
                }

                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType("application/json");
                shareIntent.putExtra(Intent.EXTRA_STREAM, shareUri);
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                Intent chooser = Intent.createChooser(shareIntent, "Save or share backup");
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(chooser);

                JSObject ret = new JSObject();
                ret.put("contentUri", shareUri.toString());
                ret.put("displayName", fileName);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Backup export failed: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        try {
            Context ctx = getContext();
            PackageInfo info = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            long code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? info.getLongVersionCode()
                    : info.versionCode;
            JSObject ret = new JSObject();
            ret.put("versionCode", code);
            ret.put("versionName", info.versionName != null ? info.versionName : "1.0.0");
            call.resolve(ret);
        } catch (PackageManager.NameNotFoundException e) {
            call.reject("Unable to read app version");
        }
    }

    @PluginMethod
    public void downloadVerifyAndInstallApk(PluginCall call) {
        String apkUrl = call.getString("apkUrl");
        String expectedSha256 = call.getString("expectedSha256");
        String versionName = call.getString("versionName", "latest");

        if (apkUrl == null || !apkUrl.startsWith("https://")) {
            call.reject("APK URL must use HTTPS");
            return;
        }
        if (expectedSha256 == null || expectedSha256.trim().length() != 64) {
            call.reject("Valid 64-character SHA-256 checksum is required");
            return;
        }

        final String normalizedExpected = expectedSha256.trim().toLowerCase();

        new Thread(() -> {
            File outFile = null;
            try {
                Context ctx = getContext();
                File dir = new File(ctx.getCacheDir(), "updates");
                if (!dir.exists()) dir.mkdirs();
                String safeVer = versionName.replaceAll("[^0-9A-Za-z._-]", "");
                outFile = new File(dir, "living-quran-" + safeVer + ".apk");

                HttpURLConnection conn = (HttpURLConnection) new URL(apkUrl).openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                conn.connect();

                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) {
                    call.reject("Update download failed (HTTP " + code + ")");
                    return;
                }

                long totalBytes = conn.getContentLengthLong();
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                long receivedBytes = 0;
                int lastReportedPct = -1;

                try (InputStream in = conn.getInputStream();
                     FileOutputStream fos = new FileOutputStream(outFile)) {
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        fos.write(buffer, 0, read);
                        digest.update(buffer, 0, read);
                        receivedBytes += read;
                        int pct = totalBytes > 0
                                ? (int) Math.min(99, (receivedBytes * 100L) / totalBytes)
                                : 50;
                        if (pct != lastReportedPct) {
                            lastReportedPct = pct;
                            JSObject prog = new JSObject();
                            prog.put("percent", pct);
                            prog.put("receivedBytes", receivedBytes);
                            prog.put("totalBytes", totalBytes);
                            notifyListeners("apkDownloadProgress", prog);
                        }
                    }
                    fos.flush();
                } finally {
                    conn.disconnect();
                }

                byte[] hashBytes = digest.digest();
                StringBuilder hex = new StringBuilder(64);
                for (byte b : hashBytes) {
                    hex.append(String.format("%02x", b));
                }
                String actualSha256 = hex.toString();

                if (!actualSha256.equals(normalizedExpected)) {
                    outFile.delete();
                    call.reject("Checksum mismatch — update aborted for safety.");
                    return;
                }

                Uri apkUri = FileProvider.getUriForFile(
                        ctx,
                        ctx.getPackageName() + ".fileprovider",
                        outFile
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(installIntent);

                JSObject ret = new JSObject();
                ret.put("installed", true);
                ret.put("sha256", actualSha256);
                call.resolve(ret);
            } catch (Exception e) {
                if (outFile != null && outFile.exists()) {
                    outFile.delete();
                }
                call.reject("Update failed: " + e.getMessage());
            }
        }).start();
    }
}
