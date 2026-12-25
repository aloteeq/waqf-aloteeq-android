package sa.aloteeq.waqf;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(
    name = "AdhanNative",
    permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class AdhanNativePlugin extends Plugin {

    @Override
    public void load() {
        Channels.ensure(getContext());
        AdhanStore.scheduleNext(getContext());
    }

    @PluginMethod
    public void setSchedule(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", true);
        JSArray alarms = call.getArray("alarms", new JSArray());
        JSONArray clean = new JSONArray();
        try {
            for (int i = 0; i < alarms.length(); i++) {
                JSONObject o = alarms.getJSONObject(i);
                JSONObject c = new JSONObject();
                c.put("at", o.getLong("at"));
                c.put("kind", o.optString("kind", "adhan"));
                c.put("prayer", o.optString("prayer", ""));
                c.put("title", o.optString("title", ""));
                c.put("body", o.optString("body", ""));
                c.put("sound", o.optString("sound", ""));
                c.put("open", o.optString("open", ""));
                c.put("fade", o.optBoolean("fade", true));
                c.put("fadeAt", o.optDouble("fadeAt", 0));
                clean.put(c);
            }
        } catch (Exception e) {
            call.reject("bad alarms", e);
            return;
        }
        AdhanStore.save(getContext(), enabled, clean);
        int pending = AdhanStore.scheduleNext(getContext());
        JSObject ret = new JSObject();
        ret.put("scheduled", pending);
        ret.put("exactAllowed", AdhanStore.canExact(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean on = call.getBoolean("on", true);
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        call.resolve();
    }

    @PluginMethod
    public void getLaunchAction(PluginCall call) {
        JSObject r = new JSObject();
        r.put("action", MainActivity.launchAction == null ? "" : MainActivity.launchAction);
        MainActivity.launchAction = "";
        call.resolve(r);
    }

    @PluginMethod
    public void stopAdhan(PluginCall call) {
        AdhanService.stop(getContext());
        call.resolve();
    }

    @PluginMethod
    public void testAdhan(PluginCall call) {
        Intent svc = new Intent(getContext(), AdhanService.class);
        svc.setAction(AdhanService.ACTION_PLAY);
        svc.putExtra("sound", call.getString("sound", "public/adhan_ali_mulla.mp3"));
        svc.putExtra("fade", call.getBoolean("fade", true));
        svc.putExtra("fadeAt", call.getDouble("fadeAt", 71.1));
        svc.putExtra("title", call.getString("title", "تجربة الأذان"));
        svc.putExtra("body", "اضغط «إيقاف الأذان» لإيقافه");
        ContextCompat.startForegroundService(getContext(), svc);
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        Context ctx = getContext();
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        boolean optimized = pm != null && !pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        JSObject ret = new JSObject();
        ret.put("notificationsAllowed", NotificationManagerCompat.from(ctx).areNotificationsEnabled());
        ret.put("exactAllowed", AdhanStore.canExact(ctx));
        ret.put("batteryOptimized", optimized);
        ret.put("manufacturer", Build.MANUFACTURER == null ? "" : Build.MANUFACTURER);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notifCallback");
            return;
        }
        if (!NotificationManagerCompat.from(getContext()).areNotificationsEnabled()) {
            openAppNotificationSettings();
        }
        JSObject ret = new JSObject();
        ret.put("granted", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        call.resolve(ret);
    }

    @PermissionCallback
    private void notifCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
        call.resolve(ret);
    }

    private void openAppNotificationSettings() {
        Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
        i.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        startSafe(i, appDetails());
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Intent i = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                    Uri.parse("package:" + getContext().getPackageName()));
            startSafe(i, appDetails());
        }
        call.resolve();
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                Uri.parse("package:" + getContext().getPackageName()));
        startSafe(i, new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
        call.resolve();
    }

    @PluginMethod
    public void openManufacturerSettings(PluginCall call) {
        String[][] candidates = {
            {"com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"},
            {"com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity"},
            {"com.hihonor.systemmanager", "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity"},
            {"com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"},
            {"com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity"},
        };
        for (String[] c : candidates) {
            Intent i = new Intent();
            i.setComponent(new ComponentName(c[0], c[1]));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                getContext().startActivity(i);
                call.resolve();
                return;
            } catch (Exception ignored) {}
        }
        startSafe(appDetails(), null);
        call.resolve();
    }

    private Intent appDetails() {
        return new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + getContext().getPackageName()));
    }

    private void startSafe(Intent primary, Intent fallback) {
        primary.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(primary);
        } catch (Exception e) {
            if (fallback != null) {
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try { getContext().startActivity(fallback); } catch (Exception ignored) {}
            }
        }
    }
}
