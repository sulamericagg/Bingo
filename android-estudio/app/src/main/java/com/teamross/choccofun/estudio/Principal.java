package com.teamross.choccofun.estudio;
import android.Manifest; import android.app.Activity; import android.content.ClipData; import android.content.Intent; import android.content.pm.PackageManager; import android.graphics.Color; import android.net.Uri; import android.os.Bundle; import android.util.Base64; import android.view.View; import android.view.WindowManager; import android.webkit.*;
import androidx.core.content.FileProvider; import androidx.webkit.WebViewAssetLoader; import com.google.ar.core.ArCoreApk; import java.io.*; import java.util.ArrayList;
/** Abre o Estudio, que mora dentro do APK. Nao usa internet: o que e gravado so sai daqui pelo botao Enviar. */
public class Principal extends Activity {
  private static final String CASA = "appassets.androidplatform.net"; private static final int P_TELA = 1, P_ANDAR = 2, ARQ = 3;
  private WebView tela; private PermissionRequest pedido; private ValueCallback<Uri[]> escolha; private Andar andar; private volatile boolean querAndar; private boolean instalou;
  @Override protected void onCreate(Bundle b) { super.onCreate(b); getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); andar = new Andar(this);
    final WebViewAssetLoader l = new WebViewAssetLoader.Builder().addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
    tela = new WebView(this); tela.setBackgroundColor(Color.BLACK); tela.setOverScrollMode(View.OVER_SCROLL_NEVER); tela.setHapticFeedbackEnabled(false);
    WebSettings s = tela.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false); s.setAllowFileAccess(false); s.setAllowContentAccess(true); s.setTextZoom(100); s.setBlockNetworkLoads(true);
    tela.addJavascriptInterface(new Ponte(), "EstudioNativo");
    tela.setWebChromeClient(new WebChromeClient() {
      @Override public void onPermissionRequest(PermissionRequest r) { runOnUiThread(() -> { if (!CASA.equals(r.getOrigin().getHost())) { r.deny(); return; } ArrayList<String> f = new ArrayList<>(); for (String x : r.getResources()) { String p = para(x); if (p != null && checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) f.add(p); } if (f.isEmpty()) { concede(r); return; } if (pedido != null) pedido.deny(); pedido = r; requestPermissions(f.toArray(new String[0]), P_TELA); }); }
      @Override public void onPermissionRequestCanceled(PermissionRequest r) { if (pedido == r) pedido = null; }
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> c, FileChooserParams p) { if (escolha != null) escolha.onReceiveValue(null); escolha = c; Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"); String m = String.join(",", p.getAcceptTypes()); if (m.contains("image/")) i.setType("image/*"); else if (m.contains("audio/")) i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"audio/*", "video/mp4", "video/webm", "application/ogg"}); try { startActivityForResult(i, ARQ); } catch (Exception e) { escolha = null; c.onReceiveValue(null); } return true; }
    });
    tela.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return l.shouldInterceptRequest(r.getUrl()); }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !CASA.equals(r.getUrl().getHost()); }
      // faltou memoria: o projeto ja estava salvo, entao a tela so abre de novo
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { querAndar = false; tela = null; v.destroy(); recreate(); return true; }
    });
    setContentView(tela); tela.loadUrl("https://" + CASA + "/index.html"); }
  private static String para(String r) { return PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r) ? Manifest.permission.CAMERA : PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r) ? Manifest.permission.RECORD_AUDIO : null; }
  private void concede(PermissionRequest r) { ArrayList<String> o = new ArrayList<>(); for (String x : r.getResources()) { String p = para(x); if (p == null || checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) { r.deny(); return; } o.add(x); } r.grant(o.toArray(new String[0])); }
  @Override public void onRequestPermissionsResult(int c, String[] p, int[] r) { super.onRequestPermissionsResult(c, p, r); if (c == P_TELA && pedido != null) { PermissionRequest q = pedido; pedido = null; concede(q); } if (c == P_ANDAR && querAndar) { if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) andar.liga(); else { andar.estado = "sem_permissao"; querAndar = false; } } }
  @Override protected void onActivityResult(int c, int r, Intent i) { super.onActivityResult(c, r, i); if (c == ARQ && escolha != null) { Uri u = r == RESULT_OK && i != null ? i.getData() : null; escolha.onReceiveValue(u == null ? null : new Uri[]{u}); escolha = null; } }
  /** O que a pagina pode pedir ao celular. So a pagina de dentro do APK roda aqui. */
  private final class Ponte {
    private File arq; private OutputStream sai;
    @JavascriptInterface public String arLiga() { querAndar = true; if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { andar.estado = "abrindo"; runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.CAMERA}, P_ANDAR)); return "abrindo"; } andar.liga(); return andar.estado; }
    @JavascriptInterface public String arPose() { return andar.pose(); }
    @JavascriptInterface public void arDesliga() { querAndar = false; andar.solta(); }
    @JavascriptInterface public void arInstala() { runOnUiThread(() -> { try { ArCoreApk.getInstance().requestInstall(Principal.this, !instalou); instalou = true; } catch (Exception e) { android.util.Log.w("Estudio", "instala: " + e); } }); }
    @JavascriptInterface public synchronized boolean zipComeca(String nome, double tam) { try { if (sai != null) sai.close(); sai = null; File d = new File(getCacheDir(), "envio"); d.mkdirs(); File[] v = d.listFiles(); if (v != null) for (File f : v) f.delete(); if (d.getUsableSpace() < tam + (20 << 20)) return false; String n = String.valueOf(nome).replaceAll("[^A-Za-z0-9-]", ""); n = n.replaceAll("zip$", ""); arq = new File(d, (n.isEmpty() ? "cena" : n.substring(0, Math.min(50, n.length()))) + ".zip"); sai = new BufferedOutputStream(new FileOutputStream(arq), 1 << 18); return true; } catch (IOException e) { return false; } }
    @JavascriptInterface public synchronized boolean zipParte(String b64) { try { if (sai == null) return false; sai.write(Base64.decode(b64, Base64.DEFAULT)); return true; } catch (IOException | IllegalArgumentException e) { return false; } }
    @JavascriptInterface public synchronized void zipEnvia() { try { if (sai == null) return; sai.close(); sai = null; Uri u = FileProvider.getUriForFile(Principal.this, getPackageName() + ".arquivos", arq); Intent i = new Intent(Intent.ACTION_SEND).setType("application/zip").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); i.setClipData(ClipData.newRawUri("", u)); runOnUiThread(() -> startActivity(Intent.createChooser(i, "Enviar a cena"))); } catch (Exception e) { android.util.Log.w("Estudio", "envio: " + e); } }
  }
  @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f && tela != null) tela.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION); }
  @Override protected void onPause() { super.onPause(); andar.solta(); if (querAndar) andar.estado = "abrindo"; if (tela != null) tela.onPause(); }
  @Override protected void onResume() { super.onResume(); if (tela != null) tela.onResume(); if (querAndar && checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) andar.liga(); }
  @Override protected void onDestroy() { andar.solta(); if (tela != null) { tela.destroy(); tela = null; } super.onDestroy(); }
  @Override public void onBackPressed() { if (tela == null) { finish(); return; } tela.evaluateJavascript("globalThis.voltar?voltar():false", r -> { if (!"true".equals(r)) finish(); }); }
}
