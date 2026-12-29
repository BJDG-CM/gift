package com.gifticonkeeper.app;

import android.os.Bundle;
import android.os.SystemClock;
import android.view.WindowManager;

import androidx.core.content.ContextCompat;
import androidx.core.splashscreen.SplashScreen;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final long SPLASH_LIMIT_MS = 2500;

    private boolean contentReady = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        long deadline = SystemClock.uptimeMillis() + SPLASH_LIMIT_MS;
        splash.setKeepOnScreenCondition(() -> !contentReady && SystemClock.uptimeMillis() < deadline);

        // Known before the web layer starts, so no launch frame leaks into recents.
        if (GiftSystemPlugin.isSecure(this)) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);

        registerPlugin(GiftOcrPlugin.class);
        registerPlugin(GiftSystemPlugin.class);
        super.onCreate(savedInstanceState);
        getBridge().getWebView().setBackgroundColor(ContextCompat.getColor(this, R.color.splash_background));
    }

    /** Called when the first screen has been drawn. */
    void onContentReady() {
        contentReady = true;
    }
}
