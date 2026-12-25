package vn.travelanimator;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.PointF;
import android.media.FaceDetector;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONObject;

/** Shows the studio page, which is packed in assets/www, and lends it the few things a page cannot do. */
public class MainActivity extends Activity {
    /** Reserved by Google for app content; never resolves on the internet. */
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/";
    private static final String TAG = "TravelAnimator";
    private static final int PICK = 1;
    private static final int ALLOW = 2;

    private FrameLayout root;
    private WebView web;
    private ValueCallback<Uri[]> picking;
    /** The next choice of files is for "From photos". */
    private volatile boolean wantPlaces;
    private Updater updater;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.WHITE);
        // Android 15 draws apps behind the system bars and the keyboard: keep the page clear of them.
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            return v.onApplyWindowInsets(insets);
        });
        if (Build.VERSION.SDK_INT < 30) root.setFitsSystemWindows(true);
        setContentView(root);
        ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                return answer(request);
            }
        });
        // The page itself never uses the network; only Updater does.
        ServiceWorkerController.getInstance().getServiceWorkerWebSettings().setBlockNetworkLoads(true);
        updater = new Updater(getApplicationContext(), this::tell);
        updater.forgetDownloads();
        openPage();
    }

    /** Passes a message of the updater to the page. */
    private void tell(JSONObject message) {
        runOnUiThread(() -> web.evaluateJavascript("window.fromApp && fromApp(" + message + ")", null));
    }

    private void openPage() {
        web = new WebView(this);
        root.removeAllViews();
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        boolean debug = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        WebView.setWebContentsDebuggingEnabled(debug);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setBlockNetworkLoads(true);
        s.setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "TA");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                return answer(request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                if (HOST.equals(request.getUrl().getHost())) return false;
                open(new Intent(Intent.ACTION_VIEW, request.getUrl()));
                return true;
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                // Out of memory: start the page again; projects are saved as they are edited.
                Log.w(TAG, "page process ended, crashed: " + detail.didCrash());
                root.removeAllViews();
                v.destroy();
                openPage();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams params) {
                if (picking != null) picking.onReceiveValue(null);
                picking = done;
                List<String> types = new ArrayList<>();
                for (String t : params.getAcceptTypes())
                    for (String one : t.split(",")) {
                        String m = one.trim();
                        if (m.startsWith(".")) m = MimeTypeMap.getSingleton().getMimeTypeFromExtension(m.substring(1));
                        if (m != null && !m.isEmpty() && !types.contains(m)) types.add(m);
                    }
                // Newer Androids answer GET_CONTENT with a photo picker that removes the place from photos.
                Intent pick = new Intent(wantPlaces ? Intent.ACTION_OPEN_DOCUMENT : Intent.ACTION_GET_CONTENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(types.size() == 1 ? types.get(0) : "*/*")
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                wantPlaces = false;
                if (types.size() > 1) pick.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
                try {
                    startActivityForResult(pick, PICK);
                } catch (RuntimeException e) {
                    picking = null;
                    return false;
                }
                return true;
            }

            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR)
                    Log.e(TAG, m.message() + " " + m.sourceId() + ":" + m.lineNumber());
                return true;
            }
        });
        web.loadUrl(START);
    }

    /** Files of the page come from assets/www; nothing is ever fetched from the internet. */
    private WebResourceResponse answer(WebResourceRequest request) {
        Uri url = request.getUrl();
        String scheme = url.getScheme();
        if (!"https".equals(scheme) && !"http".equals(scheme)) return null;
        String path = url.getPath();
        if (HOST.equals(url.getHost()) && path != null && !path.contains("..")) {
            if (path.equals("/")) path = "/index.html";
            try {
                Map<String, String> headers = new HashMap<>();
                headers.put("Cache-Control", "no-cache");
                return new WebResourceResponse(
                    mime(path), null, 200, "OK", headers, getAssets().open("www" + path));
            } catch (IOException e) {
                Log.w(TAG, "missing " + path);
            }
        }
        return new WebResourceResponse(
            "text/plain", "utf-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    private static String mime(String path) {
        switch (path.substring(path.lastIndexOf('.') + 1)) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "svg": return "image/svg+xml";
            case "webp": return "image/webp";
            case "woff2": return "font/woff2";
            case "ogg": return "audio/ogg";
            default: return "application/octet-stream";
        }
    }

    private void open(Intent intent) {
        try {
            startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (RuntimeException e) {
            Log.w(TAG, "nothing can open " + intent);
        }
    }

    /**
     * Installs a downloaded update. Android first wants this app to be allowed to install anything at all: its
     * settings are opened here, because its own installer gives up when the person returns from them.
     */
    private void installUpdate() {
        if (getPackageManager().canRequestPackageInstalls()) {
            updater.install();
            return;
        }
        try {
            startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getPackageName())), ALLOW);
        } catch (RuntimeException e) {
            updater.install();
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == ALLOW && getPackageManager().canRequestPackageInstalls()) updater.install();
        if (request != PICK || picking == null) return;
        List<Uri> files = new ArrayList<>();
        if (result == RESULT_OK && data != null) {
            ClipData many = data.getClipData();
            if (many != null) for (int i = 0; i < many.getItemCount(); i++) files.add(many.getItemAt(i).getUri());
            else if (data.getData() != null) files.add(data.getData());
        }
        picking.onReceiveValue(files.isEmpty() ? null : files.toArray(new Uri[0]));
        picking = null;
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.goBack ? goBack() : false", used -> {
            if (!"true".equals(used)) moveTaskToBack(true);
        });
    }

    /** Called from web/local/ and web/app.js as window.TA. */
    private final class Bridge {
        private final Map<String, OutputStream> writing = new ConcurrentHashMap<>();
        private volatile String lastSaved;

        @JavascriptInterface
        public void keepAwake(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        /** The page is about to ask for photos and needs to know where they were taken. */
        @JavascriptInterface
        public void wantPlaces() {
            wantPlaces = true;
        }

        /** Colors behind the system bars follow the look of the page. */
        @JavascriptInterface
        public void tone(boolean dark) {
            runOnUiThread(() -> {
                int color = dark ? 0xFF1D1D20 : Color.WHITE;
                root.setBackgroundColor(color);
                getWindow().setStatusBarColor(color);
                getWindow().setNavigationBarColor(color);
                int light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                View v = getWindow().getDecorView();
                int now = v.getSystemUiVisibility();
                v.setSystemUiVisibility(dark ? now & ~light : now | light);
            });
        }

        /** Words of the update card in web/app.js; the answers arrive in window.fromApp. */
        @JavascriptInterface
        public void update(String word) {
            switch (word) {
                case "hello": updater.hello(); break;
                case "check": updater.check(); break;
                case "update": updater.download(); break;
                case "cancel": updater.cancel(); break;
                case "install": runOnUiThread(MainActivity.this::installUpdate); break;
                default: Log.w(TAG, "unknown word " + word);
            }
        }

        private Encoder encoder;

        /** Encoder calls: "" or data on success, null when something failed. See Encoder. */
        @JavascriptInterface
        public synchronized String encodeStart(int width, int height, int fps, int bitrate) {
            encodeStop();
            try {
                encoder = new Encoder(width, height, fps, bitrate);
                return "";
            } catch (IOException | RuntimeException e) {
                Log.e(TAG, "encodeStart", e);
                return null;
            }
        }

        @JavascriptInterface
        public synchronized String encodeFrame(String jpeg) {
            try {
                return encoder.add(jpeg);
            } catch (RuntimeException e) {
                Log.e(TAG, "encodeFrame", e);
                return null;
            }
        }

        @JavascriptInterface
        public synchronized String encodeEnd() {
            try {
                String rest = encoder.finish();
                encoder = null;
                return rest;
            } catch (RuntimeException e) {
                Log.e(TAG, "encodeEnd", e);
                return null;
            }
        }

        @JavascriptInterface
        public synchronized void encodeStop() {
            if (encoder != null) encoder.close();
            encoder = null;
        }

        /**
         * Starts a new file in the folder "Travel Animator" of Movies, Pictures or Download, by its type; returns
         * its key, or "" when that failed.
         */
        @JavascriptInterface
        public String saveStart(String name, String type) {
            boolean video = type.startsWith("video/"), picture = type.startsWith("image/");
            Uri where = video ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                : picture ? MediaStore.Images.Media.EXTERNAL_CONTENT_URI
                : MediaStore.Downloads.EXTERNAL_CONTENT_URI;
            String folder = video ? Environment.DIRECTORY_MOVIES
                : picture ? Environment.DIRECTORY_PICTURES
                : Environment.DIRECTORY_DOWNLOADS;
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, type);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, folder + "/Travel Animator");
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            try {
                Uri uri = getContentResolver().insert(where, v);
                writing.put(uri.toString(), getContentResolver().openOutputStream(uri));
                return uri.toString();
            } catch (IOException | RuntimeException e) {
                Log.e(TAG, "saveStart", e);
                return "";
            }
        }

        @JavascriptInterface
        public boolean saveChunk(String key, String base64) {
            try {
                writing.get(key).write(Base64.decode(base64, Base64.DEFAULT));
                return true;
            } catch (IOException | RuntimeException e) {
                Log.e(TAG, "saveChunk", e);
                OutputStream out = writing.remove(key);
                try {
                    if (out != null) out.close();
                    getContentResolver().delete(Uri.parse(key), null, null);
                } catch (IOException | RuntimeException ignored) {
                    // The unfinished file stays hidden and Android removes it later.
                }
                return false;
            }
        }

        @JavascriptInterface
        public boolean saveEnd(String key) {
            try {
                writing.remove(key).close();
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                lastSaved = getContentResolver().update(Uri.parse(key), v, null, null) == 1 ? key : null;
                return lastSaved != null;
            } catch (IOException | RuntimeException e) {
                Log.e(TAG, "saveEnd", e);
                return false;
            }
        }

        /** Opens Android's share menu with a finished video; false when it is no longer in the gallery. */
        @JavascriptInterface
        public boolean share(String name) {
            Uri uri = savedVideo(MediaStore.Video.Media.DISPLAY_NAME + " = ?", name);
            if (uri == null) return false;
            offer(uri, name, "video/mp4");
            return true;
        }

        /** Opens Android's share menu with a picture that saveEnd() has just finished; `key` is that of saveStart(). */
        @JavascriptInterface
        public boolean shareSaved(String key, String name) {
            if (!key.equals(lastSaved)) return false; // Nothing else can be handed out by the page.
            offer(Uri.parse(key), name, "image/jpeg");
            return true;
        }

        private void offer(Uri uri, String name, String type) {
            Intent send = new Intent(Intent.ACTION_SEND)
                .setType(type)
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(name, uri)); // Lets the menu itself read the picture.
            open(Intent.createChooser(send, null));
        }

        /** Shows the newest finished video. */
        @JavascriptInterface
        public void openVideos() {
            Uri uri = savedVideo(null, null);
            if (uri != null)
                open(new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "video/mp4")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        }

        /** The newest video this app saved, or the newest that also fits a condition; null when there is none. */
        private Uri savedVideo(String condition, String value) {
            String where = MediaStore.Video.Media.RELATIVE_PATH + " LIKE ?";
            String folder = Environment.DIRECTORY_MOVIES + "/Travel Animator%";
            String[] args = condition == null ? new String[] {folder} : new String[] {folder, value};
            if (condition != null) where += " AND " + condition;
            try (android.database.Cursor c = getContentResolver().query(MediaStore.Video.Media.EXTERNAL_CONTENT_URI,
                    new String[] {MediaStore.Video.Media._ID}, where, args,
                    MediaStore.Video.Media.DATE_ADDED + " DESC")) {
                if (c == null || !c.moveToFirst()) return null;
                return Uri.withAppendedPath(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, c.getString(0));
            } catch (RuntimeException e) {
                Log.w(TAG, "savedVideo", e);
                return null;
            }
        }

        /**
         * Faces in an upright JPEG, found by the detector that is part of Android: "[[left, top, right, bottom], ...]"
         * as fractions, or null when it does not work here. It tells nobody apart and keeps nothing.
         */
        @JavascriptInterface
        public String faces(String jpeg) {
            try {
                byte[] data = Base64.decode(jpeg, Base64.DEFAULT);
                BitmapFactory.Options how = new BitmapFactory.Options();
                how.inPreferredConfig = Bitmap.Config.RGB_565; // The only kind the detector takes,
                Bitmap picture = BitmapFactory.decodeByteArray(data, 0, data.length, how);
                int w = picture.getWidth() & ~1, h = picture.getHeight(); // and only with an even width.
                Bitmap even = Bitmap.createBitmap(picture, 0, 0, w, h);
                if (even.getConfig() != Bitmap.Config.RGB_565) even = even.copy(Bitmap.Config.RGB_565, false);
                FaceDetector.Face[] found = new FaceDetector.Face[24];
                int n = new FaceDetector(w, h, found.length).findFaces(even, found);
                StringBuilder out = new StringBuilder("[");
                PointF middle = new PointF();
                for (int i = 0; i < n; i++) {
                    if (found[i].confidence() < 0.4f) continue;
                    found[i].getMidPoint(middle); // Between the eyes: a face reaches further down than up.
                    float eyes = found[i].eyesDistance();
                    if (out.length() > 1) out.append(',');
                    out.append('[').append(part(middle.x - 1.1f * eyes, w)).append(',').append(part(middle.y - eyes, h))
                        .append(',').append(part(middle.x + 1.1f * eyes, w)).append(',')
                        .append(part(middle.y + 1.7f * eyes, h)).append(']');
                }
                return out.append(']').toString();
            } catch (RuntimeException e) {
                Log.e(TAG, "faces", e);
                return null;
            }
        }

        private String part(float at, int whole) {
            return String.format(Locale.ROOT, "%.4f", Math.max(0, Math.min(1, at / whole)));
        }
    }
}
