package com.sviapp.dehliz;

import android.app.Activity;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;

/** Oyun, uygulamanın içindeki assets/www klasöründen WebView ile açılır (internet gerekmez). */
public class MainActivity extends Activity {
  private static final String START = "https://appassets.androidplatform.net/assets/www/index.html";
  private WebView web;

  @Override
  protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    if (Build.VERSION.SDK_INT >= 28) {
      WindowManager.LayoutParams lp = getWindow().getAttributes();
      lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
      getWindow().setAttributes(lp);
    }
    web = new WebView(this);
    web.setBackgroundColor(Color.rgb(11, 8, 6));
    setContentView(web);

    final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
        .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
        .build();
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    web.addJavascriptInterface(new Object() {
      @JavascriptInterface public void exit() { runOnUiThread(() -> finishAndRemoveTask()); }
    }, "DehlizApp");
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    web.setWebViewClient(new WebViewClient() {
      @Override
      public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        return loader.shouldInterceptRequest(request.getUrl());
      }
    });
    web.setWebChromeClient(new WebChromeClient());
    hideBars();
    if (saved != null) web.restoreState(saved);
    else web.loadUrl(START);
  }

  @SuppressWarnings("deprecation")
  private void hideBars() {
    View d = getWindow().getDecorView();
    d.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
  }

  @Override
  public void onWindowFocusChanged(boolean hasFocus) {
    super.onWindowFocusChanged(hasFocus);
    if (hasFocus) hideBars();
  }

  /** Geri tuşu: oyun kendisi işlerse (duraklat, menüye dön) uygulama kapanmaz. */
  @SuppressWarnings("deprecation")
  @Override
  public void onBackPressed() {
    web.evaluateJavascript("window.kfsBack?window.kfsBack():false", value -> {
      if (!"true".equals(value)) closeApp();
    });
  }

  @SuppressWarnings("deprecation")
  private void closeApp() {
    super.onBackPressed();
  }

  @Override
  protected void onPause() {
    web.evaluateJavascript("window.kfsPause&&window.kfsPause()", null);
    web.onPause();
    super.onPause();
  }

  @Override
  protected void onResume() {
    super.onResume();
    web.onResume();
  }

  @Override
  protected void onSaveInstanceState(Bundle out) {
    super.onSaveInstanceState(out);
    web.saveState(out);
  }
}
