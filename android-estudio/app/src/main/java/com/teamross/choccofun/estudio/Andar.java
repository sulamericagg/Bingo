package com.teamross.choccofun.estudio;
import android.Manifest; import android.app.Activity; import android.content.pm.PackageManager; import android.opengl.*; import android.util.DisplayMetrics; import android.view.Display;
import com.google.ar.core.*; import java.util.EnumSet; import java.util.Locale;
/** Onde o celular esta na sala, pelo ARCore. A imagem da camera so serve para medir: nao e guardada nem mostrada. */
final class Andar implements Runnable {
  // nao, falta, sem_permissao, abrindo, procurando, ok, erro
  volatile String estado = "nao"; private volatile String pose = ""; private volatile boolean vivo; private Thread linha; private final Activity a;
  Andar(Activity a) { this.a = a; }
  String pose() { return estado.equals("ok") ? "ok," + pose : estado; }
  synchronized void liga() { if (linha != null && linha.isAlive() && vivo) return; solta(); vivo = true; estado = "abrindo"; linha = new Thread(this, "andar"); linha.start(); }
  /** espera a camera ser devolvida: logo depois a camera da frente pode ser pedida */
  synchronized void solta() { vivo = false; Thread t = linha; linha = null; if (t != null && t != Thread.currentThread()) try { t.join(2500); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } estado = "nao"; }
  private boolean temServico() { try { a.getPackageManager().getPackageInfo("com.google.ar.core", 0); return true; } catch (PackageManager.NameNotFoundException e) { return false; } }
  @Override public void run() {
    EGLDisplay d = EGL14.EGL_NO_DISPLAY; EGLContext c = EGL14.EGL_NO_CONTEXT; EGLSurface s = EGL14.EGL_NO_SURFACE; Session ss = null; String fim = null;
    try {
      ArCoreApk.Availability v = ArCoreApk.getInstance().checkAvailability(a); for (int i = 0; i < 25 && v.isTransient() && vivo; i++) { Thread.sleep(200); v = ArCoreApk.getInstance().checkAvailability(a); }
      if (!vivo) return; if (v == ArCoreApk.Availability.UNSUPPORTED_DEVICE_NOT_CAPABLE) { fim = "nao"; return; }
      if (v != ArCoreApk.Availability.SUPPORTED_INSTALLED && (v == ArCoreApk.Availability.SUPPORTED_NOT_INSTALLED || v == ArCoreApk.Availability.SUPPORTED_APK_TOO_OLD || !temServico())) { fim = "falta"; return; }
      if (a.checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { fim = "sem_permissao"; return; }
      d = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY); int[] n = new int[2]; if (!EGL14.eglInitialize(d, n, 0, n, 1)) throw new IllegalStateException("egl");
      EGLConfig[] cf = new EGLConfig[1]; EGL14.eglChooseConfig(d, new int[]{EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, EGL14.EGL_SURFACE_TYPE, EGL14.EGL_PBUFFER_BIT, EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_NONE}, 0, cf, 0, 1, n, 0); if (n[0] < 1) throw new IllegalStateException("egl config");
      c = EGL14.eglCreateContext(d, cf[0], EGL14.EGL_NO_CONTEXT, new int[]{EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE}, 0); s = EGL14.eglCreatePbufferSurface(d, cf[0], new int[]{EGL14.EGL_WIDTH, 4, EGL14.EGL_HEIGHT, 4, EGL14.EGL_NONE}, 0); if (!EGL14.eglMakeCurrent(d, s, s, c)) throw new IllegalStateException("egl current");
      int[] t = new int[1]; GLES20.glGenTextures(1, t, 0); GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, t[0]); GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR); GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
      ss = new Session(a); Config g = new Config(ss); g.setUpdateMode(Config.UpdateMode.BLOCKING); g.setPlaneFindingMode(Config.PlaneFindingMode.DISABLED); g.setLightEstimationMode(Config.LightEstimationMode.DISABLED); g.setFocusMode(Config.FocusMode.AUTO); ss.configure(g); ss.setCameraTextureName(t[0]);
      Display tela = a.getWindowManager().getDefaultDisplay(); DisplayMetrics m = new DisplayMetrics(); tela.getRealMetrics(m); int giro = tela.getRotation(); ss.setDisplayGeometry(giro, m.widthPixels, m.heightPixels); ss.resume(); estado = "procurando"; float[] p = new float[3], q = new float[4];
      while (vivo) { int r = tela.getRotation(); if (r != giro) { giro = r; tela.getRealMetrics(m); ss.setDisplayGeometry(giro, m.widthPixels, m.heightPixels); }
        Camera k = ss.update().getCamera(); if (k.getTrackingState() == TrackingState.TRACKING) { Pose o = k.getDisplayOrientedPose(); o.getTranslation(p, 0); o.getRotationQuaternion(q, 0); pose = String.format(Locale.US, "%.5f,%.5f,%.5f,%.6f,%.6f,%.6f,%.6f", p[0], p[1], p[2], q[0], q[1], q[2], q[3]); estado = "ok"; } else estado = "procurando"; }
    } catch (InterruptedException e) { Thread.currentThread().interrupt(); } catch (Throwable e) { android.util.Log.w("Estudio", "ARCore: " + e); fim = "erro"; }
    finally { if (ss != null) { try { ss.pause(); } catch (Throwable e) { } try { ss.close(); } catch (Throwable e) { } }
      if (d != EGL14.EGL_NO_DISPLAY) { EGL14.eglMakeCurrent(d, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT); if (s != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(d, s); if (c != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(d, c); EGL14.eglReleaseThread(); }
      if (fim != null && vivo) { estado = fim; vivo = false; } }
  }
}
