import type { CapacitorConfig } from '@capacitor/cli';

const bloop: CapacitorConfig = {
  appId: 'com.teamross.bloopworld',
  appName: 'Bloop World',
  webDir: 'dist',
  android: {
    backgroundColor: '#0b0620',
  },
  ios: {
    backgroundColor: '#0b0620',
    // conteúdo vai até as bordas (notch/barra do home); o CSS usa env(safe-area-inset-*)
    contentInset: 'never',
    // segurar o dedo num link/imagem não abre a prévia do Safari no meio do jogo
    allowsLinkPreview: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 900,
      backgroundColor: '#0b0620',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_bloop',
      iconColor: '#ff7ad9',
    },
  },
};

// Ouro Truck como aplicativo próprio (docs/OURO-APP.md): outra pasta, outro projeto Android, só os plugins que ele usa
const ouro: CapacitorConfig = {
  appId: 'com.teamross.ourotruck',
  appName: 'Ouro Truck',
  webDir: 'dist-ouro',
  backgroundColor: '#070503',
  includePlugins: ['@capacitor/app', '@capacitor/filesystem', '@capacitor/haptics', '@capacitor/share', '@capacitor/splash-screen', '@capacitor/status-bar'],
  android: { path: 'android-ouro', backgroundColor: '#070503' },
  plugins: { SplashScreen: { launchShowDuration: 700, backgroundColor: '#070503', showSpinner: false } },
};

export default process.env.APP === 'ouro' ? ouro : bloop;
