package com.qalami.app;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.view.inputmethod.BaseInputConnection;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;

/** "شاشة الماك": shows a Mac (or any VNC server) and lets touches click it, with pens on top. */
public class RemoteActivity extends Activity implements Rfb.Listener {
    static final int BLUE = 0xFF1D3FBF;
    static final int[] COLORS = {0xFF111111, 0xFF1D4ED8, 0xFFDC2626, 0xFF16A34A, 0xFFFACC15};
    static final float[] SIZES = {2.5f, 5f, 9f};

    SharedPreferences prefs;
    Handler ui = new Handler(Looper.getMainLooper());
    Rfb rfb;
    Thread net;
    FrameLayout root;
    LinearLayout form, bar;
    ScrollView barScroll;
    EditText host, pass;
    TextView status;
    Button connectBtn, waitBtn;
    Screen screen;
    TextView toast;

    boolean eyeOpen = true, rightNext = false;
    String tool = "pen";
    int color = COLORS[0], size = 0;
    ImageButton eyeB, penB, hlB, eraserB, rightB, sizeB;
    final ArrayList<ImageButton> swatches = new ArrayList<>();
    long clearArmed = 0;

    int dp(float v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = getSharedPreferences("qalami", MODE_PRIVATE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(BLUE);
        root = new FrameLayout(this);
        root.setBackgroundColor(0xFF0B1229);
        screen = new Screen(this);
        root.addView(screen, new FrameLayout.LayoutParams(-1, -1));
        buildBar();
        buildForm();
        toast = new TextView(this);
        toast.setTextColor(Color.WHITE);
        toast.setTextSize(15);
        toast.setPadding(dp(16), dp(8), dp(16), dp(8));
        GradientDrawable tb = new GradientDrawable();
        tb.setColor(0xE614182B);
        tb.setCornerRadius(dp(20));
        toast.setBackground(tb);
        toast.setVisibility(View.GONE);
        FrameLayout.LayoutParams tp = new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        tp.topMargin = dp(14);
        root.addView(toast, tp);
        setContentView(root);
        showForm(null);
    }

    // ---------- connect form ----------

    void buildForm() {
        form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(dp(24), dp(24), dp(24), dp(24));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.WHITE);
        bg.setCornerRadius(dp(18));
        form.setBackground(bg);

        TextView t = new TextView(this);
        t.setText("شاشة الكمبيوتر");
        t.setTextSize(26);
        t.setTextColor(BLUE);
        t.setTypeface(null, android.graphics.Typeface.BOLD);
        form.addView(t);
        TextView hint = new TextView(this);
        hint.setText("الماك: شغّل Screen Sharing. الويندوز: ثبّت TightVNC. واكتب عنوان الكمبيوتر وكلمة السر.");
        hint.setTextColor(0xFF4A5270);
        hint.setTextSize(15);
        hint.setPadding(0, dp(4), 0, dp(14));
        form.addView(hint);

        host = field("عنوان الكمبيوتر (IP)", prefs.getString("vnc_host", ""), InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        pass = field("كلمة سر VNC", prefs.getString("vnc_pass", ""), InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        pass.setImeOptions(EditorInfo.IME_ACTION_GO);
        pass.setOnEditorActionListener((v, id, e) -> { connect(); return true; });

        connectBtn = new Button(this);
        connectBtn.setText("اتصل");
        connectBtn.setTextSize(18);
        connectBtn.setTextColor(Color.WHITE);
        connectBtn.setAllCaps(false);
        GradientDrawable cb = new GradientDrawable();
        cb.setColor(BLUE);
        cb.setCornerRadius(dp(12));
        connectBtn.setBackground(cb);
        connectBtn.setOnClickListener(v -> connect());
        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-1, dp(52));
        bp.topMargin = dp(10);
        form.addView(connectBtn, bp);

        // the computer calls the tablet: works even when the computer is behind a phone (USB tethering)
        waitBtn = new Button(this);
        waitBtn.setText("انتظر الكمبيوتر يتصل (ويندوز)");
        waitBtn.setTextSize(16);
        waitBtn.setTextColor(BLUE);
        waitBtn.setAllCaps(false);
        GradientDrawable wb = new GradientDrawable();
        wb.setColor(0xFFE8ECFB);
        wb.setCornerRadius(dp(12));
        waitBtn.setBackground(wb);
        waitBtn.setOnClickListener(v -> listen());
        LinearLayout.LayoutParams wp = new LinearLayout.LayoutParams(-1, dp(48));
        wp.topMargin = dp(8);
        form.addView(waitBtn, wp);

        status = new TextView(this);
        status.setTextSize(15);
        status.setPadding(0, dp(12), 0, 0);
        form.addView(status);

        TextView back = new TextView(this);
        back.setText("رجوع");
        back.setTextColor(BLUE);
        back.setTextSize(16);
        back.setGravity(Gravity.CENTER);
        back.setPadding(0, dp(14), 0, dp(4));
        back.setOnClickListener(v -> finish());
        form.addView(back);

        FrameLayout.LayoutParams fp = new FrameLayout.LayoutParams(Math.min(dp(440), getResources().getDisplayMetrics().widthPixels - dp(32)), -2, Gravity.CENTER);
        root.addView(form, fp);
    }

    EditText field(String hint, String value, int type) {
        TextView label = new TextView(this);
        label.setText(hint);
        label.setTextColor(0xFF14182B);
        label.setTextSize(15);
        form.addView(label);
        EditText e = new EditText(this);
        e.setSingleLine(true);
        e.setInputType(type);
        e.setText(value);
        e.setTextSize(17);
        e.setTextDirection(View.TEXT_DIRECTION_LTR);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.bottomMargin = dp(10);
        form.addView(e, lp);
        return e;
    }

    void showForm(String error) {
        form.setVisibility(View.VISIBLE);
        barScroll.setVisibility(View.GONE);
        connectBtn.setEnabled(true);
        connectBtn.setAlpha(1f);
        waitBtn.setEnabled(true);
        waitBtn.setAlpha(1f);
        status.setTextColor(error == null ? 0xFF4A5270 : 0xFFB4233A);
        status.setText(error == null ? "" : error);
    }

    void connect() {
        String h = host.getText().toString().trim().replaceFirst("^vnc://", "");
        String p = pass.getText().toString();
        if (h.isEmpty()) { status.setText("اكتب عنوان الكمبيوتر"); return; }
        int port = 5900;
        int colon = h.lastIndexOf(':');
        if (colon > 0 && h.indexOf(':') == colon) {
            try { port = Integer.parseInt(h.substring(colon + 1)); h = h.substring(0, colon); } catch (NumberFormatException ignored) { }
        }
        prefs.edit().putString("vnc_host", host.getText().toString().trim()).putString("vnc_pass", p).apply();
        InputMethodManager im = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
        if (im != null) im.hideSoftInputFromWindow(pass.getWindowToken(), 0);
        status.setTextColor(0xFF4A5270);
        status.setText("جاري الاتصال…");
        connectBtn.setEnabled(false);
        connectBtn.setAlpha(0.6f);
        if (rfb != null) rfb.close();
        rfb = new Rfb(this);
        final Rfb r = rfb;
        final String fh = h;
        final int fp = port;
        net = new Thread(() -> r.run(fh, fp, p), "vnc");
        net.start();
    }

    void listen() {
        String ip = Sync.myIp();
        if (ip == null) { status.setTextColor(0xFFB4233A); status.setText("شغّل الواي فاي في التابلت أول."); return; }
        prefs.edit().putString("vnc_pass", pass.getText().toString()).apply();
        InputMethodManager im = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
        if (im != null) im.hideSoftInputFromWindow(pass.getWindowToken(), 0);
        connectBtn.setEnabled(false); connectBtn.setAlpha(0.6f);
        waitBtn.setEnabled(false); waitBtn.setAlpha(0.6f);
        status.setTextColor(0xFF4A5270);
        status.setText("جاري التجهيز…");
        if (rfb != null) rfb.close();
        rfb = new Rfb(this);
        final Rfb r = rfb;
        final String p = pass.getText().toString();
        net = new Thread(() -> r.listen(5500, p, () -> ui.post(() -> {
            status.setTextColor(0xFF14182B);
            status.setText("في الكمبيوتر: اضغط يمين على أيقونة TightVNC جنب الساعة ← Attach Listening Viewer ← اكتب:\n\n" + ip + "\n\nواضغط OK. التابلت ينتظر…");
        })), "vnc-listen");
        net.start();
    }

    @Override
    public void onConnected(int w, int h, String name) {
        ui.post(() -> {
            form.setVisibility(View.GONE);
            barScroll.setVisibility(View.VISIBLE);
            screen.reset(w, h);
            setEye(true, false);
            say("اتصلت بـ " + name);
        });
    }

    @Override
    public void onResize(int w, int h) {
        ui.post(() -> screen.reset(w, h));
    }

    @Override
    public void onUpdate(int x, int y, int w, int h) {
        screen.dirty(x, y, w, h);
    }

    @Override
    public void onError(String code, String detail) {
        String msg;
        switch (code) {
            case Rfb.E_CONNECT: msg = "ما قدرت أوصل للكمبيوتر. تأكد من العنوان، وإن Screen Sharing أو TightVNC شغّال. إذا الكمبيوتر ياخذ النت من الجوال بالسلك، استخدم «انتظر الكمبيوتر يتصل»."; break;
            case Rfb.E_LISTEN: msg = "ما قدرت أنتظر الكمبيوتر: " + detail; break;
            case Rfb.E_AUTH: msg = "كلمة السر غلط. اكتب كلمة سر VNC اللي حطيتها في الكمبيوتر."; break;
            case Rfb.E_NO_VNC_AUTH: msg = "فعّل «VNC viewers may control screen with password» في إعدادات Screen Sharing بالماك."; break;
            case Rfb.E_REFUSED: msg = "الكمبيوتر رفض الاتصال: " + detail; break;
            case Rfb.E_LOST: msg = "انقطع الاتصال بالكمبيوتر."; break;
            default: msg = "صار خطأ: " + detail;
        }
        ui.post(() -> showForm(msg));
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (rfb != null) rfb.close();
    }

    @Override
    public void onBackPressed() {
        if (form.getVisibility() == View.VISIBLE) super.onBackPressed();
        else disconnect();
    }

    void disconnect() {
        if (rfb != null) rfb.close();
        rfb = null;
        showForm(null);
    }

    // ---------- toolbar ----------

    ImageButton iconButton(int res, String desc, View.OnClickListener l) {
        ImageButton b = new ImageButton(this);
        b.setImageResource(res);
        b.setContentDescription(desc);
        b.setScaleType(android.widget.ImageView.ScaleType.CENTER);
        b.setImageTintList(ColorStateList.valueOf(0xFF333333));
        b.setBackground(round(Color.TRANSPARENT));
        b.setOnClickListener(l);
        b.setOnLongClickListener(v -> { say(desc); return true; });
        bar.addView(b, new LinearLayout.LayoutParams(dp(46), dp(44)));
        return b;
    }

    GradientDrawable round(int c) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(c);
        g.setCornerRadius(dp(11));
        return g;
    }

