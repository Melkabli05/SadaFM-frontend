import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { nativeAppConfig } from './app/app.native.config';

bootstrapApplication(App, nativeAppConfig).catch(() =>
  console.error('[SadaFM] Native application startup failed.'),
);
