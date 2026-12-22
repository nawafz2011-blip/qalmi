package com.qalami.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.text.InputType;
import android.util.Base64;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

public class MainActivity extends Activity {
    static final String APP = "https://qalami.app/";
    static final String HOME = APP + "app/home.html";
    static final String NOTE = APP + "app/note.html";
    static final int PICK = 7, IMPORT = 8;

    WebView web;
    LinearLayout bar;
    EditText address;
    TextView star;
    ProgressBar progress;
    SharedPreferences prefs;
    Library lib;
    String toolJs = "";
    volatile boolean onApp = false;
    ValueCallback<Uri[]> fileCb;
    Updater updater;
    String blobToken;
    FileOutputStream blobOut;
    File blobFile;
    String blobTitle;

    int dp(float v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    TextView barButton(LinearLayout bar, String text, String desc, View.OnClickListener l) {
        TextView b = new TextView(this);
        b.setText(text);
        b.setContentDescription(desc);
        b.setTextColor(Color.WHITE);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        b.setGravity(Gravity.CENTER);
        b.setOnClickListener(l);
        b.setBackgroundResource(android.R.drawable.list_selector_background);
        bar.addView(b, new LinearLayout.LayoutParams(dp(48), dp(48)));
        return b;
    }

    static boolean isApp(String url) {
        return url != null && url.startsWith(APP);
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        prefs = getSharedPreferences("qalami", MODE_PRIVATE);
        lib = new Library(this);
        toolJs = readAsset("app/kit.js") + "\n" + readAsset("qalami.js");
        updater = new Updater(this);
        if (saved == null) updater.check(false);
        Reminder.rearm(this);
        getWindow().setStatusBarColor(0xFF1D3FBF);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);

        bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(0xFF1D3FBF);
        bar.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        bar.setPadding(dp(4), dp(4), dp(4), dp(4));

        barButton(bar, "←", "رجوع", v -> { if (web.canGoBack()) web.goBack(); });
        barButton(bar, "⌂", "الرئيسية", v -> web.loadUrl(HOME));
        barButton(bar, "↻", "تحديث", v -> web.reload());

        address = new EditText(this);
        address.setSingleLine(true);
        address.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        address.setTextColor(0xFF14182B);
        address.setHint("رابط أو بحث");
        address.setInputType(InputType.TYPE_TEXT_VARIATION_URI | InputType.TYPE_CLASS_TEXT);
        address.setImeOptions(EditorInfo.IME_ACTION_GO);
        address.setSelectAllOnFocus(true);
        address.setPadding(dp(12), 0, dp(12), 0);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.WHITE);
        bg.setCornerRadius(dp(10));
        address.setBackground(bg);
        address.setOnEditorActionListener((v, id, ev) -> {
            if (id == EditorInfo.IME_ACTION_GO || (ev != null && ev.getKeyCode() == KeyEvent.KEYCODE_ENTER)) {
                go(address.getText().toString());
                return true;
            }
            return false;
        });
        LinearLayout.LayoutParams ap = new LinearLayout.LayoutParams(0, dp(42), 1f);
        ap.setMargins(dp(6), 0, dp(6), 0);
        bar.addView(address, ap);

