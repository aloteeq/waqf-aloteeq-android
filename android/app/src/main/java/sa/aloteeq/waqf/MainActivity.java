package sa.aloteeq.waqf;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import androidx.activity.EdgeToEdge;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    static final String EXTRA_OPEN = "waqf_open";
    static volatile String launchAction = "";

    private void readAction(android.content.Intent i) {
        if (i == null) return;
        String a = i.getStringExtra(EXTRA_OPEN);
        if (a != null && !a.isEmpty()) { launchAction = a; i.removeExtra(EXTRA_OPEN); }
    }

    @Override
    protected void onNewIntent(android.content.Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        readAction(intent);
    }

    private static final int BG = Color.parseColor("#F7F6F2");

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AdhanNativePlugin.class);
        readAction(getIntent());
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        getWindow().getDecorView().setBackgroundColor(BG);
        applyBars();

        View root = findViewById(android.R.id.content);
        root.setBackgroundColor(BG);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(root);
    }

    private void applyBars() {
        if (android.os.Build.VERSION.SDK_INT >= 29) {
            getWindow().setNavigationBarContrastEnforced(false);
            getWindow().setStatusBarContrastEnforced(false);
        }
        WindowInsetsControllerCompat ctl = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        ctl.setAppearanceLightStatusBars(true);
        ctl.setAppearanceLightNavigationBars(true);
    }

    @Override
    public void onResume() {
        super.onResume();
        getWindow().getDecorView().postDelayed(this::applyBars, 300);
        getWindow().getDecorView().postDelayed(this::applyBars, 1500);
    }
}
