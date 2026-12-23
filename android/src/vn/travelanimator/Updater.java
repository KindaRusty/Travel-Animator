package vn.travelanimator;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;
import android.util.Base64;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Finds, downloads and checks new versions of the app. The rules are those of desktop/update.cpp:
 * HTTPS from this project's GitHub releases only; update-android.txt signed with the owner's key; exact size
 * and SHA-256; a higher version only. Android itself then refuses an APK signed with another key than the
 * installed one, and asks the person before installing.
 */
final class Updater {
    interface Listener {
        /** Called on any thread with one message for the page. */
        void news(JSONObject message);
    }

    private static final class Update {
        String version;
        String file;
        String sha256;
        long size;
    }

    private static final class Refused extends IOException {
        Refused(String why) {
            super(why);
        }
    }

    private static final String TAG = "TravelAnimator";
    private static final long MAX_SIZE = 300L << 20;
    /** The updater that waits for the answer of Android's installer. */
    private static volatile Updater waiting;

    private final Context context;
    private final Listener listener;
    private final AtomicBoolean working = new AtomicBoolean();
    private volatile boolean cancelled;
    /** A complete and checked install session, or -1. */
    private int session = -1;

    Updater(Context context, Listener listener) {
        this.context = context;
        this.listener = listener;
    }

    void hello() {
        say("hello", null, "version", Config.VERSION);
    }

    void check() {
        inBackground(() -> {
            try {
                Update u = find();
                if (u == null) say("update", "none");
                else say("update", "found", "version", u.version, "size", u.size);
            } catch (IOException | GeneralSecurityException | RuntimeException e) {
                Log.w(TAG, "update check: " + e);
                say("update", "offline");
            }
        });
    }

    void download() {
        cancelled = false;
        inBackground(() -> {
            try {
                Update u = find();
                if (u == null) throw new Refused("nothing newer");
                fetch(u);
                say("update", "ready");
            } catch (IOException | GeneralSecurityException | RuntimeException e) {
                Log.w(TAG, "update download: " + e);
                say("update", cancelled ? "cancelled" : "failed");
            }
        });
    }

    void cancel() {
        cancelled = true;
    }

    /** Hands the checked APK to Android, which asks the person and replaces the app. */
    synchronized void install() {
        if (session < 0) return;
        waiting = this;
        Intent answer = new Intent(context, InstallResult.class);
        // Android writes its answer into the intent, so it must be changeable; it names our own class only.
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
        try (PackageInstaller.Session s = installer().openSession(session)) {
            s.commit(PendingIntent.getBroadcast(context, session, answer, flags).getIntentSender());
        } catch (IOException | RuntimeException e) {
            Log.w(TAG, "install", e);
            say("update", "failed");
        }
        session = -1;
    }

    /** Called by InstallResult. A successful update never gets here: Android has already ended the app. */
    static void answered(Context context, Intent intent) {
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        Updater u = waiting;
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent ask = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (ask != null) context.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } else if (u != null && status != PackageInstaller.STATUS_SUCCESS) {
            Log.w(TAG, "install: " + intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
            u.say("update", status == PackageInstaller.STATUS_FAILURE_ABORTED ? "cancelled" : "failed");
        }
    }

    /** Removes what an interrupted download left behind. */
    void forgetDownloads() {
        for (PackageInstaller.SessionInfo s : installer().getMySessions())
            try {
                installer().abandonSession(s.getSessionId());
            } catch (RuntimeException e) {
                Log.w(TAG, "old session", e);
            }
    }

    private PackageInstaller installer() {
        return context.getPackageManager().getPackageInstaller();
    }

    private void inBackground(Runnable work) {
        if (!working.compareAndSet(false, true)) return;
        new Thread(() -> {
            try {
                work.run();
            } finally {
                working.set(false);
            }
        }, "updater").start();
    }