        star = barButton(bar, "☆", "حفظ الموقع", v -> toggleBookmark());
        barButton(bar, "✎", "إظهار أو إخفاء الأقلام",
                v -> web.evaluateJavascript("window.__qlm?window.__qlm.toggle():0", null));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setProgressTintList(android.content.res.ColorStateList.valueOf(0xFFFFE14D));

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.addJavascriptInterface(new Bridge(), "QalamiApp");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                onApp = isApp(url);
                showUrl(url);
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                showUrl(url);
                if (url.startsWith("http") && !isApp(url)) v.evaluateJavascript(toolJs, null);
                if (url.startsWith("http") && !HOME.equals(url) && !url.contains("?get=") && !url.contains("?v=")) prefs.edit().putString("last", url).apply();
                else if (HOME.equals(url)) prefs.edit().remove("last").apply();
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                String sc = req.getUrl().getScheme();
                if ("http".equals(sc) || "https".equals(sc)) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, req.getUrl())); } catch (Exception e) { }
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (!"qalami.app".equals(u.getHost())) return null;
                return serve(u.getPath() == null ? "/" : u.getPath());
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView v, int p) {
                progress.setProgress(p);
                progress.setVisibility(p >= 100 ? View.INVISIBLE : View.VISIBLE);
            }

            // the notebook's camera (to put a photo of the board in your notes)
            @Override
            public void onPermissionRequest(android.webkit.PermissionRequest r) {
                runOnUiThread(() -> {
                    boolean cam = false, mic = false;
                    for (String x : r.getResources()) {
                        if (android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x)) cam = true;
                        if (android.webkit.PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)) mic = true;
                    }
                    if ((!cam && !mic) || !String.valueOf(r.getOrigin()).startsWith("https://qalami.app")) { r.deny(); return; }
                    String perm = cam ? android.Manifest.permission.CAMERA : android.Manifest.permission.RECORD_AUDIO;
                    camRes = cam ? android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE : android.webkit.PermissionRequest.RESOURCE_AUDIO_CAPTURE;
                    if (checkSelfPermission(perm) == android.content.pm.PackageManager.PERMISSION_GRANTED) r.grant(new String[]{ camRes });
                    else { camReq = r; requestPermissions(new String[]{ perm }, 77); }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                try {
                    startActivityForResult(params.createIntent(), PICK);
                } catch (Exception e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }
        });

        web.setDownloadListener((url, ua, disp, mime, len) -> {
            String name = URLUtil.guessFileName(url, disp, mime);
            boolean pdf = (mime != null && mime.contains("pdf")) || name.toLowerCase().endsWith(".pdf")
                    || url.toLowerCase().split("\\?")[0].endsWith(".pdf");
            if (url.startsWith("blob:")) {
                if (pdf || mime == null || mime.isEmpty() || mime.contains("octet")) { grabBlob(url, name); return; }
            }
            if (pdf && url.startsWith("http")) { downloadPdf(url, ua, name); return; }
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
            catch (Exception e) { toast("ما قدرت أفتح الملف"); }
        });

        root.addView(bar, new LinearLayout.LayoutParams(-1, -2));
        root.addView(progress, new LinearLayout.LayoutParams(-1, dp(3)));
        root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1f));
        setContentView(root);

        Uri data = getIntent() != null ? getIntent().getData() : null;
        if (saved != null) web.restoreState(saved);
        else if (data != null) openIncoming(data);
        else web.loadUrl(prefs.getString("last", HOME));
    }

    // ---------- the local app pages (https://qalami.app/...) ----------

    WebResourceResponse serve(String path) {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        // lets the built-in AI use several CPU cores (needs a "cross-origin isolated" page)
        h.put("Cross-Origin-Opener-Policy", "same-origin");
        h.put("Cross-Origin-Embedder-Policy", "require-corp");
        h.put("Cross-Origin-Resource-Policy", "same-origin");
        try {
            if (path.startsWith("/app/") && !path.contains("..")) {
                String a = "app/" + path.substring(5);
                return new WebResourceResponse(mime(a), mime(a).startsWith("text") || a.endsWith(".js") ? "utf-8" : null,
                        200, "OK", h, getAssets().open(a));
            }
            String[] parts = path.split("/");
            if (parts.length == 4 && parts[1].equals("doc") && parts[3].matches("rec-[0-9]{1,15}\\.webm")) {
                File f = new File(lib.dir(parts[2]), parts[3]);
                if (f.exists()) { h.put("Content-Length", String.valueOf(f.length())); return new WebResourceResponse("audio/webm", null, 200, "OK", h, new FileInputStream(f)); }
            }
            if (parts.length == 4 && parts[1].equals("doc") && parts[3].equals("doc.pdf")) {
                File f = lib.pdf(parts[2]);
                if (f.exists()) {
                    h.put("Content-Length", String.valueOf(f.length()));
                    return new WebResourceResponse("application/pdf", null, 200, "OK", h, new FileInputStream(f));
                }
            }
        } catch (Exception ignored) { }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
    }

    static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".wasm")) return "application/wasm";
        if (p.endsWith(".jpg")) return "image/jpeg";
        return "application/octet-stream";
    }

    void openDoc(String id) {
        lib.update(id, "opened", System.currentTimeMillis());
        web.loadUrl(NOTE + "?id=" + id);
    }

    // ---------- getting PDFs into the library ----------

    void openIncoming(Uri data) {
        String sc = data.getScheme();
        if ("content".equals(sc) || "file".equals(sc)) importUri(data);
        else web.loadUrl(data.toString());
    }

    AlertDialog progressDialog(String text) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(20), dp(20), dp(20), dp(10));
        TextView label = new TextView(this);
        label.setText(text);
        label.setTextSize(16);
        ProgressBar pb = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        pb.setIndeterminate(true);
        box.addView(label);
        box.addView(pb);
        return new AlertDialog.Builder(this).setView(box).setCancelable(false).show();
    }

    static String cleanTitle(String name) {
        String t = name == null ? "" : name;
        try { t = java.net.URLDecoder.decode(t, "UTF-8"); } catch (Exception ignored) { }
        t = t.replaceAll("(?i)\\.pdf$", "").replace('_', ' ').trim();
        return t.isEmpty() || t.equalsIgnoreCase("downloadfile") ? "كتاب" : t;
    }

    static boolean isPdf(File f) {
        try (InputStream in = new FileInputStream(f)) {
            byte[] b = new byte[1024];
            int n = in.read(b);
            return n > 4 && new String(b, 0, n, "ISO-8859-1").contains("%PDF");
        } catch (Exception e) {
            return false;
        }
    }

    /** Moves a downloaded PDF into the library and opens it. Runs on a worker thread. */
    void addPdf(File tmp, String title) {
        if (!isPdf(tmp)) { tmp.delete(); toast("الملف اللي نزل مو PDF"); return; }
        String id = lib.add("pdf", title, "");
        File dest = lib.pdf(id);
        if (!tmp.renameTo(dest)) {
            try (InputStream in = new FileInputStream(tmp); OutputStream out = new FileOutputStream(dest)) { copy(in, out); }
            catch (Exception e) { lib.remove(id); toast("ما قدرت أحفظ الكتاب"); return; }
            tmp.delete();
        }
        runOnUiThread(() -> { toast("انحفظ «" + title + "» في ملاحظاتي"); openDoc(id); });
    }

    static void copy(InputStream in, OutputStream out) throws Exception {
        byte[] buf = new byte[1 << 16];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
    }

    void downloadPdf(String url, String ua, String name) {
        AlertDialog dlg = progressDialog("جاري تنزيل الكتاب…");
        String referer = web.getUrl();
        new Thread(() -> {
            File tmp = new File(getCacheDir(), "dl-" + UUID.randomUUID() + ".pdf");
            try {
                String u = url;
                HttpURLConnection c = null;
                for (int hop = 0; hop < 6; hop++) {
                    c = (HttpURLConnection) new URL(u).openConnection();
                    c.setInstanceFollowRedirects(false);
                    c.setConnectTimeout(20000);
                    c.setReadTimeout(60000);
                    if (ua != null) c.setRequestProperty("User-Agent", ua);
                    if (referer != null && referer.startsWith("http")) c.setRequestProperty("Referer", referer);
                    String cookie = CookieManager.getInstance().getCookie(u);
                    if (cookie != null) c.setRequestProperty("Cookie", cookie);
                    int code = c.getResponseCode();
                    if (code >= 300 && code < 400 && c.getHeaderField("Location") != null) {
                        u = new URL(new URL(u), c.getHeaderField("Location")).toString();
                        c.disconnect();
                        continue;
                    }
                    if (code != 200) throw new Exception("HTTP " + code);
                    break;
                }
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(tmp)) { copy(in, out); }
                addPdf(tmp, cleanTitle(name));
            } catch (Exception e) {
                tmp.delete();
                toast("ما قدرت أنزّل الكتاب: " + e.getMessage());
            } finally {
                runOnUiThread(() -> { try { dlg.dismiss(); } catch (Exception ignored) { } });
            }
        }, "pdf-download").start();
    }

    /** Some sites hand out blob: URLs, which only the page itself can read: it streams the bytes to us in chunks. */
    void grabBlob(String url, String name) {
        blobToken = UUID.randomUUID().toString();
        blobTitle = cleanTitle(name);
        try {
            blobFile = new File(getCacheDir(), "blob-" + blobToken + ".pdf");
            blobOut = new FileOutputStream(blobFile);
        } catch (Exception e) { toast("ما قدرت أنزّل الملف"); return; }
        toast("جاري حفظ الكتاب…");
        String js = "(async function(){var t=" + JSONObject.quote(blobToken) + ";try{var b=await (await fetch(" + JSONObject.quote(url) + ")).blob();"
                + "var buf=new Uint8Array(await b.arrayBuffer()),C=393216;for(var i=0;i<buf.length;i+=C){var s='',p=buf.subarray(i,i+C);"
                + "for(var j=0;j<p.length;j+=8192)s+=String.fromCharCode.apply(null,p.subarray(j,j+8192));QalamiApp.blobPart(t,btoa(s),false)}"
                + "QalamiApp.blobPart(t,'',true)}catch(e){QalamiApp.blobPart(t,'',true)}})()";
        web.evaluateJavascript(js, null);
    }

    void importUri(Uri uri) {
        AlertDialog dlg = progressDialog("جاري إضافة الملف…");
        new Thread(() -> {
            String name = "كتاب";
            try (Cursor cur = getContentResolver().query(uri, null, null, null, null)) {
                if (cur != null && cur.moveToFirst()) {
                    int i = cur.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (i >= 0) name = cur.getString(i);
                }
            } catch (Exception ignored) { }
            File tmp = new File(getCacheDir(), "import-" + UUID.randomUUID() + ".pdf");
            try (InputStream in = getContentResolver().openInputStream(uri); OutputStream out = new FileOutputStream(tmp)) {
                copy(in, out);
                addPdf(tmp, cleanTitle(name));
            } catch (Exception e) {
                tmp.delete();
                toast("ما قدرت أفتح الملف");
            } finally {
                runOnUiThread(() -> { try { dlg.dismiss(); } catch (Exception ignored) { } });
            }
        }, "pdf-import").start();
    }

    // ---------- activity plumbing ----------

    @Override
    protected void onResume() {
        super.onResume();
        if (updater != null) updater.resume();
        FloatPen.inApp(true);
        if (floatAsked) { floatAsked = false; if (FloatPen.allowed(this)) { FloatPen.start(this); toast("القلم العائم شغّال ✓ اطلع من التطبيق وتلقاه"); } }
    }

    @Override
    protected void onPause() {
        super.onPause();
        FloatPen.inApp(false);
        if (web != null) web.evaluateJavascript("window.qalamiFlush&&window.qalamiFlush()", null);
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (i.getData() != null) openIncoming(i.getData());
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    // ---------- fingerprint lock for private notebooks ----------
    boolean floatAsked;
    String ttsLang = "ar";

    // ---------- focus mode: pin the app to the screen and silence notifications (if allowed) ----------
    String focus(boolean on) {
        final boolean[] dnd = { false };
        java.util.concurrent.CountDownLatch done = new java.util.concurrent.CountDownLatch(1);
        runOnUiThread(() -> {
            try {
                android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                boolean can = nm != null && nm.isNotificationPolicyAccessGranted();
                if (on) {
                    try { startLockTask(); } catch (Exception ignored) { }
                    if (can) {
                        if (!prefs.contains("dnd_before")) prefs.edit().putInt("dnd_before", nm.getCurrentInterruptionFilter()).apply();
                        nm.setInterruptionFilter(android.app.NotificationManager.INTERRUPTION_FILTER_PRIORITY);
                        dnd[0] = true;
                    }
                } else {
                    try { stopLockTask(); } catch (Exception ignored) { }
                    if (can && prefs.contains("dnd_before")) {
                        nm.setInterruptionFilter(prefs.getInt("dnd_before", android.app.NotificationManager.INTERRUPTION_FILTER_ALL));
                        prefs.edit().remove("dnd_before").apply();
                    }
                }
            } catch (Exception ignored) { }
            done.countDown();
        });
        try { done.await(2, java.util.concurrent.TimeUnit.SECONDS); } catch (InterruptedException ignored) { }
        return dnd[0] ? "ok" : "perm";
    }
    final Cast cast = new Cast();
    Sync sync;
    Sync sync() { if (sync == null) sync = new Sync(lib, getCacheDir(), js -> runOnUiThread(() -> web.evaluateJavascript("window.qSync&&window.qSync(" + js + ")", null))); return sync; }

    // ---------- backup: everything (books, notebooks, recordings, settings) in one file ----------
    static final int RESTORE = 92;

    void backupEvent(String js) { runOnUiThread(() -> web.evaluateJavascript("window.qBackup&&window.qBackup(" + js + ")", null)); }

    void zipDir(java.util.zip.ZipOutputStream z, File dir, String path, byte[] buf) throws Exception {
        File[] fs = dir.listFiles(); if (fs == null) return;
        for (File f : fs) {
            String p = path + "/" + f.getName();
            if (f.isDirectory()) { zipDir(z, f, p, buf); continue; }
            if (f.getName().endsWith(".tmp")) continue;
            z.putNextEntry(new java.util.zip.ZipEntry(p));
            try (InputStream in = new FileInputStream(f)) { int n; while ((n = in.read(buf)) > 0) z.write(buf, 0, n); }
            z.closeEntry();
        }
    }

    void makeBackup(String local) {
        String day = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(new java.util.Date());
        String name = "قلمي نسخة احتياطية " + day + ".zip";
        File tmp = new File(getCacheDir(), "backup.zip");
        try {
            backupEvent("'busy'");
            byte[] buf = new byte[1 << 16];
            try (java.util.zip.ZipOutputStream z = new java.util.zip.ZipOutputStream(new java.io.BufferedOutputStream(new FileOutputStream(tmp), 1 << 16))) {
                z.setLevel(1);
                z.putNextEntry(new java.util.zip.ZipEntry("qalami.txt"));
                z.write(("Qalami backup " + day + "\n").getBytes("UTF-8")); z.closeEntry();
                z.putNextEntry(new java.util.zip.ZipEntry("library.json"));
                z.write(lib.all().toString().getBytes("UTF-8")); z.closeEntry();
                z.putNextEntry(new java.util.zip.ZipEntry("local.json"));
                z.write((local == null ? "{}" : local).getBytes("UTF-8")); z.closeEntry();
                zipDir(z, lib.root, "docs", buf);
            }
            long mb = Math.max(1, tmp.length() >> 20);
            Uri uri;
            if (android.os.Build.VERSION.SDK_INT >= 29) {
                android.content.ContentValues v = new android.content.ContentValues();
                v.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name);
                v.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, "application/zip");
                v.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS + "/قلمي");
                uri = getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) throw new Exception("insert");
                try (InputStream i = new FileInputStream(tmp); OutputStream o = getContentResolver().openOutputStream(uri)) { copy(i, o); }
                tmp.delete();
            } else {
                File out = new File(getExternalFilesDir(android.os.Environment.DIRECTORY_DOCUMENTS), name);
                try (InputStream i = new FileInputStream(tmp); OutputStream o = new FileOutputStream(out)) { copy(i, o); }
                tmp.delete();
                uri = null;
            }
            getSharedPreferences("qalami", MODE_PRIVATE).edit().putLong("lastBackup", System.currentTimeMillis()).apply();
            backupEvent("'done'," + org.json.JSONObject.quote(name) + "," + mb);
            if (uri != null) {
                final Uri u = uri;
                runOnUiThread(() -> {
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("application/zip");
                    send.putExtra(Intent.EXTRA_STREAM, u);
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    try { startActivity(Intent.createChooser(send, "احفظ نسخة ثانية في درايف أو أرسلها")); } catch (Exception ignored) { }
                });
            }
        } catch (Throwable e) {
            tmp.delete();
            backupEvent("'error'," + org.json.JSONObject.quote(e instanceof OutOfMemoryError ? "الذاكرة ما كفت" : "ما قدرت أسوي النسخة. تأكد إن فيه مساحة."));
        }
    }

    void restoreFrom(Uri uri) {
        new Thread(() -> {
            try {
                backupEvent("'rbusy'");
                String local = null, libJson = null;
                File base = lib.root.getCanonicalFile();
                byte[] buf = new byte[1 << 16];
                int files = 0;
                try (java.util.zip.ZipInputStream z = new java.util.zip.ZipInputStream(new java.io.BufferedInputStream(getContentResolver().openInputStream(uri), 1 << 16))) {
                    java.util.zip.ZipEntry e;
                    while ((e = z.getNextEntry()) != null) {
                        String n = e.getName();
                        if (e.isDirectory()) continue;
                        java.io.ByteArrayOutputStream small = null;
                        if (n.equals("library.json") || n.equals("local.json")) {
                            small = new java.io.ByteArrayOutputStream();
                            int k; while ((k = z.read(buf)) > 0) small.write(buf, 0, k);
                            if (n.equals("library.json")) libJson = small.toString("UTF-8"); else local = small.toString("UTF-8");
                            continue;
                        }
                        if (!n.startsWith("docs/")) continue;
                        // never write outside the app's own folder
                        File out = new File(lib.root, n.substring(5)).getCanonicalFile();
                        if (!out.getPath().startsWith(base.getPath() + File.separator)) continue;
                        out.getParentFile().mkdirs();
                        try (OutputStream o = new FileOutputStream(out)) { int k; while ((k = z.read(buf)) > 0) o.write(buf, 0, k); }
                        files++;
                    }
                }
                if (libJson == null) { backupEvent("'error'," + org.json.JSONObject.quote("هذا الملف مو نسخة احتياطية من قلمي")); return; }
                org.json.JSONArray from = new org.json.JSONArray(libJson), cur = lib.all();
                int added = 0;
                for (int i = 0; i < from.length(); i++) {
                    org.json.JSONObject o = from.optJSONObject(i); if (o == null) continue;
                    String id = o.optString("id");
                    if (id.isEmpty() || !new File(lib.root, id).isDirectory()) continue;
                    boolean found = false;
                    for (int j = 0; j < cur.length(); j++) if (id.equals(cur.optJSONObject(j).optString("id"))) { cur.put(j, o); found = true; break; }
                    if (!found) { cur.put(o); added++; }
                }
                lib.save(cur);
                backupEvent("'restored'," + (local == null ? "'{}'" : org.json.JSONObject.quote(local)) + "," + from.length());
            } catch (Throwable e) {
                backupEvent("'error'," + org.json.JSONObject.quote("ما قدرت أرجّع النسخة. تأكد إن الملف كامل."));
            }
        }, "restore").start();
    }
    final java.util.Set<String> unlocked = new java.util.HashSet<>();
    static final int UNLOCK = 91;
    String unlockId;

    void unlockDone(String id, boolean ok) {
        if (ok) unlocked.add(id);
        web.evaluateJavascript("window.qUnlocked&&window.qUnlocked(" + org.json.JSONObject.quote(id) + "," + ok + ")", null);
    }

    void askUnlock(String id) {
        if (unlocked.contains(id)) { unlockDone(id, true); return; }
        android.app.KeyguardManager km = (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        if (km == null || !km.isDeviceSecure()) {
            toast("حط قفل للجهاز (بصمة أو رمز) من الإعدادات عشان تقفل الدفاتر");
            unlockDone(id, true); return;
        }
        if (android.os.Build.VERSION.SDK_INT >= 28) {
            try {
                android.hardware.biometrics.BiometricPrompt.Builder b = new android.hardware.biometrics.BiometricPrompt.Builder(this)
                    .setTitle("افتح الدفتر المقفل").setSubtitle("حط إصبعك على البصمة");
                final boolean cred = android.os.Build.VERSION.SDK_INT >= 29;
                if (cred) b.setDeviceCredentialAllowed(true);
                else b.setNegativeButton("إلغاء", getMainExecutor(), (d, w) -> unlockDone(id, false));
                b.build().authenticate(new android.os.CancellationSignal(), getMainExecutor(), new android.hardware.biometrics.BiometricPrompt.AuthenticationCallback() {
                    @Override public void onAuthenticationSucceeded(android.hardware.biometrics.BiometricPrompt.AuthenticationResult r) { unlockDone(id, true); }
                    @Override public void onAuthenticationError(int code, CharSequence msg) { unlockDone(id, false); }
                });
                return;
            } catch (Exception e) { /* fall back to the lock screen below */ }
        }
        Intent i = km.createConfirmDeviceCredentialIntent("افتح الدفتر المقفل", "");
        if (i == null) { unlockDone(id, true); return; }
        unlockId = id;
        try { startActivityForResult(i, UNLOCK); } catch (Exception e) { unlockDone(id, false); }
    }

    @Override
    protected void onStop() {
        super.onStop();
        // leaving the app locks private notebooks again (sharing sheets don't count: the note stays open)
        if (!isChangingConfigurations()) unlocked.clear();
        if (tts != null) tts.stop();
    }

    // ---------- the assistant reads its answer out loud ----------
    android.speech.tts.TextToSpeech tts;
    boolean ttsReady;
    String ttsPending;
    volatile String ttsLast = "";

    void ttsEvent(String state) { if (web != null) web.evaluateJavascript("window.qTts&&window.qTts('" + state + "')", null); }

    void say(String text) {
        if (tts == null) {
            ttsPending = text;
            tts = new android.speech.tts.TextToSpeech(this, st -> runOnUiThread(() -> {
                if (st != android.speech.tts.TextToSpeech.SUCCESS) { ttsEvent("nolang"); tts = null; return; }
                int r = tts.setLanguage(new java.util.Locale("ar", "SA"));
                if (r < 0) r = tts.setLanguage(new java.util.Locale("ar"));
                ttsReady = r >= 0;
                tts.setOnUtteranceProgressListener(new android.speech.tts.UtteranceProgressListener() {
                    @Override public void onStart(String u) { runOnUiThread(() -> ttsEvent("start")); }
                    @Override public void onDone(String u) { if (u.equals(ttsLast)) runOnUiThread(() -> ttsEvent("done")); }
                    @Override public void onError(String u) { runOnUiThread(() -> ttsEvent("done")); }
                });
                String p = ttsPending; ttsPending = null;
                if (p != null) say(p);
            }));
            return;
        }
        if (!ttsReady && !"en".equals(ttsLang)) { ttsEvent("nolang"); return; }
        tts.stop();
        tts.setLanguage("en".equals(ttsLang) ? java.util.Locale.US : new java.util.Locale("ar", "SA"));
        // long answers are spoken in pieces (the engine has a length limit)
        int max = Math.max(500, android.speech.tts.TextToSpeech.getMaxSpeechInputLength() - 100), n = 0;
        String pre = "q" + System.currentTimeMillis() + "-";
        java.util.ArrayList<String> parts = new java.util.ArrayList<>();
        for (int i = 0; i < text.length(); ) {
            int e = Math.min(text.length(), i + max);
            if (e < text.length()) { int cut = Math.max(text.lastIndexOf('.', e), Math.max(text.lastIndexOf('\n', e), text.lastIndexOf('،', e))); if (cut > i + 50) e = cut + 1; }
            parts.add(text.substring(i, e));
            i = e;
        }
        ttsLast = pre + (parts.size() - 1);   // only the last piece finishing means "done"
        for (String p : parts) { tts.speak(p, n == 0 ? android.speech.tts.TextToSpeech.QUEUE_FLUSH : android.speech.tts.TextToSpeech.QUEUE_ADD, null, pre + n); n++; }
    }

    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        cast.stop();
        super.onDestroy();
    }

    private android.webkit.PermissionRequest camReq;
    private String camRes;
    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == 77 && camReq != null) {
            if (res.length > 0 && res[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) camReq.grant(new String[]{ camRes });
            else camReq.deny();
            camReq = null;
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == RESTORE) { if (res == RESULT_OK && data != null && data.getData() != null) restoreFrom(data.getData()); return; }
        if (req == UNLOCK) { if (unlockId != null) unlockDone(unlockId, res == RESULT_OK); unlockId = null; return; }
        if (req == PICK && fileCb != null) {
            fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            fileCb = null;
            return;
        }
        if (req == IMPORT) {
            if (res == RESULT_OK && data != null && data.getData() != null) importUri(data.getData());
            return;
        }
        super.onActivityResult(req, res, data);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    void showUrl(String url) {
        bar.setVisibility(isApp(url) ? View.GONE : View.VISIBLE);
        if (!address.hasFocus()) address.setText(isApp(url) ? "" : url);
        star.setText(isBookmarked(url) ? "★" : "☆");
    }

    void go(String text) {
        String t = text.trim();
        if (t.isEmpty()) return;
        String url;
        if (t.matches("(?i)^https?://.*")) url = t;
        else if (!t.contains(" ") && t.contains(".")) url = "https://" + t;
        else {
            try { url = "https://www.google.com/search?q=" + URLEncoder.encode(t, "UTF-8"); }
            catch (Exception e) { return; }
        }
        web.loadUrl(url);
        address.clearFocus();
        web.requestFocus();
        InputMethodManager im = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
        if (im != null) im.hideSoftInputFromWindow(address.getWindowToken(), 0);
    }

    JSONArray bookmarks() {
        try { return new JSONArray(prefs.getString("bookmarks", "[]")); }
        catch (Exception e) { return new JSONArray(); }
    }

    boolean isBookmarked(String url) {
        JSONArray a = bookmarks();
        for (int i = 0; i < a.length(); i++) if (url != null && url.equals(a.optJSONObject(i).optString("url"))) return true;
        return false;
    }

    void removeBookmark(String url) {
        JSONArray a = bookmarks(), b = new JSONArray();
        for (int i = 0; i < a.length(); i++) if (!url.equals(a.optJSONObject(i).optString("url"))) b.put(a.optJSONObject(i));
        prefs.edit().putString("bookmarks", b.toString()).apply();
    }

    void toggleBookmark() {
        String url = web.getUrl();
        if (url == null || !url.startsWith("http") || isApp(url)) { toast("افتح موقع أول عشان تحفظه"); return; }
        if (isBookmarked(url)) {
            removeBookmark(url);
            toast("انشال من المحفوظة");
        } else {
            try {
                JSONArray a = bookmarks();
                JSONObject o = new JSONObject();
                o.put("url", url);
                o.put("title", web.getTitle() == null ? url : web.getTitle());
                a.put(o);
                prefs.edit().putString("bookmarks", a.toString()).apply();
                toast("انحفظ في الصفحة الرئيسية");
            } catch (Exception e) { }
        }
        showUrl(url);
    }

    FileOutputStream exportOut;
    File exportFile;

    void publishExport(File f, String name) { publishExport(f, name, "pdf"); }
    void publishExport(File f, String name, String ext) {
        boolean img = !ext.equals("pdf");
        String mt = ext.equals("pdf") ? "application/pdf" : ext.equals("png") ? "image/png" : "image/jpeg";
        try {
            if (android.os.Build.VERSION.SDK_INT < 29) {
                File d = getExternalFilesDir(android.os.Environment.DIRECTORY_DOCUMENTS);
                File out = new File(d, name + "." + ext);
                try (InputStream i = new FileInputStream(f); OutputStream o = new FileOutputStream(out)) { copy(i, o); }
                toast("انحفظ في: " + out.getAbsolutePath());
                return;
            }
            android.content.ContentValues v = new android.content.ContentValues();
            v.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name + "." + ext);
            v.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mt);
            v.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, (img ? android.os.Environment.DIRECTORY_PICTURES : android.os.Environment.DIRECTORY_DOWNLOADS) + "/قلمي");
            Uri uri = getContentResolver().insert(img ? android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI : android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (uri == null) throw new Exception("insert");
            try (InputStream i = new FileInputStream(f); OutputStream o = getContentResolver().openOutputStream(uri)) { copy(i, o); }
            f.delete();
            runOnUiThread(() -> {
                toast(img ? "انحفظت في الصور / قلمي" : "انحفظ في التنزيلات / قلمي");
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType(mt);
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivity(Intent.createChooser(send, "شارك الملف")); } catch (Exception ignored) { }
            });
        } catch (Exception e) {
            toast("ما قدرت أحفظ الملف");
        }
    }

    void toast(String t) {
        runOnUiThread(() -> Toast.makeText(this, t, Toast.LENGTH_LONG).show());
    }

    String readAsset(String name) {
        try (InputStream in = getAssets().open(name)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            copy(in, out);
            return out.toString("UTF-8");
        } catch (Exception e) {
            return "";
        }
    }

    /** Called from the app's own pages only (https://qalami.app), except blobPart which needs our one-time token. */
    class Bridge {
        @JavascriptInterface public String list() { return onApp ? lib.all().toString() : "[]"; }

        @JavascriptInterface public String meta(String id) {
            if (!onApp) return "null";
            JSONObject o = lib.get(id);
            return o == null ? "null" : o.toString();
        }

        @JavascriptInterface public String createNotebook(String title, String paper) {
            if (!onApp) return "";
            String p = paper.matches("lined|grid|math|blank|dots") ? paper : "lined";
            return lib.add("notebook", title.trim().isEmpty() ? "دفتر جديد" : title.trim(), p);
        }

        @JavascriptInterface public void rename(String id, String title) { if (onApp && !title.trim().isEmpty()) lib.update(id, "title", title.trim()); }

        @JavascriptInterface public void remove(String id) { if (onApp) lib.remove(id); }

        @JavascriptInterface public void setPages(String id, int n) { if (onApp) lib.update(id, "pages", Math.max(1, Math.min(2000, n))); }

        @JavascriptInterface public void setPage(String id, int n) { if (onApp) lib.update(id, "page", n); }

        @JavascriptInterface public String loadInk(String id) { return onApp ? lib.loadInk(id) : "{}"; }

        @JavascriptInterface public boolean saveInk(String id, String json) { return onApp && lib.saveInk(id, json); }

        @JavascriptInterface public void openDoc(String id) { if (onApp) runOnUiThread(() -> MainActivity.this.openDoc(id)); }

        @JavascriptInterface public void home() { if (onApp) runOnUiThread(() -> web.loadUrl(HOME)); }

        @JavascriptInterface public void importPdf() {
            if (!onApp) return;
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("application/pdf");
                try { startActivityForResult(i, IMPORT); } catch (Exception e) { toast("ما لقيت مدير ملفات"); }
            });
        }

        @JavascriptInterface public void open(String text) { if (onApp) runOnUiThread(() -> go(text)); }

        @JavascriptInterface public String bookmarks() { return onApp ? prefs.getString("bookmarks", "[]") : "[]"; }

        @JavascriptInterface public void removeBookmark(String url) { if (onApp) MainActivity.this.removeBookmark(url); }

        @JavascriptInterface public void openMac() {
            if (onApp) runOnUiThread(() -> startActivity(new Intent(MainActivity.this, RemoteActivity.class)));
        }

        /** Pen colours and widths, shared by websites and notebooks. Any page may read or write these. */
        @JavascriptInterface public String toolPrefs() { return prefs.getString("tool_prefs", "null"); }

        @JavascriptInterface public void setToolPrefs(String json) {
            if (json != null && json.length() < 4000) prefs.edit().putString("tool_prefs", json).apply();
        }

        @JavascriptInterface public String version() { return Updater.currentName(MainActivity.this); }

        @JavascriptInterface public void checkUpdate() { if (onApp) runOnUiThread(() -> updater.check(true)); }

        @JavascriptInterface public String aiKey() { return onApp ? prefs.getString("gemini_key", "") : ""; }

        @JavascriptInterface public void setAiKey(String k) {
            if (onApp && k != null && k.length() < 200) prefs.edit().putString("gemini_key", k.trim()).apply();
        }

        @JavascriptInterface public void openExternal(String url) {
            if (!onApp || url == null || !url.startsWith("https://")) return;
            runOnUiThread(() -> { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) { } });
        }

        @JavascriptInterface public void setProp(String id, String key, String val) {
            if (!onApp || val == null || val.length() > 40) return;
            if (key.equals("paper") || key.equals("bg") || key.equals("cover") || key.equals("folder")) lib.update(id, key, val);
            // a lock can be put on any time, but only taken off right after the owner's fingerprint opened it
            if (key.equals("locked") && (val.equals("1") || unlocked.contains(id))) lib.update(id, key, val);
        }

        @JavascriptInterface public void backup(String local) { if (onApp) new Thread(() -> makeBackup(local), "backup").start(); }
        @JavascriptInterface public void restore() {
            if (!onApp) return;
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[] { "application/zip", "application/x-zip-compressed", "application/octet-stream" });
                try { startActivityForResult(i, RESTORE); } catch (Exception e) { toast("ما لقيت مدير ملفات"); }
            });
        }

        @JavascriptInterface public String syncHost(String local) { return onApp ? sync().host(local) : null; }
        @JavascriptInterface public String shareHost(String id, String local) { return onApp && lib.dir(id).isDirectory() ? sync().host(local, id) : null; }
        @JavascriptInterface public void syncJoin(String code, String local) { if (onApp) sync().join(code, local); }
        @JavascriptInterface public void syncStop() { if (onApp && sync != null) sync.stop(); }
        // show the page on a computer's browser over Wi-Fi
        @JavascriptInterface public String castStart() { if (!onApp) return null; runOnUiThread(() -> getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)); return cast.start(); }
        @JavascriptInterface public void castStop() { cast.stop(); runOnUiThread(() -> getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)); }
        @JavascriptInterface public boolean castOn() { return onApp && cast.on(); }
        @JavascriptInterface public boolean castWatched() { return cast.watched(); }
        @JavascriptInterface public void castFrame(String b64) { if (onApp && cast.on()) try { cast.frame(android.util.Base64.decode(b64, android.util.Base64.DEFAULT)); } catch (Exception e) {} }
        @JavascriptInterface public double lastBackup() { return getSharedPreferences("qalami", MODE_PRIVATE).getLong("lastBackup", 0); }
        @JavascriptInterface public boolean floatOn() { return FloatPen.on != null; }
        @JavascriptInterface public void floatPen(boolean want) {
            if (!onApp) return;
            runOnUiThread(() -> {
                if (!want) { FloatPen.stop(MainActivity.this); toast("وقّفت القلم العائم"); return; }
                if (FloatPen.allowed(MainActivity.this)) { FloatPen.start(MainActivity.this); toast("القلم العائم شغّال ✓ اطلع من التطبيق وتلقاه"); return; }
                floatAsked = true;
                toast("فعّل «عرض فوق التطبيقات» لقلمي، وارجع");
                try { startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))); }
                catch (Exception e) { try { startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION)); } catch (Exception e2) { toast("ما قدرت أفتح الإعدادات"); floatAsked = false; } }
            });
        }

        @JavascriptInterface public boolean isUnlocked(String id) { return onApp && unlocked.contains(id); }
        @JavascriptInterface public void unlock(String id) { if (onApp) runOnUiThread(() -> askUnlock(id)); }

        @JavascriptInterface public void speak(String text) { if (onApp) runOnUiThread(() -> { ttsLang = "ar"; say(text); }); }
        @JavascriptInterface public void speakLang(String text, String lang) { if (onApp) runOnUiThread(() -> { ttsLang = "en".equals(lang) ? "en" : "ar"; say(text); }); }
        @JavascriptInterface public void widget(String json) { if (onApp) Widget.save(MainActivity.this, json); }
        @JavascriptInterface public String widgetTicks() { return onApp ? Widget.takeTicks(MainActivity.this) : "[]"; }
        @JavascriptInterface public String focusOn() { return onApp ? focus(true) : ""; }
        @JavascriptInterface public void focusOff() { if (onApp) focus(false); }
        @JavascriptInterface public void focusPerm() {
            if (onApp) runOnUiThread(() -> { try { startActivity(new Intent(android.provider.Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)); } catch (Exception e) { toast("افتح الإعدادات ← الإشعارات ← عدم الإزعاج، واسمح لقلمي"); } });
        }
        @JavascriptInterface public void stopSpeak() { if (onApp) runOnUiThread(() -> { if (tts != null) tts.stop(); }); }

        @JavascriptInterface public void exportPart(String title, String b64, boolean first, boolean done) { filePart(title, "pdf", b64, first, done); }
        @JavascriptInterface public void filePart(String title, String ext, String b64, boolean first, boolean done) {
            if (!onApp || !(ext.equals("pdf") || ext.equals("jpg") || ext.equals("png"))) return;
            synchronized (MainActivity.this) {
                try {
                    if (first) {
                        if (exportOut != null) try { exportOut.close(); } catch (Exception ignored) { }
                        File dir = new File(getCacheDir(), "export");
                        dir.mkdirs();
                        exportFile = new File(dir, "out." + ext);
                        exportOut = new FileOutputStream(exportFile);
                    }
                    if (exportOut == null) return;
                    if (!b64.isEmpty()) exportOut.write(Base64.decode(b64, Base64.DEFAULT));
                    if (done) {
                        exportOut.close();
                        exportOut = null;
                        File f = exportFile;
                        String name = (title == null ? "قلمي" : title).replaceAll("[\\\\/:*?\"<>|]", "_").trim();
                        new Thread(() -> publishExport(f, name.isEmpty() ? "قلمي" : name, ext)).start();
                    }
                } catch (Exception e) {
                    exportOut = null;
                    toast("ما قدرت أصدّر الملف");
                }
            }
        }

        // voice recordings of a lesson, saved next to the document
        FileOutputStream audioOut;
        @JavascriptInterface public void audioPart(String id, String rec, String b64, boolean first, boolean done) {
            if (!onApp || rec == null || !rec.matches("[0-9]{1,15}")) return;
            synchronized (MainActivity.this) {
                try {
                    if (first) { if (audioOut != null) try { audioOut.close(); } catch (Exception ignored) { } audioOut = new FileOutputStream(new File(lib.dir(id), "rec-" + rec + ".webm")); }
                    if (audioOut == null) return;
                    if (!b64.isEmpty()) audioOut.write(Base64.decode(b64, Base64.DEFAULT));
                    if (done) { audioOut.close(); audioOut = null; }
                } catch (Exception e) { audioOut = null; toast("ما قدرت أحفظ التسجيل"); }
            }
        }
        @JavascriptInterface public void audioDelete(String id, String rec) {
            if (!onApp || rec == null || !rec.matches("[0-9]{1,15}")) return;
            try { new File(lib.dir(id), "rec-" + rec + ".webm").delete(); } catch (Exception ignored) { }
        }
        // homework reminders
        @JavascriptInterface public void remind(String key, double when, String title, String text) {
            if (!onApp || key == null || key.length() > 60) return;
            Reminder.set(MainActivity.this, key, (long) when, title, text);
            if (android.os.Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED)
                runOnUiThread(() -> requestPermissions(new String[]{ "android.permission.POST_NOTIFICATIONS" }, 78));
        }
        @JavascriptInterface public void unremind(String key) { if (onApp && key != null) Reminder.cancel(MainActivity.this, key); }

        @JavascriptInterface public void blobPart(String token, String b64, boolean done) {
            synchronized (MainActivity.this) {
                if (token == null || !token.equals(blobToken) || blobOut == null) return;
                try {
                    if (!b64.isEmpty()) blobOut.write(Base64.decode(b64, Base64.DEFAULT));
                    if (done) {
                        blobOut.close();
                        blobOut = null;
                        blobToken = null;
                        File f = blobFile;
                        String t = blobTitle;
                        new Thread(() -> addPdf(f, t)).start();
                    }
                } catch (Exception e) {
                    blobToken = null;
                    toast("ما قدرت أحفظ الملف");
                }
            }
        }
    }
}
