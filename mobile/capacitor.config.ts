import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lumenpdf.app',
  appName: 'Lumen PDF',
  webDir: 'dist',
  backgroundColor: '#0f1014',
  android: { allowMixedContent: false },
  plugins: {
    SplashScreen: { launchShowDuration: 0, backgroundColor: '#ffffff', androidScaleType: 'CENTER_INSIDE', showSpinner: false },
    StatusBar: { overlaysWebView: false, style: 'DARK' },
  },
};

export default config;
