import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, inject, PLATFORM_ID, Service } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { environment } from '../../../environments/environment';

/**
 * Google Analytics 4 via the Measurement Protocol, sent directly with fetch.
 *
 * gtag.js is gone: diagnostics on 2026-12-07 proved it loads, takes over
 * dataLayer and receives events, but never sends a collect request from the
 * browser — while a direct fetch POST to /g/collect lands in the dashboard
 * (verified 2026-12-07, page "ga-debug-probe"). So page views go straight to
 * https://www.google-analytics.com/g/collect, with the same parameters the
 * probe used plus a per-browser client id persisted in localStorage.
 *
 * No-ops entirely when the ID is missing or empty — local dev without the var
 * and SSR never break, and no request ever goes to Google.
 *
 * Page views are sent for the initial load and on every Angular route change.
 * The router's initial navigation runs before this initializer (provideCore is
 * registered first in app.config.ts), so its NavigationEnd is already gone by
 * the time we subscribe. sendPageView remembers the last reported path, so
 * the same URL is never counted twice even if the provider order changes and
 * a NavigationEnd for it arrives.
 */
@Service()
export class GoogleAnalyticsService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private initialized = false;
  private lastSentPath: string | null = null;
  private clientId: string | null = null;

  init(): void {
    if (this.initialized || !isPlatformBrowser(this.platformId)) return;
    const measurementId = environment.gaMeasurementId?.trim();
    if (!measurementId) return;
    this.initialized = true;

    const win = this.document.defaultView;
    if (!win) return;

    this.clientId = this.getOrCreateClientId(win);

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

  /**
   * One stable client id per browser, so repeat visits count as the same
   * user. Stored in localStorage; a fresh id when nothing is stored yet (or
   * storage is unavailable — then it lasts the session only).
   */
  private getOrCreateClientId(win: Window): string {
    const key = 'sadafm_ga_cid';
    try {
      const stored = win.localStorage.getItem(key);
      if (stored) return stored;
      const fresh = this.newClientId();
      win.localStorage.setItem(key, fresh);
      return fresh;
    } catch {
      return this.newClientId();
    }
  }

  private newClientId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `sadafm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }

  private sendPageView(path: string): void {
    const measurementId = environment.gaMeasurementId?.trim();
    const win = this.document.defaultView;
    if (!measurementId || !win || !this.clientId || this.lastSentPath === path) return;
    this.lastSentPath = path;

    const params =
      'v=2&tid=' +
      encodeURIComponent(measurementId) +
      '&cid=' +
      encodeURIComponent(this.clientId) +
      '&en=page_view' +
      '&dl=' +
      encodeURIComponent(win.location.origin + path) +
      '&dt=' +
      encodeURIComponent(this.document.title || path);
    // Fire and forget, exactly the shape the 2026-12-07 probe used: no-cors
    // so the opaque response never throws, keepalive so the hit still goes
    // out if the user navigates away immediately. Failures are silent by
    // design — analytics must never break the app.
    fetch('https://www.google-analytics.com/g/collect?' + params, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
    }).catch(() => undefined);
  }
}
