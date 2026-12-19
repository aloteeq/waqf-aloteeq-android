package sa.aloteeq.waqf;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Re-arms the next adhan after reboot, app update, or a time/timezone change. */
public class AdhanBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        AdhanStore.scheduleNext(ctx);
    }
}
