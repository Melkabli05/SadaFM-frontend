import { bootstrapApplication } from '@angular/platform-browser';
import { NativeApp } from './app/app.native';
import { nativeAppConfig } from './app/app.native.config';

bootstrapApplication(NativeApp, nativeAppConfig).catch(() =>
  console.error('[SadaFM] Native application startup failed.'),
);
