package com.mimo.music;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    /** true while the screen is being rebuilt after the page died (MimoMediaPlugin keeps the playback service) */
    static volatile boolean rebuilding = false;
    private boolean pageGone = false; // the page died while Mimo was off screen: rebuild when it's opened
    private boolean onScreen = false;
    private volatile boolean drawn = false; // the page has something to show

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        registerPlugin(MimoMediaPlugin.class); // "Now playing" notification + lock-screen controls
        super.onCreate(savedInstanceState);
        rebuilding = false;
        holdLaunchScreen(splash);
        // pulling past the end stretched the whole screen, tab bar and player included
        getBridge().getWebView().setOverScrollMode(android.view.View.OVER_SCROLL_NEVER);
        // Android 13+: ask once to show the "Now playing" notification (music plays either way)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, new String[] { Manifest.permission.POST_NOTIFICATIONS }, 1);
        }

        // The page runs in a separate WebView process that Android may kill (low memory, or it crashed). Left
        // unhandled, that takes the whole app down. On screen, the screen is rebuilt at once with a fresh WebView and
        // the page carries on the song it was playing (PlayerBar "resumeAfterCrash"). Off screen (another app in
        // front, the usual case: that app needed the memory) a rebuilt page could not play anyway, so Mimo marks the
        // music paused and rebuilds when it's opened again, continuing the song then.
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public boolean onRenderProcessGone(WebView webView, RenderProcessGoneDetail detail) {
                Log.w("Mimo", "WebView page process gone (crashed: " + (Build.VERSION.SDK_INT >= 26 && detail.didCrash()) + "), on screen: " + onScreen);
                MimoMediaPlugin.onPageLost();
                if (onScreen) rebuild();
                else pageGone = true;
                return true; // handled: keep the app alive
            }
        });
    }

    /** Android's launch screen stays until the page can draw its own (the same frame in the same place), then the page is
     *  told to start its animation. Without this there was a black flash in between. */
    private void holdLaunchScreen(SplashScreen splash) {
        splash.setKeepOnScreenCondition(() -> !drawn);
        splash.setOnExitAnimationListener((view) -> {
            view.remove();
            getBridge().getWebView().evaluateJavascript("delete document.documentElement.dataset.hold", null);
        });
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageCommitVisible(WebView webView, String url) {
                webView.postVisualStateCallback(1, new WebView.VisualStateCallback() {
                    @Override
                    public void onComplete(long id) {
                        drawn = true;
                    }
                });
            }
        });
        // never trap anyone behind it
        getBridge().getWebView().postDelayed(() -> drawn = true, 4000);
    }

    private void rebuild() {
        pageGone = false;
        rebuilding = true;
        runOnUiThread(this::recreate);
    }

    @Override
    public void onResume() {
        super.onResume();
        onScreen = true;
        if (pageGone) rebuild();
        else MimoMediaPlugin.ensureService();
    }

    @Override
    public void onPause() {
        onScreen = false;
        super.onPause();
    }
}
