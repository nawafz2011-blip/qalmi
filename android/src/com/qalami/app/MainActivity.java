package com.qalami.app;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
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

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.URLEncoder;

public class MainActivity extends Activity {
    static final String HOME = "file:///android_asset/home.html";
    static final int PICK = 7;

    WebView web;
    EditText address;
    TextView star;
    ProgressBar progress;
    SharedPreferences prefs;
    String toolJs = "";
    volatile boolean onHome = false;
    ValueCallback<Uri[]> fileCb;
    Updater updater;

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

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        prefs = getSharedPreferences("qalami", MODE_PRIVATE);
        toolJs = readAsset("qalami.js");
        updater = new Updater(this);
        if (saved == null) updater.check(false);
        getWindow().setStatusBarColor(0xFF1D3FBF);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);

        LinearLayout bar = new LinearLayout(this);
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
                onHome = HOME.equals(url);
                showUrl(url);
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                showUrl(url);
                if (!HOME.equals(url) && url.startsWith("http")) {
                    v.evaluateJavascript(toolJs, null);
                    prefs.edit().putString("last", url).apply();
                } else if (HOME.equals(url)) {
                    prefs.edit().remove("last").apply();
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, android.webkit.WebResourceRequest req) {
                String sc = req.getUrl().getScheme();
                if ("http".equals(sc) || "https".equals(sc) || "file".equals(sc)) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, req.getUrl())); } catch (Exception e) { }
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView v, int p) {
                progress.setProgress(p);
                progress.setVisibility(p >= 100 ? View.INVISIBLE : View.VISIBLE);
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
            boolean pdf = (mime != null && mime.contains("pdf")) || url.toLowerCase().split("\\?")[0].endsWith(".pdf");
            if (pdf && url.startsWith("http")) {
                try {
                    web.loadUrl("https://docs.google.com/viewer?embedded=true&url=" + URLEncoder.encode(url, "UTF-8"));
                    toast("فتحت ملف PDF في عارض، وتقدر تكتب عليه");
                    return;
                } catch (Exception e) { }
            }
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
            catch (Exception e) { toast("ما قدرت أفتح الملف"); }
        });

        root.addView(bar, new LinearLayout.LayoutParams(-1, -2));
        root.addView(progress, new LinearLayout.LayoutParams(-1, dp(3)));
        root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1f));
        setContentView(root);

        Uri data = getIntent() != null ? getIntent().getData() : null;
        if (saved != null) web.restoreState(saved);
        else if (data != null) web.loadUrl(data.toString());
        else web.loadUrl(prefs.getString("last", HOME));
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (updater != null) updater.resume();
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (i.getData() != null) web.loadUrl(i.getData().toString());
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == PICK && fileCb != null) {
            fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            fileCb = null;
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
        if (!address.hasFocus()) address.setText(HOME.equals(url) ? "" : url);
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
        if (url == null || !url.startsWith("http")) { toast("افتح موقع أول عشان تحفظه"); return; }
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

    void toast(String t) {
        Toast.makeText(this, t, Toast.LENGTH_SHORT).show();
    }

    String readAsset(String name) {
        try (InputStream in = getAssets().open(name)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8");
        } catch (Exception e) {
            return "";
        }
    }

    class Bridge {
        @JavascriptInterface
        public String list() {
            return onHome ? prefs.getString("bookmarks", "[]") : "[]";
        }

        @JavascriptInterface
        public void open(String text) {
            if (onHome) runOnUiThread(() -> go(text));
        }

        @JavascriptInterface
        public String version() {
            return Updater.currentName(MainActivity.this);
        }

        @JavascriptInterface
        public void checkUpdate() {
            if (onHome) runOnUiThread(() -> updater.check(true));
        }

        @JavascriptInterface
        public void openMac() {
            if (onHome) runOnUiThread(() -> startActivity(new Intent(MainActivity.this, RemoteActivity.class)));
        }

        @JavascriptInterface
        public void remove(String url) {
            if (onHome) removeBookmark(url);
        }
    }
}
