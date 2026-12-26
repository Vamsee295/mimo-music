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
    /** Android had closed Mimo to free memory, and you came back to it: carry on where you were, without the logo. */
    private boolean restored = false;
    private boolean pageGone = false; // the page died while Mimo was off screen: rebuild when it's opened
    private boolean onScreen = false;
    private volatile boolean drawn = false; // the page has something to show

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        restored = savedInstanceState != null; // only then does Android hand back a saved state
        registerPlugin(MimoMediaPlugin.class); // "Now playing" notification + lock-screen controls
        registerPlugin(GoogleSignInPlugin.class); // "Continue with Google"
        registerPlugin(UpdatePlugin.class); // new versions, from inside the app
        super.onCreate(savedInstanceState);
        rebuilding = false;
        holdLaunchScreen(splash);
        // pulling past the end stretched the whole screen, tab bar and player included
        getBridge().getWebView().setOverScrollMode(android.view.View.OVER_SCROLL_NEVER);
        // Listen Together / auto-advance starts audio from async Realtime or queue events outside a tap gesture
        getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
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

    /** For the page, readable before its first paint (window.MimoStart; see layout.tsx and lib/native.ts comeBack). */
    class Start {
        @android.webkit.JavascriptInterface
        public boolean restored() {
            return restored;
        }

        /** The page you were on shows again: take Android's launch screen away. */
        @android.webkit.JavascriptInterface
        public void ready() {
            drawn = true;
        }
    }

    private boolean started = false; // the page's launch animation is running
    private static boolean openedBefore = false; // by this process: then it's a reopening, not a cold start

    /** Android's launch screen stays until the page can draw its own, then the page carries on from the same picture.
     *  Reopened after being swiped away (the process still running), Android never reports the end of its launch screen:
     *  the page then starts by itself. Waiting for that report froze the logo for 4.5 seconds. */
    private void holdLaunchScreen(SplashScreen splash) {
        WebView page = getBridge().getWebView();
        final boolean reopened = openedBefore;
        openedBefore = true;
        splash.setKeepOnScreenCondition(() -> !drawn);
        splash.setOnExitAnimationListener((view) -> {
            if (started || restored) {
                started = true;
                view.remove();
                return;
            }
            started = true;
            // Android 12+ is playing the waves (launch_anim.xml): let them finish, then the page goes on from that picture
            long since = view.getIconAnimationStartMillis();
            boolean played = Build.VERSION.SDK_INT >= 31 && since > 0;
            long left = played ? since + view.getIconAnimationDurationMillis() - System.currentTimeMillis() : 0; // clock time, unlike most of Android
            page.postDelayed(() -> startPage(page, played ? "waves" : "quick", () ->
                // same picture underneath: a short fade hides that the page needs a moment to show it
                view.getView().animate().alpha(0).setStartDelay(60).setDuration(120).withEndAction(view::remove)), Math.max(0, Math.min(left, 1000)));
        });
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageCommitVisible(WebView webView, String url) {
                whenFullHeight(webView, 20);
            }

            /** Capacitor lays the page out above the navigation bar first and full height a moment later: the logo jumped. */
            private void whenFullHeight(WebView webView, int tries) {
                if (getWindow().getDecorView().getPaddingBottom() > 0 && tries > 0) {
                    webView.postDelayed(() -> whenFullHeight(webView, tries - 1), 16);
                    return;
                }
                webView.postVisualStateCallback(1, new WebView.VisualStateCallback() {
                    @Override
                    public void onComplete(long id) {
                        if (restored) return; // waits for Start.ready()
                        drawn = true;
                        // a cold start reports within about 0.2 s; nothing by then = it won't
                        page.postDelayed(() -> {
                            if (started) return;
                            started = true;
                            startPage(page, "quick", () -> {});
                        }, reopened ? 0 : 350);
                    }
                });
            }
        });
        // never trap anyone behind it
        page.postDelayed(() -> drawn = true, 4000);
    }

    /** Start the page's launch animation (how: see html[data-waves] / html[data-quick] in globals.css), call back once it
     *  shows, and let the app behind it be drawn when the name is up. */
    private void startPage(WebView page, String how, Runnable shown) {
        page.evaluateJavascript(
            "(function(d){d." + how + "='1';delete d.hold;setTimeout(function(){delete d.cover}," + ("waves".equals(how) ? 450 : 650) + ")})(document.documentElement.dataset)",
            done -> page.postVisualStateCallback(2, new WebView.VisualStateCallback() {
                @Override
                public void onComplete(long id) {
                    shown.run();
                }
            }));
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
