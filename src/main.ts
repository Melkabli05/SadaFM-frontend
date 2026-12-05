import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { installProductionInspectionDeterrent } from './app/core/utils/production-inspection-deterrent';

installProductionInspectionDeterrent();

bootstrapApplication(App, appConfig).catch(() =>
  console.error('[SadaFM] Application startup failed.'),
);
