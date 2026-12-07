package com.qalami.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/** Checks the repo's update/ folder for a newer build, downloads it, verifies it and asks Android to install it. */
public class Updater {
    static final String BASE = "https://raw.githubusercontent.com/nawafz2011-blip/qalmi/main/update/";
    static final String ACTION = "com.qalami.app.INSTALL_RESULT";

    final Activity a;
    final Handler ui = new Handler(Looper.getMainLooper());
    JSONObject pending;
    boolean busy;

    Updater(Activity a) {
        this.a = a;
        BroadcastReceiver r = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent i) {
                int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
                if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                    Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
                    if (confirm != null) {
                        confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        try { a.startActivity(confirm); } catch (Exception e) { toast("ما قدرت أفتح شاشة التثبيت"); }
                    }
                } else if (st == PackageInstaller.STATUS_SUCCESS) {
                    toast("تم التحديث");
                } else if (st == PackageInstaller.STATUS_FAILURE_ABORTED) {
                    toast("انلغى التحديث");
                } else {
                    String m = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                    toast("ما تم التحديث" + (m == null ? "" : ": " + m));
                }
            }
        };
        IntentFilter f = new IntentFilter(ACTION);
        if (Build.VERSION.SDK_INT >= 33) a.registerReceiver(r, f, Context.RECEIVER_NOT_EXPORTED);
        else a.registerReceiver(r, f);
    }

    static int currentCode(Context c) {
        try {
            return (int) (Build.VERSION.SDK_INT >= 28
                    ? c.getPackageManager().getPackageInfo(c.getPackageName(), 0).getLongVersionCode()
                    : c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode);
        } catch (Exception e) {
            return 0;
        }
    }

    static String currentName(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; }
        catch (Exception e) { return "?"; }
    }

    void toast(String t) {
        ui.post(() -> Toast.makeText(a, t, Toast.LENGTH_LONG).show());
    }

    static HttpURLConnection open(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(true);
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("Cache-Control", "no-cache");
        int code = c.getResponseCode();
        for (int hops = 0; hops < 5 && code >= 300 && code < 400; hops++) {
            String loc = c.getHeaderField("Location");
            c.disconnect();
            c = (HttpURLConnection) new URL(new URL(url), loc).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            code = c.getResponseCode();
        }
        if (code != 200) throw new Exception("HTTP " + code);
        return c;
    }

    /** manual: the person asked, so also report "no update" and errors. */
    void check(boolean manual) {
        if (busy) return;
        if (manual) toast("أدوّر على تحديث…");
        new Thread(() -> {
            try {
                HttpURLConnection c = open(BASE + "version.json");
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                try (InputStream in = c.getInputStream()) {
                    byte[] buf = new byte[4096];
                    int n;
                    while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
                }
                JSONObject v = new JSONObject(b.toString("UTF-8"));
                if (v.optInt("versionCode") > currentCode(a)) ui.post(() -> offer(v));
                else if (manual) toast("عندك آخر نسخة (" + currentName(a) + ")");
            } catch (Exception e) {
                if (manual) toast("ما قدرت أتحقق من التحديثات. تأكد من الإنترنت.");
            }
        }, "update-check").start();
    }

    void offer(JSONObject v) {
        if (a.isFinishing()) return;
        new AlertDialog.Builder(a)
                .setTitle("فيه تحديث جديد: " + v.optString("versionName"))
                .setMessage(v.optString("notes", "تحسينات وإصلاحات."))
                .setPositiveButton("حدّث الحين", (d, w) -> start(v))
                .setNegativeButton("بعدين", null)
                .show();
    }

    void start(JSONObject v) {
        if (Build.VERSION.SDK_INT >= 26 && !a.getPackageManager().canRequestPackageInstalls()) {
            pending = v;
            new AlertDialog.Builder(a)
                    .setTitle("مرة وحدة بس")
                    .setMessage("عشان قلمي يقدر يحدّث نفسه، فعّل «السماح من هذا المصدر» في الصفحة الجاية، وبعدين ارجع للتطبيق.")
                    .setPositiveButton("تمام", (d, w) -> {
                        try {
                            a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                    Uri.parse("package:" + a.getPackageName())));
                        } catch (Exception e) {
                            toast("افتح الإعدادات واسمح لقلمي بتثبيت التطبيقات");
                        }
                    })
                    .setNegativeButton("إلغاء", (d, w) -> pending = null)
                    .show();
            return;
        }
        download(v);
    }

    /** Call from onResume: continues an update that was waiting for the install permission. */
    void resume() {
        if (pending != null && (Build.VERSION.SDK_INT < 26 || a.getPackageManager().canRequestPackageInstalls())) {
            JSONObject v = pending;
            pending = null;
            download(v);
        }
    }

    void download(JSONObject v) {
        busy = true;
        LinearLayout box = new LinearLayout(a);
        box.setOrientation(LinearLayout.VERTICAL);
        int p = (int) (20 * a.getResources().getDisplayMetrics().density);
        box.setPadding(p, p, p, p / 2);
        TextView label = new TextView(a);
        label.setText("جاري تنزيل التحديث…");
        label.setTextSize(16);
        ProgressBar bar = new ProgressBar(a, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(100);
        box.addView(label);
        box.addView(bar);
        AlertDialog dlg = new AlertDialog.Builder(a).setView(box).setCancelable(false).show();

        new Thread(() -> {
            File f = new File(a.getCacheDir(), "update.apk");
            try {
                HttpURLConnection c = open(BASE + "Qalami.apk");
                long total = c.getContentLengthLong();
                MessageDigest sha = MessageDigest.getInstance("SHA-256");
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(f)) {
                    byte[] buf = new byte[1 << 15];
                    long got = 0;
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        sha.update(buf, 0, n);
                        got += n;
                        if (total > 0) {
                            int pct = (int) (got * 100 / total);
                            ui.post(() -> bar.setProgress(pct));
                        }
                    }
                }
                StringBuilder hex = new StringBuilder();
                for (byte x : sha.digest()) hex.append(String.format("%02x", x));
                String want = v.optString("sha256");
                if (!want.isEmpty() && !want.equalsIgnoreCase(hex.toString()))
                    throw new Exception("الملف وصل ناقص أو متغيّر");
                ui.post(() -> label.setText("جاري التثبيت…"));
                install(f);
            } catch (Exception e) {
                toast("ما تم التحديث: " + e.getMessage());
            } finally {
                busy = false;
                ui.post(() -> { try { dlg.dismiss(); } catch (Exception ignored) { } });
            }
        }, "update-download").start();
    }

    void install(File f) throws Exception {
        PackageInstaller pi = a.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        sp.setAppPackageName(a.getPackageName());
        sp.setSize(f.length());
        if (Build.VERSION.SDK_INT >= 31) sp.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = pi.createSession(sp);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            try (OutputStream out = s.openWrite("base.apk", 0, f.length()); InputStream in = new FileInputStream(f)) {
                byte[] buf = new byte[1 << 15];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                s.fsync(out);
            }
            Intent i = new Intent(ACTION).setPackage(a.getPackageName());
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            PendingIntent done = PendingIntent.getBroadcast(a, id, i, flags);
            s.commit(done.getIntentSender());
        }
    }
}
