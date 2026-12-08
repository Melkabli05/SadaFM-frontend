import type { CapacitorConfig } from '@capacitor/cli';
import { NATIVE_APP_ID, NATIVE_APP_NAME } from './src/app/core/native/native.constants';

const config: CapacitorConfig = {
  appId: NATIVE_APP_ID,
  appName: NATIVE_APP_NAME,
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
