package com.teamross.choccofun;
import android.app.Activity; import android.content.Intent; import android.graphics.Color; import android.net.Uri; import android.os.Bundle; import android.view.View; import android.view.WindowManager; import android.webkit.*;
import androidx.webkit.WebViewAssetLoader;
/** Abre o jogo, que mora dentro do APK. Nao usa internet. */
public class Principal extends Activity {
  private WebView tela; private static final String CASA = "appassets.androidplatform.net";
  @Override protected void onCreate(Bundle b) { super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    final WebViewAssetLoader l = new WebViewAssetLoader.Builder().addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
    tela = new WebView(this); tela.setBackgroundColor(Color.BLACK); tela.setOverScrollMode(View.OVER_SCROLL_NEVER); tela.setHapticFeedbackEnabled(false);
    WebSettings s = tela.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false); s.setAllowFileAccess(false); s.setTextZoom(100);
    tela.setWebChromeClient(new WebChromeClient());
    tela.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return l.shouldInterceptRequest(r.getUrl()); }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { Uri u = r.getUrl(); if (CASA.equals(u.getHost())) return false; try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { } return true; }
    });
    setContentView(tela); tela.loadUrl("https://" + CASA + "/jogo/index.html"); }
  @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) tela.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION); }
  @Override protected void onPause() { super.onPause(); tela.onPause(); }
  @Override protected void onResume() { super.onResume(); tela.onResume(); }
  @Override public void onBackPressed() { tela.evaluateJavascript("dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',key:'Escape'}));dispatchEvent(new KeyboardEvent('keyup',{code:'Escape',key:'Escape'}))", null); }
}
