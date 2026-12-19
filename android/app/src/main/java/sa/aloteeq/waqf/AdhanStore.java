package sa.aloteeq.waqf;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;

/** Stores the upcoming adhan list and keeps exactly one system alarm armed for the next one. */
public final class AdhanStore {
    private static final String PREFS = "waqf_adhan";
    private static final String KEY_LIST = "alarms";
    private static final String KEY_ENABLED = "enabled";
    static final String EXTRA_ALARM = "alarm_json";
    private static final int REQ_CODE = 7001;

    private AdhanStore() {}

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void save(Context ctx, boolean enabled, JSONArray alarms) {
        prefs(ctx).edit().putBoolean(KEY_ENABLED, enabled).putString(KEY_LIST, alarms.toString()).apply();
    }

    static boolean canExact(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return am != null && am.canScheduleExactAlarms();
        }
        return true;
    }

    private static PendingIntent firePending(Context ctx, String json) {
        Intent i = new Intent(ctx, AdhanAlarmReceiver.class);
        i.setAction("sa.aloteeq.waqf.ADHAN_ALARM");
        if (json != null) i.putExtra(EXTRA_ALARM, json);
        return PendingIntent.getBroadcast(ctx, REQ_CODE, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Arms the next upcoming alarm. Returns the number of alarms still pending. */
    static int scheduleNext(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return 0;
        am.cancel(firePending(ctx, null));
        SharedPreferences p = prefs(ctx);
        if (!p.getBoolean(KEY_ENABLED, true)) return 0;
        try {
            JSONArray arr = new JSONArray(p.getString(KEY_LIST, "[]"));
            long now = System.currentTimeMillis();
            JSONObject next = null;
            int pending = 0;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                long at = o.getLong("at");
                if (at > now + 1000) {
                    pending++;
                    if (next == null || at < next.getLong("at")) next = o;
                }
            }
            if (next == null) return 0;
            long at = next.getLong("at");
            PendingIntent pi = firePending(ctx, next.toString());
            if (canExact(ctx)) {
                Intent open = new Intent(ctx, MainActivity.class);
                PendingIntent show = PendingIntent.getActivity(ctx, REQ_CODE + 1, open,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), pi);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            }
            return pending;
        } catch (Exception e) {
            return 0;
        }
    }
}
