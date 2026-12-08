import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sadafm.app',
  appName: 'SadaFM',
  webDir: 'dist/native/www',
  server: {
    hostname: 'localhost',
    iosScheme: 'capacitor',
    androidScheme: 'https',
  },
  plugins: {
    Keyboard: { resize: 'native' },
    StatusBar: { overlaysWebView: true },
  },
};

export default config;
