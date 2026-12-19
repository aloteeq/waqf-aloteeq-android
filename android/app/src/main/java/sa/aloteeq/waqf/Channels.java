package sa.aloteeq.waqf;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;

final class Channels {
    static final String ADHAN = "adhan_playing";
    static final String ALERT = "prayer_alert";
    static final String PRE = "pre_reminder";

    private Channels() {}

    static void ensure(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel adhan = new NotificationChannel(ADHAN, "الأذان", NotificationManager.IMPORTANCE_HIGH);
        adhan.setDescription("يظهر أثناء رفع الأذان مع زر الإيقاف");
        adhan.setSound(null, null);
        adhan.enableVibration(false);
        nm.createNotificationChannel(adhan);
        NotificationChannel alert = new NotificationChannel(ALERT, "تنبيه دخول الوقت", NotificationManager.IMPORTANCE_HIGH);
        alert.setDescription("تنبيه قصير عند دخول وقت الصلاة");
        nm.createNotificationChannel(alert);
        NotificationChannel pre = new NotificationChannel(PRE, "التذكير قبل الأذان", NotificationManager.IMPORTANCE_DEFAULT);
        pre.setDescription("تذكير قبل الأذان بدقائق");
        nm.createNotificationChannel(pre);
    }
}
