package sa.aloteeq.waqf;

import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import org.json.JSONObject;

public class AdhanAlarmReceiver extends BroadcastReceiver {
    private static final long MAX_LATE_MS = 10 * 60 * 1000L;

    @Override
    public void onReceive(Context ctx, Intent intent) {
        try {
            String json = intent.getStringExtra(AdhanStore.EXTRA_ALARM);
            if (json != null) {
                JSONObject a = new JSONObject(json);
                long late = System.currentTimeMillis() - a.getLong("at");
                String kind = a.optString("kind", "adhan");
                String title = a.optString("title", "حان وقت الصلاة");
                String body = a.optString("body", "");
                if (late < MAX_LATE_MS) {
                    if ("adhan".equals(kind)) {
                        Intent svc = new Intent(ctx, AdhanService.class);
                        svc.setAction(AdhanService.ACTION_PLAY);
                        svc.putExtra("sound", a.optString("sound", "public/adhan_ali_mulla.mp3"));
                        svc.putExtra("fade", a.optBoolean("fade", true));
                        svc.putExtra("fadeAt", a.optDouble("fadeAt", 0));
                        svc.putExtra("title", title);
                        svc.putExtra("body", body);
                        ContextCompat.startForegroundService(ctx, svc);
                    } else {
                        notify(ctx, kind, title, body, (int) (a.getLong("at") / 1000 % 100000), a.optString("open", ""));
                    }
                }
            }
        } catch (Exception ignored) {
        } finally {
            AdhanStore.scheduleNext(ctx);
        }
    }

    static void notify(Context ctx, String kind, String title, String body, int id, String action) {
        Channels.ensure(ctx);
        Intent open = new Intent(ctx, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (action != null && !action.isEmpty()) open.putExtra(MainActivity.EXTRA_OPEN, action);
        PendingIntent pi = PendingIntent.getActivity(ctx, 9100 + (id % 500), open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String ch = ("pre".equals(kind) || "note".equals(kind)) ? Channels.PRE : Channels.ALERT;
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, ch)
                .setSmallIcon(R.drawable.ic_stat_adhan)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setContentIntent(pi)
                .setAutoCancel(true)
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setPriority(NotificationCompat.PRIORITY_HIGH);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.notify(id, b.build());
    }
}
