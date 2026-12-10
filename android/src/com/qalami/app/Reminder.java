package com.qalami.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.util.Iterator;

/** Homework reminders: stored in prefs, set as alarms, shown as notifications. Survives a restart. */
public class Reminder extends BroadcastReceiver {
    static final String CH = "homework";

    static SharedPreferences store(Context c) { return c.getSharedPreferences("reminders", Context.MODE_PRIVATE); }

    static PendingIntent pi(Context c, String key, String title, String text) {
        Intent i = new Intent(c, Reminder.class).setAction("com.qalami.app.REMIND." + key);
        i.putExtra("key", key).putExtra("title", title).putExtra("text", text);
        return PendingIntent.getBroadcast(c, key.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void set(Context c, String key, long when, String title, String text) {
        try {
            JSONObject o = new JSONObject().put("when", when).put("title", title).put("text", text);
            store(c).edit().putString(key, o.toString()).apply();
            arm(c, key, when, title, text);
        } catch (Exception ignored) { }
    }

    static void arm(Context c, String key, long when, String title, String text) {
        if (when <= System.currentTimeMillis()) return;
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pi(c, key, title, text));
    }

    static void cancel(Context c, String key) {
        store(c).edit().remove(key).apply();
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(pi(c, key, "", ""));
    }

    /** Set all saved alarms again (after the device restarts, or when the app opens). */
    static void rearm(Context c) {
        SharedPreferences s = store(c);
        Iterator<String> it = s.getAll().keySet().iterator();
        while (it.hasNext()) {
            String k = it.next();
            try {
                JSONObject o = new JSONObject(s.getString(k, "{}"));
                long w = o.optLong("when");
                if (w < System.currentTimeMillis() - 86400000L) { s.edit().remove(k).apply(); continue; }
                arm(c, k, w, o.optString("title"), o.optString("text"));
            } catch (Exception ignored) { }
        }
    }

    @Override
    public void onReceive(Context c, Intent in) {
        String a = in.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(a)) { rearm(c); return; }
        if (a == null || !a.startsWith("com.qalami.app.REMIND.")) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (android.os.Build.VERSION.SDK_INT >= 26)
            nm.createNotificationChannel(new NotificationChannel(CH, "الواجبات", NotificationManager.IMPORTANCE_HIGH));
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        String k0 = in.getStringExtra("key");
        // open the right page: the weekly report, the exam plan, or the homework list
        String view = k0 == null ? null : k0.startsWith("weekly") ? "report" : k0.startsWith("plan-") ? "plan" : k0.startsWith("hw-") ? "hw" : null;
        if (view != null) open.setData(android.net.Uri.parse(MainActivity.HOME + "?v=" + view));
        PendingIntent tap = PendingIntent.getActivity(c, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = android.os.Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_notify).setContentTitle(in.getStringExtra("title")).setContentText(in.getStringExtra("text"))
                .setStyle(new Notification.BigTextStyle().bigText(in.getStringExtra("text")))
                .setAutoCancel(true).setContentIntent(tap);
        String key = in.getStringExtra("key");
        nm.notify(key == null ? 0 : key.hashCode(), b.build());
        if (key != null) store(c).edit().remove(key).apply();
    }
}
