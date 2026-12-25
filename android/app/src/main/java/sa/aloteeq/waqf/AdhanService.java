package sa.aloteeq.waqf;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** Plays the full adhan on the ALARM audio stream so it is heard even when the phone is on silent. */
public class AdhanService extends Service {
    static final String ACTION_PLAY = "sa.aloteeq.waqf.PLAY";
    static final String ACTION_STOP = "sa.aloteeq.waqf.STOP";
    private static final int NOTIF_ID = 4242;
    private MediaPlayer player;
    private boolean fade = true;
    private float fadeAtMs = 0f;
    private final Handler handler = new Handler(Looper.getMainLooper());
    /** Full volume through the takbeer and the two shahadas, then fades gently to a soft level by the end. */
    private final Runnable ramp = new Runnable() {
        @Override public void run() {
            MediaPlayer p = player;
            if (p == null) return;
            try {
                int dur = p.getDuration();
                if (dur > 0) {
                    float pos = p.getCurrentPosition();
                    float start = fadeAtMs > 0 && fadeAtMs < dur ? fadeAtMs : dur * FULL_PART;
                    float v = 1f;
                    if (pos > start) {
                        float k = Math.min(1f, (pos - start) / (dur - start));
                        v = 1f - (1f - MIN_VOL) * (float) Math.pow(k, 0.6);
                    }
                    p.setVolume(v, v);
                }
            } catch (Exception ignored) {}
            handler.postDelayed(this, 250);
        }
    };
    private static final float FULL_PART = 0.30f;
    private static final float MIN_VOL = 0.12f;

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_STOP.equals(action)) {
            stopAll();
            return START_NOT_STICKY;
        }
        String title = intent != null ? intent.getStringExtra("title") : null;
        String body = intent != null ? intent.getStringExtra("body") : null;
        String sound = intent != null ? intent.getStringExtra("sound") : null;
        if (title == null) title = "حان وقت الصلاة";
        if (body == null) body = "";
        if (sound == null) sound = "public/adhan_ali_mulla.mp3";
        fade = intent == null || intent.getBooleanExtra("fade", true);
        fadeAtMs = intent != null ? (float) (intent.getDoubleExtra("fadeAt", 0) * 1000) : 0f;

        Channels.ensure(this);
        Notification n = buildNotification(title, body);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceCompat.startForeground(this, NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIF_ID, n);
        }
        play(sound);
        return START_NOT_STICKY;
    }

    private Notification buildNotification(String title, String body) {
        Intent stop = new Intent(this, AdhanService.class).setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(this, 1, stop,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent openPi = PendingIntent.getActivity(this, 2, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, Channels.ADHAN)
                .setSmallIcon(R.drawable.ic_stat_adhan)
                .setContentTitle(title)
                .setContentText(body)
                .setContentIntent(openPi)
                .setDeleteIntent(stopPi)
                .addAction(0, "إيقاف الأذان", stopPi)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .build();
    }

    private File cachedSound(String assetPath) throws Exception {
        File out = new File(getCacheDir(), assetPath.replace('/', '_'));
        if (out.exists() && out.length() > 0) return out;
        try (InputStream in = getAssets().open(assetPath); OutputStream os = new FileOutputStream(out)) {
            byte[] buf = new byte[16384];
            int r;
            while ((r = in.read(buf)) > 0) os.write(buf, 0, r);
        }
        return out;
    }

    private void play(String assetPath) {
        releasePlayer();
        try {
            File f = cachedSound(assetPath);
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build());
            player.setWakeMode(getApplicationContext(), PowerManager.PARTIAL_WAKE_LOCK);
            player.setDataSource(f.getAbsolutePath());
            player.setOnCompletionListener(mp -> stopAll());
            player.setOnErrorListener((mp, what, extra) -> { stopAll(); return true; });
            player.prepare();
            player.setVolume(1f, 1f);
            player.start();
            handler.removeCallbacks(ramp);
            if (fade) handler.postDelayed(ramp, 250);
        } catch (Exception e) {
            stopAll();
        }
    }

    private void releasePlayer() {
        handler.removeCallbacks(ramp);
        if (player != null) {
            try { player.stop(); } catch (Exception ignored) {}
            try { player.release(); } catch (Exception ignored) {}
            player = null;
        }
    }

    private void stopAll() {
        releasePlayer();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        releasePlayer();
        super.onDestroy();
    }

    static void stop(Context ctx) {
        ctx.startService(new Intent(ctx, AdhanService.class).setAction(ACTION_STOP));
    }
}