    private void say(String type, String state, Object... more) {
        try {
            JSONObject m = new JSONObject().put("type", type).put("state", state);
            for (int i = 0; i < more.length; i += 2) m.put((String) more[i], more[i + 1]);
            listener.news(m);
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    // ───────── the newest release ─────────
    /** The newest release when it is newer than this app and correctly signed; null when there is none. */
    private static Update find() throws IOException, GeneralSecurityException {
        byte[] text = small(Config.LATEST + "update-android.txt");
        byte[] sig = small(Config.LATEST + "update-android.sig");
        String s = new String(text, StandardCharsets.UTF_8);
        if (!signed(text, new String(sig, StandardCharsets.US_ASCII).trim())) throw new Refused("wrong signature");
        if (!s.startsWith("TravelAnimator android\n")) throw new Refused("not for Android");
        Update u = new Update();
        u.version = line(s, "version");
        u.file = line(s, "file");
        u.sha256 = line(s, "sha256");
        u.size = Long.parseLong(line(s, "size"));
        if (!u.file.matches("[A-Za-z0-9._-]+\\.apk") || !u.sha256.matches("[0-9a-f]{64}") || u.size <= 0
            || u.size > MAX_SIZE) throw new Refused("unusable description");
        return number(u.version) > number(Config.VERSION) ? u : null;
    }

    private static String line(String text, String name) throws Refused {
        for (String l : text.split("\n")) if (l.startsWith(name + "=")) return l.substring(name.length() + 1);
        throw new Refused("no " + name);
    }

    private static long number(String version) throws Refused {
        if (!version.matches("\\d{1,4}\\.\\d{1,4}\\.\\d{1,4}")) throw new Refused("bad version");
        long n = 0;
        for (String part : version.split("\\.")) n = n * 10000 + Integer.parseInt(part);
        return n;
    }

    /** ECDSA P-256 over SHA-256. `hex` is the plain signature, r and s of 32 bytes each. */
    private static boolean signed(byte[] text, String hex) throws GeneralSecurityException {
        if (!hex.matches("[0-9a-f]{128}")) return false;
        PublicKey key = KeyFactory.getInstance("EC")
            .generatePublic(new X509EncodedKeySpec(Base64.decode(Config.KEY, Base64.DEFAULT)));
        byte[] r = new java.math.BigInteger(hex.substring(0, 64), 16).toByteArray();
        byte[] s = new java.math.BigInteger(hex.substring(64), 16).toByteArray();
        // Java wants the two numbers in ASN.1: a sequence of two integers.
        ByteArrayOutputStream der = new ByteArrayOutputStream();
        der.write(0x30);
        der.write(4 + r.length + s.length);
        for (byte[] n : new byte[][] {r, s}) {
            der.write(2);
            der.write(n.length);
            der.write(n, 0, n.length);
        }
        Signature v = Signature.getInstance("SHA256withECDSA");
        v.initVerify(key);
        v.update(text);
        return v.verify(der.toByteArray());
    }

    // ───────── network ─────────
    private static boolean trusted(URL url) {
        if (!Config.TEST.isEmpty()) return url.toString().startsWith(Config.TEST);
        String host = url.getHost().toLowerCase(Locale.ROOT);
        return url.getProtocol().equals("https") && (host.equals("github.com")
            || host.equals("objects.githubusercontent.com") || host.equals("release-assets.githubusercontent.com"));
    }

    /** Opens an address, following redirects only while they stay on GitHub. */
    private static HttpURLConnection open(String address) throws IOException {
        URL url = new URL(address);
        for (int i = 0; i < 6; i++) {
            if (!trusted(url)) throw new Refused("untrusted address");
            HttpURLConnection c = (HttpURLConnection) url.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(10000);
            c.setReadTimeout(30000);
            c.setUseCaches(false);
            c.setRequestProperty("User-Agent", "TravelAnimator");
            // Without this Android unpacks the answer itself and the length is unknown.
            c.setRequestProperty("Accept-Encoding", "identity");
            int status = c.getResponseCode();
            if (status == 200) return c;
            String to = c.getHeaderField("Location");
            c.disconnect();
            if (status < 300 || status > 308 || to == null) throw new IOException("answer " + status);
            url = new URL(url, to);
        }
        throw new Refused("too many redirects");
    }

    private static byte[] small(String address) throws IOException {
        HttpURLConnection c = open(address);
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] piece = new byte[4096];
            for (int n; (n = in.read(piece)) > 0; ) {
                out.write(piece, 0, n);
                if (out.size() > 4096) throw new Refused("description too long");
            }
            return out.toByteArray();
        } finally {
            c.disconnect();
        }
    }

    /**
     * Downloads the APK straight into an install session, which only Android and this app can reach, and keeps
     * the session only when every byte is right.
     */
    private synchronized void fetch(Update u) throws IOException, GeneralSecurityException {
        forgetDownloads();
        session = -1;
        PackageInstaller.SessionParams params =
            new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(context.getPackageName());
        params.setSize(u.size);
        int id = installer().createSession(params);
        boolean good = false;
        String address = Config.FILES + "v" + u.version + "/" + u.file;
        try (PackageInstaller.Session s = installer().openSession(id)) {
            HttpURLConnection c = open(address);
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            long done = 0;
            int shown = -1;
            try (InputStream in = c.getInputStream(); OutputStream out = s.openWrite("app", 0, u.size)) {
                byte[] piece = new byte[1 << 16];
                for (int n; (n = in.read(piece)) > 0; ) {
                    if (cancelled) throw new IOException("cancelled");
                    done += n;
                    if (done > u.size) throw new Refused("too long");
                    sha.update(piece, 0, n);
                    out.write(piece, 0, n);
                    int p = (int) (done * 100 / u.size);
                    if (p != shown) say("update", "loading", "p", shown = p);
                }
                s.fsync(out);
            } finally {
                c.disconnect();
            }
            StringBuilder hex = new StringBuilder();
            for (byte b : sha.digest()) hex.append(String.format("%02x", b));
            if (done != u.size || !hex.toString().equals(u.sha256)) throw new Refused("wrong content");
            good = true;
            session = id;
        } finally {
            if (!good) installer().abandonSession(id);
        }
    }
}
