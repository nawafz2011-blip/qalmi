package com.qalami.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.IBinder;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;

/**
 * The floating pen: a small pen bubble that stays on top of every app after you leave Qalami.
 * Tap it to write on the screen over anything (a website, a video, another app), with a small bar
 * of colours, highlighter, eraser, undo and an eye that lets you use the app under your writing.
 */
public class FloatPen extends Service {
    static FloatPen on;
    static final String CH = "floatpen";

    WindowManager wm;
    ImageView bubble;
    WindowManager.LayoutParams bubbleLp;
    InkView ink;
    WindowManager.LayoutParams inkLp;
    LinearLayout bar;
    boolean drawing, hidden, through;

    static boolean allowed(Context c) { return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c); }

    static void start(Context c) {
        Intent i = new Intent(c, FloatPen.class);
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
    }

    static void stop(Context c) { c.stopService(new Intent(c, FloatPen.class)); }

    /** inside Qalami the bubble hides (the app has its own pens); outside it shows again */
    static void inApp(boolean in) { if (on != null) on.setHidden(in); }

    int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    int overlayType() { return Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE; }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int id) {
        if (intent != null && "stop".equals(intent.getAction())) { stopSelf(); return START_NOT_STICKY; }
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm != null && nm.getNotificationChannel(CH) == null)
            nm.createNotificationChannel(new NotificationChannel(CH, "القلم العائم", NotificationManager.IMPORTANCE_MIN));
        PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, FloatPen.class).setAction("stop"), PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
        Notification n = note = b.setSmallIcon(R.drawable.ic_notify).setContentTitle("القلم العائم شغّال")
            .setContentText("اكتب فوق أي تطبيق. اضغط هنا عشان توقفه.").setContentIntent(stop).setOngoing(true).build();
        if (Build.VERSION.SDK_INT >= 34) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(7, n);
        if (!allowed(this)) { stopSelf(); return START_NOT_STICKY; }
        if (on == null) { on = this; build(); }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        on = null;
        try { if (bubble != null) wm.removeView(bubble); } catch (Exception ignored) { }
        closeDraw();
        super.onDestroy();
    }

    WindowManager.LayoutParams lp(int w, int h, int flags) {
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(w, h, overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | flags, PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.TOP | Gravity.START;
        return p;
    }

    void build() {
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        bubble = new ImageView(this);
        bubble.setImageResource(R.drawable.ic_notify);
        bubble.setColorFilter(Color.WHITE);
        int pad = dp(14);
        bubble.setPadding(pad, pad, pad, pad);
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.OVAL);
        bg.setColor(0xFF2F4FD8);
        bubble.setBackground(bg);
        bubble.setElevation(dp(6));
        bubbleLp = lp(dp(56), dp(56), 0);
        bubbleLp.x = getResources().getDisplayMetrics().widthPixels - dp(76);
        bubbleLp.y = getResources().getDisplayMetrics().heightPixels / 3;
        bubble.setOnTouchListener(new View.OnTouchListener() {
            float sx, sy; int ox, oy; boolean moved;
            @Override public boolean onTouch(View v, MotionEvent e) {
                switch (e.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN: sx = e.getRawX(); sy = e.getRawY(); ox = bubbleLp.x; oy = bubbleLp.y; moved = false; return true;
                    case MotionEvent.ACTION_MOVE:
                        if (Math.abs(e.getRawX() - sx) + Math.abs(e.getRawY() - sy) > dp(8)) moved = true;
                        if (moved) { bubbleLp.x = ox + (int) (e.getRawX() - sx); bubbleLp.y = oy + (int) (e.getRawY() - sy); try { wm.updateViewLayout(bubble, bubbleLp); } catch (Exception ignored) { } }
                        return true;
                    case MotionEvent.ACTION_UP: if (!moved) openDraw(); return true;
                }
                return false;
            }
        });
        wm.addView(bubble, bubbleLp);
        if (hidden) bubble.setVisibility(View.GONE);
    }

    void setHidden(boolean h) {
        hidden = h;
        if (h) closeDraw();
        if (bubble != null) bubble.setVisibility(h || drawing ? View.GONE : View.VISIBLE);
    }

    // ---------- writing on the screen ----------
    ImageView eyeB, erB;
    final ImageView[] colorBs = new ImageView[5];
    static final int[] COLS = { 0xFFDC2626, 0xFF1D4ED8, 0xFF111111, 0xFFFFFFFF, 0x88FCD34D };
    int bs;
    WindowManager.LayoutParams barLp;

    void openDraw() {
        if (drawing) return;
        drawing = true; through = false;
        bubble.setVisibility(View.GONE);
        ink = new InkView(this);
        inkLp = lp(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS);
        wm.addView(ink, inkLp);

        bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        int p = dp(6);
        bar.setPadding(p, p, p, p);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(28));
        bg.setColor(0xF7FFFFFF);
        bg.setStroke(dp(1), 0x33000000);
        bar.setBackground(bg);
        bar.setElevation(dp(8));
        // the bar always fits the screen, even on a narrow phone: the buttons shrink to fit
        int n = 12, avail = Math.min(getResources().getDisplayMetrics().widthPixels, getResources().getDisplayMetrics().heightPixels) - dp(28);
        bs = Math.max(dp(30), Math.min(dp(46), avail / n - dp(4)));
        btn(R.drawable.fp_close, v -> closeDraw());
        eyeB = btn(R.drawable.fp_eye, v -> setThrough(!through));
        for (int i = 0; i < COLS.length; i++) {
            final int c = COLS[i], k = i;
            colorBs[i] = btn(i == 4 ? R.drawable.fp_hl : 0, v -> { ink.color = c; ink.hl = k == 4; ink.erase = false; paintBar(); });
        }
        erB = btn(R.drawable.fp_eraser, v -> { ink.erase = !ink.erase; paintBar(); });
        btn(R.drawable.fp_undo, v -> ink.undo());
        btn(R.drawable.fp_trash, v -> ink.clear());
        btn(R.drawable.fp_save, v -> askShot());
        ImageView grip = btn(R.drawable.fp_grip, null);
        grip.setOnTouchListener(new View.OnTouchListener() {
            float sx, sy; int ox, oy;
            @Override public boolean onTouch(View v, MotionEvent e) {
                if (e.getActionMasked() == MotionEvent.ACTION_DOWN) { sx = e.getRawX(); sy = e.getRawY(); ox = barLp.x; oy = barLp.y; return true; }
                if (e.getActionMasked() == MotionEvent.ACTION_MOVE) {
                    barLp.x = ox + (int) (e.getRawX() - sx); barLp.y = Math.max(0, oy + (int) (e.getRawY() - sy));
                    try { wm.updateViewLayout(bar, barLp); } catch (Exception ignored) { }
                }
                return true;
            }
        });
        barLp = lp(WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT, 0);
        barLp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        barLp.y = dp(40);
        wm.addView(bar, barLp);
        paintBar();
    }

    ImageView btn(int icon, View.OnClickListener fn) {
        ImageView b = new ImageView(this);
        if (icon != 0) b.setImageResource(icon);
        b.setScaleType(ImageView.ScaleType.FIT_CENTER);
        int pd = Math.round(bs * 0.22f);
        b.setPadding(pd, pd, pd, pd);
        if (fn != null) b.setOnClickListener(fn);
        LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(bs, bs);
        l.setMargins(dp(2), 0, dp(2), 0);
        bar.addView(b, l);
        return b;
    }

    void paintBar() {
        for (int i = 0; i < colorBs.length; i++) {
            boolean sel = !ink.erase && ink.color == COLS[i] && ink.hl == (i == 4);
            if (i == 4) { colorBs[i].setBackground(sel ? chip() : null); continue; }
            // a colour is a round dot; the chosen one gets a blue ring
            GradientDrawable d = new GradientDrawable();
            d.setShape(GradientDrawable.OVAL);
            d.setColor(COLS[i]);
            if (sel) d.setStroke(dp(3), 0xFF2F4FD8); else if (COLS[i] == 0xFFFFFFFF) d.setStroke(dp(1.5f), 0xFFB8C0D6);
            int in = Math.round(bs * (sel ? 0.16f : 0.24f));
            colorBs[i].setBackground(new android.graphics.drawable.InsetDrawable(d, in));
        }
        erB.setBackground(ink.erase ? chip() : null);
        eyeB.setBackground(through ? chip() : null);
        eyeB.setImageResource(through ? R.drawable.fp_eye_off : R.drawable.fp_eye);
    }

    GradientDrawable chip() { GradientDrawable g = new GradientDrawable(); g.setShape(GradientDrawable.OVAL); g.setColor(0xFFE3E8F8); return g; }

    /** the eye: your writing stays on the screen but touches go to the app under it */
    void setThrough(boolean t) {
        through = t;
        if (t) inkLp.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE; else inkLp.flags &= ~WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
        try { wm.updateViewLayout(ink, inkLp); } catch (Exception ignored) { }
        paintBar();
    }

    void closeDraw() {
        if (!drawing) return;
        drawing = false;
        try { wm.removeView(ink); } catch (Exception ignored) { }
        try { wm.removeView(bar); } catch (Exception ignored) { }
        ink = null; bar = null;
        if (bubble != null && !hidden) bubble.setVisibility(View.VISIBLE);
    }

    // ---------- save the screen with the writing on it, as a picture in the gallery ----------
    Notification note;

    void askShot() {
        bar.setVisibility(View.INVISIBLE);
        Intent i = new Intent(this, ShotActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION);
        try { startActivity(i); } catch (Exception e) { shotDenied(); }
    }

    void shotDenied() {
        if (bar != null) bar.setVisibility(View.VISIBLE);
        android.widget.Toast.makeText(this, "ما انحفظت الصورة", android.widget.Toast.LENGTH_SHORT).show();
    }

    void shot(int code, Intent data) {
        final android.os.Handler h = new android.os.Handler(android.os.Looper.getMainLooper());
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(7, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE | ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
            android.media.projection.MediaProjectionManager m = (android.media.projection.MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
            final android.media.projection.MediaProjection mp = m.getMediaProjection(code, data);
            mp.registerCallback(new android.media.projection.MediaProjection.Callback() { }, h);
            android.util.DisplayMetrics dm = new android.util.DisplayMetrics();
            wm.getDefaultDisplay().getRealMetrics(dm);
            final int w = dm.widthPixels, hh = dm.heightPixels;
            final android.media.ImageReader ir = android.media.ImageReader.newInstance(w, hh, PixelFormat.RGBA_8888, 2);
            final android.hardware.display.VirtualDisplay[] vd = new android.hardware.display.VirtualDisplay[1];
            final boolean[] done = { false };
            // wait a moment so the "allow" dialog and the bar are gone from the screen
            h.postDelayed(() -> {
                ir.setOnImageAvailableListener(r -> {
                    if (done[0]) return;
                    android.media.Image img = r.acquireLatestImage();
                    if (img == null) return;
                    done[0] = true;
                    android.media.Image.Plane pl = img.getPlanes()[0];
                    int ps = pl.getPixelStride(), rs = pl.getRowStride();
                    android.graphics.Bitmap full = android.graphics.Bitmap.createBitmap(rs / ps, hh, android.graphics.Bitmap.Config.ARGB_8888);
                    full.copyPixelsFromBuffer(pl.getBuffer());
                    img.close();
                    android.graphics.Bitmap bmp = android.graphics.Bitmap.createBitmap(full, 0, 0, w, hh);
                    try { vd[0].release(); } catch (Exception ignored) { }
                    try { mp.stop(); } catch (Exception ignored) { }
                    ir.close();
                    if (bar != null) bar.setVisibility(View.VISIBLE);
                    if (Build.VERSION.SDK_INT >= 34) try { startForeground(7, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE); } catch (Exception ignored) { }
                    new Thread(() -> { boolean ok = saveShot(bmp); h.post(() -> android.widget.Toast.makeText(this, ok ? "انحفظت في الصور ← قلمي ✓" : "ما قدرت أحفظ الصورة", android.widget.Toast.LENGTH_SHORT).show()); }).start();
                }, h);
                vd[0] = mp.createVirtualDisplay("qalami-shot", w, hh, dm.densityDpi, android.hardware.display.DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, ir.getSurface(), null, h);
            }, 450);
        } catch (Exception e) { shotDenied(); }
    }

    boolean saveShot(android.graphics.Bitmap bmp) {
        String name = "قلمي " + new java.text.SimpleDateFormat("yyyy-MM-dd HH.mm.ss", java.util.Locale.US).format(new java.util.Date()) + ".png";
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                android.content.ContentValues v = new android.content.ContentValues();
                v.put(android.provider.MediaStore.Images.Media.DISPLAY_NAME, name);
                v.put(android.provider.MediaStore.Images.Media.MIME_TYPE, "image/png");
                v.put(android.provider.MediaStore.Images.Media.RELATIVE_PATH, android.os.Environment.DIRECTORY_PICTURES + "/قلمي");
                android.net.Uri u = getContentResolver().insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                try (java.io.OutputStream o = getContentResolver().openOutputStream(u)) { bmp.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, o); }
                return true;
            }
            java.io.File d = new java.io.File(getExternalFilesDir(android.os.Environment.DIRECTORY_PICTURES), name);
            try (java.io.OutputStream o = new java.io.FileOutputStream(d)) { bmp.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, o); }
            return true;
        } catch (Exception e) { return false; }
    }

    static class Stroke { final Path path = new Path(); final Paint paint; final ArrayList<float[]> pts = new ArrayList<>(); Stroke(Paint p) { paint = p; } }

    class InkView extends View {
        final ArrayList<Stroke> strokes = new ArrayList<>();
        Stroke cur;
        int color = COLS[0];
        boolean hl, erase;
        float lx, ly;

        InkView(Context c) { super(c); setLayerType(LAYER_TYPE_HARDWARE, null); }

        @Override
        public boolean onTouchEvent(MotionEvent e) {
            float x = e.getX(), y = e.getY();
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    if (erase) { eraseAt(x, y); return true; }
                    Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
                    p.setStyle(Paint.Style.STROKE);
                    p.setStrokeCap(hl ? Paint.Cap.SQUARE : Paint.Cap.ROUND);
                    p.setStrokeJoin(Paint.Join.ROUND);
                    p.setColor(color);
                    p.setStrokeWidth(dp(hl ? 18 : 3.5f));
                    cur = new Stroke(p);
                    cur.path.moveTo(x, y); cur.pts.add(new float[] { x, y });
                    lx = x; ly = y;
                    strokes.add(cur);
                    invalidate();
                    return true;
                case MotionEvent.ACTION_MOVE:
                    if (erase) { for (int h = 0; h < e.getHistorySize(); h++) eraseAt(e.getHistoricalX(h), e.getHistoricalY(h)); eraseAt(x, y); return true; }
                    if (cur == null) return true;
                    for (int h = 0; h < e.getHistorySize(); h++) add(e.getHistoricalX(h), e.getHistoricalY(h));
                    add(x, y);
                    invalidate();
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    if (cur != null) { cur.path.lineTo(x, y); cur = null; invalidate(); }
                    return true;
            }
            return true;
        }

        void add(float x, float y) {
            cur.path.quadTo(lx, ly, (x + lx) / 2, (y + ly) / 2);
            cur.pts.add(new float[] { x, y });
            lx = x; ly = y;
        }

        void eraseAt(float x, float y) {
            float r = dp(14);
            for (int i = strokes.size() - 1; i >= 0; i--)
                for (float[] q : strokes.get(i).pts)
                    if (Math.abs(q[0] - x) < r && Math.abs(q[1] - y) < r) { strokes.remove(i); invalidate(); break; }
        }

        void undo() { if (!strokes.isEmpty()) { strokes.remove(strokes.size() - 1); invalidate(); } }
        void clear() { strokes.clear(); invalidate(); }

        @Override
        protected void onDraw(Canvas c) {
            for (Stroke s : strokes) c.drawPath(s.path, s.paint);
        }
    }
}
