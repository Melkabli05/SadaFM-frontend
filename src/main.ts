import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { showConsoleBait } from './app/core/utils/console-bait';
import { installProductionInspectionDeterrent } from './app/core/utils/production-inspection-deterrent';

installProductionInspectionDeterrent();
showConsoleBait();

bootstrapApplication(App, appConfig).catch(() =>
  console.error('[SadaFM] Application startup failed.'),
);
