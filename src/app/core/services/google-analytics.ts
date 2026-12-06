import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, inject, PLATFORM_ID, Service } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { environment } from '../../../environments/environment';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * Google Analytics 4 (gtag.js), loaded dynamically from the Measurement ID in
 * the environment (NG_APP_GA_MEASUREMENT_ID via generate-environment.mjs).
 *
 * No-ops entirely when the ID is missing or empty — local dev without the var
 * and SSR never break, and no request ever goes to Google.
 *
 * Page views are sent for the initial load and on every Angular route change.
 * The first config call suppresses gtag's automatic page_view, and the initial
 * load is reported directly: the router's initial navigation runs before this
 * initializer (provideCore is registered first in app.config.ts), so its
 * NavigationEnd is already gone by the time we subscribe. sendPageView
 * remembers the last reported path, so the same URL is never counted twice
 * even if the provider order changes and a NavigationEnd for it arrives.
 */
@Service()
export class GoogleAnalyticsService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private initialized = false;
  private lastSentPath: string | null = null;

  init(): void {
    if (this.initialized || !isPlatformBrowser(this.platformId)) return;
    const measurementId = environment.gaMeasurementId?.trim();
    if (!measurementId) return;
    this.initialized = true;

    const win = this.document.defaultView;
    if (!win) return;

    // Standard gtag.js snippet, installed as a stub before the script loads
    // so early calls queue in dataLayer instead of throwing.
    win.dataLayer = win.dataLayer ?? [];
    win.gtag ??= (...args: unknown[]) => {
      win.dataLayer?.push(args);
    };
    win.gtag('js', new Date());
    win.gtag('config', measurementId, { send_page_view: false });

    const script = this.document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    this.document.head.appendChild(script);

    // The initial navigation already completed before this initializer ran,
    // so report the current page directly instead of waiting for a
    // NavigationEnd that will never come for it.
    this.sendPageView(this.router.url);

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => {
        this.sendPageView(event.urlAfterRedirects);
      });
  }

  private sendPageView(path: string): void {
    const measurementId = environment.gaMeasurementId?.trim();
    const win = this.document.defaultView;
    if (!measurementId || !win || this.lastSentPath === path) return;
    this.lastSentPath = path;
    win.gtag?.('config', measurementId, { page_path: path });
  }
}
