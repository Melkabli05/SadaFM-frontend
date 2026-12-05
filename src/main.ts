import { isDevMode } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { installProductionInspectionDeterrent } from './app/core/utils/production-inspection-deterrent';

if (!isDevMode()) {
  installProductionInspectionDeterrent();
  console.info('%c👀 You found the SadaFM backstage!', 'color: #0756d8; font-size: 16px; font-weight: 700;');
  console.info('Curiosity is welcome. Please keep it kind: inspect only your own data and never access someone else’s account.');
}

bootstrapApplication(App, appConfig).catch(() =>
  console.error('[SadaFM] Application startup failed.'),
);
