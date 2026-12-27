package com.ghocentric.revolution;

import android.app.Activity;
import android.content.pm.ActivityInfo;
import android.view.WindowInsetsController;
import android.os.Bundle;
import android.graphics.Color;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.view.View;
import android.view.WindowInsets;
import android.os.Build;
import com.chaquo.python.PyObject;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;
import org.json.JSONObject;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Local packaged game. No listening socket, browser URL or internet permission. */
public final class MainActivity extends Activity {
    private static final String PAGE = "file:///android_asset/index.html";
    private static final String STRONGHOLD = "file:///android_asset/stronghold.html";
    private boolean worldOpen;
    private volatile boolean requestDeveloper;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private WebView web;
    private PyObject module;
    private PyObject worldModule;

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(38,55,41));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(false);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setAllowFileAccessFromFileURLs(false);
        web.getSettings().setAllowUniversalAccessFromFileURLs(false);
        web.getSettings().setBlockNetworkLoads(true);
        web.getSettings().setJavaScriptCanOpenWindowsAutomatically(false);
        web.getSettings().setSupportMultipleWindows(false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new LocalGame(), "RevolutionNative");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return true;
            }
        });
        if (Build.VERSION.SDK_INT >= 28) {
            android.view.WindowManager.LayoutParams params = getWindow().getAttributes();
            params.layoutInDisplayCutoutMode = android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(params);
        }
        setContentView(web);
        if (Build.VERSION.SDK_INT >= 30) {
            web.setOnApplyWindowInsetsListener((v,insets) -> {
                android.graphics.Insets edges=insets.getInsets(worldOpen ? WindowInsets.Type.displayCutout() : WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
                v.setPadding(edges.left,edges.top,edges.right,edges.bottom);
                return insets;
            });
        }
        openPage(true, false);
    }
    private void openPage(boolean world, boolean developer) {
        if (web == null) return;
        worldOpen = world;
        requestDeveloper = !world && developer && BuildConfig.DEBUG;
        setRequestedOrientation(world ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                if (world) controller.hide(WindowInsets.Type.systemBars());
                else controller.show(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(world ?
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY : 0);
        }
        web.requestApplyInsets();
        web.loadUrl(world ? STRONGHOLD : PAGE);
    }
    private PyObject bridge() {
        if (module == null) {
            if (!Python.isStarted()) Python.start(new AndroidPlatform(getApplicationContext()));
            module = Python.getInstance().getModule("bridge");
            module.callAttr("configure_developer", BuildConfig.DEBUG);
        }
        return module;
    }
    private PyObject worldBridge() {
        if (worldModule == null) {
            if (!Python.isStarted()) Python.start(new AndroidPlatform(getApplicationContext()));
            PyObject candidate = Python.getInstance().getModule("world_game");
            candidate.callAttr("configure", new java.io.File(getFilesDir(), "world_save_v1.json").getAbsolutePath(), BuildConfig.DEBUG);
            worldModule = candidate;
        }
        return worldModule;
    }
    private final class LocalGame {
        @JavascriptInterface public void submitWorld(String id, String request) {
            if (id == null || id.length() > 30 || request == null || request.length() > 4096 || executor.isShutdown()) return;
            executor.execute(() -> {
                String result = null;
                String error = null;
                try { result = worldBridge().callAttr("dispatch_json", request).toJava(String.class); }
                catch (Exception e) { android.util.Log.e("Revolution", "World operation failed", e); error = "World operation failed. Save preserved; reopen the app."; }
                final String js = "window.resolveWorld && window.resolveWorld(" + JSONObject.quote(id) + "," +
                    (result == null ? "null" : JSONObject.quote(result)) + "," +
                    (error == null ? "null" : JSONObject.quote(error)) + ");";
                runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
            });
        }
        @JavascriptInterface public void openCampaign(boolean developer) {
            if (BuildConfig.DEBUG && developer) runOnUiThread(() -> openPage(false, true));
        }
        @JavascriptInterface public void openStronghold() {
            runOnUiThread(() -> openPage(true, false));
        }
        @JavascriptInterface public boolean wantsDeveloper() {
            boolean requested = requestDeveloper;
            requestDeveloper = false;
            return requested;
        }
        @JavascriptInterface public boolean developerBuild() { return BuildConfig.DEBUG; }
        @JavascriptInterface public void submit(String id, String request) {
            if (id == null || id.length() > 30 || request == null || request.length() > 16384) return;
            if (executor.isShutdown()) return;
            executor.execute(() -> {
                String result = null;
                String error = null;
                try { result = bridge().callAttr("dispatch_json", request).toJava(String.class); }
                catch (Exception e) { android.util.Log.e("Revolution", "Game operation failed", e); error = "Game operation failed. Restart or load a new scenario."; }
                final String js = "window.resolveNative(" + JSONObject.quote(id) + "," +
                    (result == null ? "null" : JSONObject.quote(result)) + "," +
                    (error == null ? "null" : JSONObject.quote(error)) + ");";
                runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
            });
        }
    }
    @Override public void onBackPressed() {
        if (web != null) web.evaluateJavascript("window.androidBack && window.androidBack()", null);
    }
    @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onDestroy() {
        executor.shutdownNow();
        if (web != null) {
            web.removeJavascriptInterface("RevolutionNative");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