    void sep() {
        View v = new View(this);
        v.setBackgroundColor(0xFFE3E6EE);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, dp(1));
        lp.setMargins(dp(6), dp(3), dp(6), dp(3));
        bar.addView(v, lp);
    }

    void buildBar() {
        bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.VERTICAL);
        bar.setPadding(dp(5), dp(5), dp(5), dp(5));
        barScroll = new ScrollView(this);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.WHITE);
        bg.setCornerRadius(dp(16));
        barScroll.setBackground(bg);
        barScroll.setElevation(dp(8));
        barScroll.addView(bar);

        eyeB = iconButton(R.drawable.i_eye_open, "العين: تحكم أو كتابة", v -> setEye(!eyeOpen, true));
        sep();
        penB = iconButton(R.drawable.i_pen, "قلم", v -> setTool("pen"));
        hlB = iconButton(R.drawable.i_hl, "هايلايتر", v -> setTool("hl"));
        eraserB = iconButton(R.drawable.i_eraser, "ممحاة", v -> setTool("eraser"));
        sep();
        for (int c : COLORS) {
            ImageButton s = iconButton(0, "لون", null);
            s.setTag(c);
            s.setOnClickListener(v -> {
                color = (Integer) v.getTag();
                if (tool.equals("eraser")) setTool("pen"); else setEye(false, true);
                refresh();
            });
            swatches.add(s);
        }
        sizeB = iconButton(0, "سمك الخط", v -> { size = (size + 1) % SIZES.length; refresh(); });
        sep();
        iconButton(R.drawable.i_undo, "تراجع", v -> { if (!screen.undo()) say("ما فيه شي ترجعه"); });
        ImageButton[] clr = new ImageButton[1];
        clr[0] = iconButton(R.drawable.i_trash, "مسح الكل", v -> {
            long now = System.currentTimeMillis();
            if (now - clearArmed < 2500) {
                clearArmed = 0;
                clr[0].setBackground(round(Color.TRANSPARENT));
                clr[0].setImageTintList(ColorStateList.valueOf(0xFF333333));
                screen.clearInk();
                say("انمسح كل شيء");
            } else {
                clearArmed = now;
                clr[0].setBackground(round(0xFFE11D48));
                clr[0].setImageTintList(ColorStateList.valueOf(Color.WHITE));
                say("اضغط مرة ثانية عشان تمسح الكل");
                ui.postDelayed(() -> {
                    if (System.currentTimeMillis() - clearArmed >= 2500) {
                        clr[0].setBackground(round(Color.TRANSPARENT));
                        clr[0].setImageTintList(ColorStateList.valueOf(0xFF333333));
                    }
                }, 2600);
            }
        });
        sep();
        rightB = iconButton(R.drawable.i_mouse_right, "الضغطة الجاية كلك يمين", v -> {
            rightNext = !rightNext;
            if (rightNext) { setEye(true, false); say("المس المكان اللي تبي تسوي عليه كلك يمين"); }
            refresh();
        });
        iconButton(R.drawable.i_keyboard, "الكيبورد", v -> screen.toggleKeyboard());
        iconButton(R.drawable.i_swap, "نقل الشريط للجهة الثانية", v -> {
            FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) barScroll.getLayoutParams();
            lp.gravity = ((lp.gravity & Gravity.HORIZONTAL_GRAVITY_MASK) == Gravity.LEFT ? Gravity.RIGHT : Gravity.LEFT) | Gravity.CENTER_VERTICAL;
            barScroll.setLayoutParams(lp);
        });
        iconButton(R.drawable.i_close, "قطع الاتصال", v -> disconnect());

        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(-2, -2, Gravity.LEFT | Gravity.CENTER_VERTICAL);
        lp.leftMargin = lp.rightMargin = dp(8);
        lp.topMargin = lp.bottomMargin = dp(8);
        root.addView(barScroll, lp);
        refresh();
    }

    void setEye(boolean open, boolean tell) {
        eyeOpen = open;
        if (!open) rightNext = false;
        eyeB.setImageResource(open ? R.drawable.i_eye_open : R.drawable.i_eye_closed);
        eyeB.setBackground(round(open ? 0xFFEEF1FB : BLUE));
        eyeB.setImageTintList(ColorStateList.valueOf(open ? BLUE : Color.WHITE));
        if (tell) say(open ? "وضع التحكم: لمسك يضغط في الكمبيوتر" : "وضع الكتابة");
        refresh();
    }

    void setTool(String t) {
        tool = t;
        if (t.equals("hl") && color == COLORS[0]) color = COLORS[4];
        if (t.equals("pen") && color == COLORS[4]) color = COLORS[0];
        if (eyeOpen) setEye(false, true);
        refresh();
    }

    void refresh() {
        if (penB == null) return;
        ImageButton[] tb = {penB, hlB, eraserB};
        String[] names = {"pen", "hl", "eraser"};
        for (int i = 0; i < 3; i++) {
            boolean on = tool.equals(names[i]);
            tb[i].setBackground(round(on ? 0xFFE3E9FF : Color.TRANSPARENT));
            tb[i].setImageTintList(ColorStateList.valueOf(on ? BLUE : 0xFF333333));
        }
        rightB.setBackground(round(rightNext ? 0xFFE3E9FF : Color.TRANSPARENT));
        rightB.setImageTintList(ColorStateList.valueOf(rightNext ? BLUE : 0xFF333333));
        for (ImageButton s : swatches) {
            int c = (Integer) s.getTag();
            GradientDrawable d = new GradientDrawable();
            d.setShape(GradientDrawable.OVAL);
            d.setColor(c);
            d.setSize(dp(22), dp(22));
            d.setStroke(c == color ? dp(3) : dp(1), c == color ? BLUE : 0x40000000);
            s.setImageDrawable(d);
            s.setImageTintList(null);
        }
        GradientDrawable dot = new GradientDrawable();
        dot.setShape(GradientDrawable.OVAL);
        dot.setColor(color);
        int z = dp(new int[]{6, 10, 16}[size]);
        dot.setSize(z, z);
        sizeB.setImageDrawable(dot);
        sizeB.setImageTintList(null);
    }

    void say(String t) {
        toast.setText(t);
        toast.setVisibility(View.VISIBLE);
        toast.removeCallbacks(hideToast);
        toast.postDelayed(hideToast, 1600);
    }

    final Runnable hideToast = () -> toast.setVisibility(View.GONE);

    // ---------- the remote screen with ink on top ----------

    static class Stroke {
        int color;
        float width;
        boolean hl;
        float[] pts = new float[64];
        int n;
        float minX = 1e9f, minY = 1e9f, maxX = -1e9f, maxY = -1e9f;

        void add(float x, float y) {
            if (n + 2 > pts.length) pts = java.util.Arrays.copyOf(pts, pts.length * 2);
            pts[n++] = x;
            pts[n++] = y;
            minX = Math.min(minX, x); maxX = Math.max(maxX, x);
            minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        }
    }

    class Screen extends View {
        Bitmap bmp;
        final Rect dirtyR = new Rect();
        boolean hasDirty;
        final Matrix m = new Matrix();
        float scale = 1, ox, oy;
        final Paint bmpPaint = new Paint(Paint.FILTER_BITMAP_FLAG);
        final Paint ink = new Paint(Paint.ANTI_ALIAS_FLAG);
        ArrayList<Stroke> strokes = new ArrayList<>();
        final ArrayList<ArrayList<Stroke>> history = new ArrayList<>();
        Stroke cur;
        ArrayList<Stroke> eraseBefore;
        boolean erased, penSeen, keyboardShown;
        int activeId = -1;

        // control-mode gesture state
        float downX, downY, lastScrollY;
        long downTime;
        boolean dragging, scrolling, longFired, multi;
        final int slop;
        final Runnable longPress = () -> {
            if (rfb == null || dragging || scrolling || multi) return;
            longFired = true;
            click(downX, downY, 4);
            say("كلك يمين");
        };

        Screen(Context c) {
            super(c);
            slop = ViewConfiguration.get(c).getScaledTouchSlop();
            setFocusable(true);
            setFocusableInTouchMode(true);
            ink.setStyle(Paint.Style.STROKE);
            ink.setStrokeJoin(Paint.Join.ROUND);
        }

        void reset(int w, int h) {
            bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            dirty(0, 0, w, h);
            layoutMatrix();
        }

        void dirty(int x, int y, int w, int h) {
            synchronized (dirtyR) {
                if (hasDirty) dirtyR.union(x, y, x + w, y + h);
                else { dirtyR.set(x, y, x + w, y + h); hasDirty = true; }
            }
            postInvalidateOnAnimation();
        }

        void layoutMatrix() {
            if (bmp == null || getWidth() == 0) return;
            scale = Math.min(getWidth() / (float) bmp.getWidth(), getHeight() / (float) bmp.getHeight());
            ox = (getWidth() - bmp.getWidth() * scale) / 2f;
            oy = (getHeight() - bmp.getHeight() * scale) / 2f;
            m.setScale(scale, scale);
            m.postTranslate(ox, oy);
        }

        @Override
        protected void onSizeChanged(int w, int h, int ow, int oh) {
            layoutMatrix();
        }

        @Override
        protected void onDraw(Canvas c) {
            Rfb r = rfb;
            if (bmp == null) return;
            if (r != null) {
                int[] fb = r.fb;
                int W = r.width, H = r.height;
                if (W == bmp.getWidth() && H == bmp.getHeight() && fb.length == W * H) {
                    Rect d = new Rect();
                    synchronized (dirtyR) {
                        if (hasDirty) { d.set(dirtyR); hasDirty = false; }
                    }
                    if (!d.isEmpty() && d.intersect(0, 0, W, H)) {
                        bmp.setPixels(fb, d.top * W + d.left, W, d.left, d.top, d.width(), d.height());
                    }
                }
            }
            c.drawBitmap(bmp, m, bmpPaint);
            c.save();
            c.concat(m);
            for (Stroke s : strokes) drawStroke(c, s);
            if (cur != null) drawStroke(c, cur);
            c.restore();
        }

        void drawStroke(Canvas c, Stroke s) {
            ink.setColor(s.color);
            ink.setAlpha(s.hl ? 97 : 255);
            ink.setStrokeWidth(s.width);
            ink.setStrokeCap(s.hl ? Paint.Cap.BUTT : Paint.Cap.ROUND);
            float[] p = s.pts;
            if (s.n <= 2) {
                ink.setStyle(Paint.Style.FILL);
                c.drawCircle(p[0], p[1], s.width / 2, ink);
                ink.setStyle(Paint.Style.STROKE);
                return;
            }
            Path path = new Path();
            path.moveTo(p[0], p[1]);
            for (int i = 2; i < s.n - 2; i += 2)
                path.quadTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
            path.lineTo(p[s.n - 2], p[s.n - 1]);
            c.drawPath(path, ink);
        }

        float fx(float x) { return (x - ox) / scale; }

        float fy(float y) { return (y - oy) / scale; }

        void snapshot() {
            history.add(new ArrayList<>(strokes));
            if (history.size() > 60) history.remove(0);
        }

        boolean undo() {
            if (history.isEmpty()) return false;
            strokes = history.remove(history.size() - 1);
            invalidate();
            return true;
        }

        void clearInk() {
            if (strokes.isEmpty()) return;
            snapshot();
            strokes = new ArrayList<>();
            invalidate();
        }

        boolean hit(Stroke s, float x, float y, float r) {
            float mm = r + s.width / 2;
            if (x < s.minX - mm || x > s.maxX + mm || y < s.minY - mm || y > s.maxY + mm) return false;
            float[] p = s.pts;
            if (s.n <= 2) return Math.hypot(p[0] - x, p[1] - y) < mm;
            for (int i = 0; i < s.n - 2; i += 2) {
                float ax = p[i], ay = p[i + 1], dx = p[i + 2] - ax, dy = p[i + 3] - ay;
                float l = dx * dx + dy * dy;
                float t = l == 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l));
                if (Math.hypot(ax + t * dx - x, ay + t * dy - y) < mm) return true;
            }
            return false;
        }

        void eraseAt(float x, float y) {
            float r = 14 / scale;
            ArrayList<Stroke> keep = new ArrayList<>();
            for (Stroke s : strokes) if (!hit(s, x, y, r)) keep.add(s);
            if (keep.size() != strokes.size()) { strokes = keep; erased = true; invalidate(); }
        }

        @Override
        public boolean onTouchEvent(MotionEvent e) {
            if (bmp == null) return true;
            if (eyeOpen) return control(e);
            return drawTouch(e);
        }

        boolean drawTouch(MotionEvent e) {
            int a = e.getActionMasked();
            int idx = e.getActionIndex();
            if (a == MotionEvent.ACTION_DOWN || a == MotionEvent.ACTION_POINTER_DOWN) {
                int type = e.getToolType(idx);
                if (type == MotionEvent.TOOL_TYPE_STYLUS) penSeen = true;
                if (activeId != -1) return true;
                if (penSeen && type == MotionEvent.TOOL_TYPE_FINGER) return true;
                activeId = e.getPointerId(idx);
                float x = fx(e.getX(idx)), y = fy(e.getY(idx));
                if (tool.equals("eraser")) {
                    eraseBefore = new ArrayList<>(strokes);
                    erased = false;
                    eraseAt(x, y);
                } else {
                    cur = new Stroke();
                    cur.hl = tool.equals("hl");
                    cur.color = color;
                    float w = SIZES[size];
                    cur.width = (cur.hl ? w * 3 + 10 : w) * getResources().getDisplayMetrics().density / scale;
                    cur.add(x, y);
                    invalidate();
                }
                return true;
            }
            int pi = e.findPointerIndex(activeId);
            if (pi < 0) return true;
            if (a == MotionEvent.ACTION_MOVE) {
                for (int h = 0; h < e.getHistorySize(); h++) move(fx(e.getHistoricalX(pi, h)), fy(e.getHistoricalY(pi, h)));
                move(fx(e.getX(pi)), fy(e.getY(pi)));
                invalidate();
            } else if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL
                    || (a == MotionEvent.ACTION_POINTER_UP && e.getPointerId(idx) == activeId)) {
                activeId = -1;
                if (eraseBefore != null) {
                    if (erased) { history.add(eraseBefore); if (history.size() > 60) history.remove(0); }
                    eraseBefore = null;
                } else if (cur != null) {
                    snapshot();
                    strokes.add(cur);
                    cur = null;
                    invalidate();
                }
            }
            return true;
        }

        void move(float x, float y) {
            if (eraseBefore != null) { eraseAt(x, y); return; }
            if (cur == null) return;
            float lx = cur.pts[cur.n - 2], ly = cur.pts[cur.n - 1];
            if (Math.abs(x - lx) + Math.abs(y - ly) > 0.6f / scale) cur.add(x, y);
        }

        int rx(float x) { return Math.round(fx(x)); }

        int ry(float y) { return Math.round(fy(y)); }

        void click(float x, float y, int button) {
            Rfb r = rfb;
            if (r == null) return;
            int X = rx(x), Y = ry(y);
            r.pointer(X, Y, 0);
            r.pointer(X, Y, button);
            r.pointer(X, Y, 0);
        }

        boolean control(MotionEvent e) {
            Rfb r = rfb;
            if (r == null) return true;
            int a = e.getActionMasked();
            switch (a) {
                case MotionEvent.ACTION_DOWN:
                    downX = e.getX();
                    downY = e.getY();
                    downTime = e.getEventTime();
                    dragging = scrolling = longFired = multi = false;
                    r.pointer(rx(downX), ry(downY), 0);
                    if (!rightNext) postDelayed(longPress, 550);
                    break;
                case MotionEvent.ACTION_POINTER_DOWN:
                    removeCallbacks(longPress);
                    multi = true;
                    if (dragging) { r.pointer(rx(e.getX(0)), ry(e.getY(0)), 0); dragging = false; }
                    if (e.getPointerCount() == 2) { scrolling = true; lastScrollY = (e.getY(0) + e.getY(1)) / 2; }
                    break;
                case MotionEvent.ACTION_MOVE:
                    if (scrolling && e.getPointerCount() >= 2) {
                        float y = (e.getY(0) + e.getY(1)) / 2;
                        float step = dp(28);
                        while (y - lastScrollY > step) { wheel(e, 8); lastScrollY += step; }
                        while (lastScrollY - y > step) { wheel(e, 16); lastScrollY -= step; }
                    } else if (!multi && !longFired && !rightNext) {
                        float x = e.getX(), y = e.getY();
                        if (!dragging && Math.hypot(x - downX, y - downY) > slop) {
                            removeCallbacks(longPress);
                            dragging = true;
                            r.pointer(rx(downX), ry(downY), 1);
                        }
                        if (dragging) r.pointer(rx(x), ry(y), 1);
                    }
                    break;
                case MotionEvent.ACTION_UP:
                    removeCallbacks(longPress);
                    if (dragging) {
                        r.pointer(rx(e.getX()), ry(e.getY()), 0);
                    } else if (!multi && !longFired) {
                        if (rightNext) {
                            click(downX, downY, 4);
                            rightNext = false;
                            refresh();
                        } else {
                            click(downX, downY, 1);
                        }
                    }
                    dragging = scrolling = false;
                    break;
                case MotionEvent.ACTION_CANCEL:
                    removeCallbacks(longPress);
                    if (dragging) r.pointer(rx(e.getX()), ry(e.getY()), 0);
                    dragging = scrolling = false;
                    break;
            }
            return true;
        }

        void wheel(MotionEvent e, int mask) {
            Rfb r = rfb;
            if (r == null) return;
            int X = rx((e.getX(0) + e.getX(1)) / 2), Y = ry((e.getY(0) + e.getY(1)) / 2);
            r.pointer(X, Y, mask);
            r.pointer(X, Y, 0);
        }

        // ---------- keyboard ----------

        void toggleKeyboard() {
            InputMethodManager im = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (im == null) return;
            if (keyboardShown) {
                im.hideSoftInputFromWindow(getWindowToken(), 0);
                keyboardShown = false;
            } else {
                requestFocus();
                im.restartInput(this);
                im.showSoftInput(this, InputMethodManager.SHOW_FORCED);
                keyboardShown = true;
            }
        }

        @Override
        public boolean onCheckIsTextEditor() { return true; }

        @Override
        public InputConnection onCreateInputConnection(EditorInfo out) {
            out.inputType = InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS;
            out.imeOptions = EditorInfo.IME_FLAG_NO_EXTRACT_UI | EditorInfo.IME_FLAG_NO_FULLSCREEN | EditorInfo.IME_ACTION_NONE;
            return new BaseInputConnection(this, false) {
                String composing = "";

                void typeDiff(String from, String to) {
                    int p = 0;
                    while (p < from.length() && p < to.length() && from.charAt(p) == to.charAt(p)) p++;
                    for (int i = p; i < from.length(); i++) key(0xff08);
                    to.substring(p).codePoints().forEach(cp -> key(Rfb.keysymFor(cp)));
                }

                @Override
                public boolean setComposingText(CharSequence text, int pos) {
                    String t = text.toString();
                    typeDiff(composing, t);
                    composing = t;
                    return true;
                }

                @Override
                public boolean finishComposingText() {
                    composing = "";
                    return true;
                }

                @Override
                public boolean commitText(CharSequence text, int pos) {
                    typeDiff(composing, text.toString());
                    composing = "";
                    return true;
                }

                @Override
                public boolean deleteSurroundingText(int before, int after) {
                    for (int i = 0; i < Math.max(1, before); i++) key(0xff08);
                    return true;
                }

                @Override
                public boolean sendKeyEvent(KeyEvent ev) {
                    if (ev.getAction() == KeyEvent.ACTION_DOWN) handleKey(ev);
                    return true;
                }
            };
        }

        void key(int sym) {
            Rfb r = rfb;
            if (r != null) r.tapKey(sym);
        }

        void handleKey(KeyEvent ev) {
            int sym;
            switch (ev.getKeyCode()) {
                case KeyEvent.KEYCODE_DEL: sym = 0xff08; break;
                case KeyEvent.KEYCODE_FORWARD_DEL: sym = 0xffff; break;
                case KeyEvent.KEYCODE_ENTER: case KeyEvent.KEYCODE_NUMPAD_ENTER: sym = 0xff0d; break;
                case KeyEvent.KEYCODE_TAB: sym = 0xff09; break;
                case KeyEvent.KEYCODE_ESCAPE: sym = 0xff1b; break;
                case KeyEvent.KEYCODE_DPAD_LEFT: sym = 0xff51; break;
                case KeyEvent.KEYCODE_DPAD_UP: sym = 0xff52; break;
                case KeyEvent.KEYCODE_DPAD_RIGHT: sym = 0xff53; break;
                case KeyEvent.KEYCODE_DPAD_DOWN: sym = 0xff54; break;
                case KeyEvent.KEYCODE_SPACE: sym = 0x20; break;
                default:
                    int u = ev.getUnicodeChar();
                    if (u == 0) return;
                    sym = Rfb.keysymFor(u);
            }
            key(sym);
        }

        @Override
        public boolean onKeyDown(int code, KeyEvent ev) {
            if (code == KeyEvent.KEYCODE_BACK) return super.onKeyDown(code, ev);
            if (rfb == null) return super.onKeyDown(code, ev);
            handleKey(ev);
            return true;
        }
    }
}
