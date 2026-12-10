package com.qalami.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/** Home-screen widget: today's study tasks, the next class and the minutes studied today. The app sends the data. */
public class Widget extends AppWidgetProvider {
    static final int[] TASKS = { R.id.w_t0, R.id.w_t1, R.id.w_t2, R.id.w_t3 };
    static final String TICK = "com.qalami.app.WTICK.";

    @Override
    public void onReceive(Context c, Intent in) {
        String a = in.getAction();
        if (a != null && a.startsWith(TICK)) {
            try {
                android.content.SharedPreferences p = c.getSharedPreferences("widget", Context.MODE_PRIVATE);
                JSONObject d = new JSONObject(p.getString("data", "{}"));
                JSONObject t = d.getJSONArray("tasks").getJSONObject(in.getIntExtra("i", -1));
                boolean done = !t.optBoolean("d");
                t.put("d", done);
                JSONArray ticks = new JSONArray(p.getString("ticks", "[]"));
                ticks.put(new JSONObject().put("id", t.optString("id")).put("d", done));
                p.edit().putString("data", d.toString()).putString("ticks", ticks.toString()).apply();
                AppWidgetManager m = AppWidgetManager.getInstance(c);
                for (int id : m.getAppWidgetIds(new ComponentName(c, Widget.class))) m.updateAppWidget(id, build(c));
            } catch (Exception ignored) { }
            return;
        }
        super.onReceive(c, in);
    }

    /** the ticks made on the widget since the app last looked, then forget them */
    static String takeTicks(Context c) {
        android.content.SharedPreferences p = c.getSharedPreferences("widget", Context.MODE_PRIVATE);
        String t = p.getString("ticks", "[]");
        p.edit().remove("ticks").apply();
        return t;
    }

    static void save(Context c, String json) {
        c.getSharedPreferences("widget", Context.MODE_PRIVATE).edit().putString("data", json).apply();
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, Widget.class));
        if (ids.length > 0) for (int id : ids) m.updateAppWidget(id, build(c));
    }

    static String today() {
        Calendar k = Calendar.getInstance();
        return String.format(java.util.Locale.US, "%04d-%02d-%02d", k.get(Calendar.YEAR), k.get(Calendar.MONTH) + 1, k.get(Calendar.DAY_OF_MONTH));
    }

    static String ar(String s) {
        StringBuilder b = new StringBuilder();
        for (char ch : s.toCharArray()) b.append(ch >= '0' && ch <= '9' ? (char) ('٠' + (ch - '0')) : ch);
        return b.toString();
    }

    static RemoteViews build(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(c, 7, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        JSONObject d;
        try { d = new JSONObject(c.getSharedPreferences("widget", Context.MODE_PRIVATE).getString("data", "{}")); } catch (Exception e) { d = new JSONObject(); }
        boolean fresh = today().equals(d.optString("day"));
        JSONArray t = fresh ? d.optJSONArray("tasks") : null;
        int n = t == null ? 0 : Math.min(TASKS.length, t.length());
        for (int i = 0; i < TASKS.length; i++) {
            if (i < n) {
                JSONObject o = t.optJSONObject(i);
                boolean done = o != null && o.optBoolean("d");
                String s = (done ? "✓  " : "○  ") + (o == null ? "" : o.optString("t"));
                v.setTextViewText(TASKS[i], s);
                v.setTextColor(TASKS[i], done ? 0xff9aa3b5 : 0xff1f2937);
                v.setViewVisibility(TASKS[i], View.VISIBLE);
                // tap a task to tick it here; the app picks the change up next time it opens
                String tid = o == null ? "" : o.optString("id");
                if (!tid.isEmpty()) {
                    Intent tick = new Intent(c, Widget.class).setAction(TICK + i).putExtra("i", i);
                    v.setOnClickPendingIntent(TASKS[i], PendingIntent.getBroadcast(c, 100 + i, tick, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
                }
            } else v.setViewVisibility(TASKS[i], View.GONE);
        }
        if (n == 0) {
            v.setTextViewText(TASKS[0], fresh ? "ما عليك شي اليوم 🎉" : "افتح قلمي عشان تتحدّث مهام اليوم");
            v.setTextColor(TASKS[0], 0xff8a93a6);
            v.setViewVisibility(TASKS[0], View.VISIBLE);
        }
        int more = fresh ? d.optInt("more") : 0;
        v.setViewVisibility(R.id.w_more, more > 0 ? View.VISIBLE : View.GONE);
        if (more > 0) v.setTextViewText(R.id.w_more, "و" + ar(String.valueOf(more)) + " غيرها");
        v.setTextViewText(R.id.w_mins, fresh ? "ذاكرت " + d.optString("mins") + (d.optString("streak").isEmpty() || "٠".equals(d.optString("streak")) ? "" : " · " + d.optString("streak") + " 🔥") : "");
        // the next class from the timetable (Sunday to Thursday)
        Calendar k = Calendar.getInstance();
        int dow = k.get(Calendar.DAY_OF_WEEK) - 1, now = k.get(Calendar.HOUR_OF_DAY) * 60 + k.get(Calendar.MINUTE);
        String label = "", name = "";
        JSONObject days = d.optJSONObject("days");
        if (days != null && dow <= 4) {
            JSONArray row = days.optJSONArray(String.valueOf(dow));
            if (row != null) for (int i = 0; i < row.length(); i++) {
                JSONObject o = row.optJSONObject(i); if (o == null) continue;
                int s = o.optInt("s"), e = o.optInt("e");
                if (now >= s && now < e) { label = "الحين"; name = o.optString("n"); break; }
                if (now < s) { label = "الحصة الجاية · " + ar(String.format(java.util.Locale.US, "%d:%02d", (s / 60 + 11) % 12 + 1, s % 60)); name = o.optString("n"); break; }
            }
        }
        if (name.isEmpty()) { label = "الحصص"; name = days == null ? "سوّ جدول الحصص في قلمي" : "خلصت حصص اليوم ✓"; }
        v.setTextViewText(R.id.w_nextl, label);
        v.setTextViewText(R.id.w_next, name);
        return v;
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, build(c));
    }
}
