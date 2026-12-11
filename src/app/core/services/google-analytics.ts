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
 * Session attribution (added 2026-12-11): the first direct-send version sent
 * only v/tid/cid/en/dl/dt, so GA4 recorded the page views but counted 0 users
 * and 0 sessions and left every session "Unassigned" with no source or
 * country (compared 2026-12-11: Vercel 77 visitors / 535 views vs GA4 407
 * views, 0 users, 0 sessions). The Measurement Protocol needs a session id
 * (sid), session count (sct), engagement flag (seg) and engagement time (_et)
 * to build sessions, plus the document referrer (dr) for traffic-source
 * attribution — and GA4 only counts a session when a session_start event
 * arrives for it, so a session_start is sent first whenever a new session
 * begins. Session ids are one per browser session (a new id after 30 minutes
 * of inactivity, the GA4 standard), persisted in localStorage so tabs share
 * it, with in-memory fields as a fallback when storage is unavailable.
 *
 * Custom events (added 2026-12-11): sendEvent() sends any app action —
 * sign_up, login, room_created, room_joined, room_left, message_sent,
 * gif_sent, profile_completed, push_enabled — through the same mechanism,
 * with the same client id and session, plus the event's own parameters.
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

  // In-memory mirror of the session state, used only when localStorage is
  // unavailable. When storage works, the stored values are the source of
  // truth and these fields just mirror them.
  private sessionId: string | null = null;
  private sessionCount = 0;
  private lastActivityAt = 0;
  private pageViewsInSession = 0;

  private static readonly SESSION_TIMEOUT_MS = 30 * 60 * 1000;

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
   * Send any custom event through the same direct Measurement Protocol
   * mechanism as page views: same client id, session id and session count,
   * plus en=<eventName> and the given parameters as ep.<name> values.
   * Never sends a session_start — only page views start sessions. No-op
   * when the measurement id is missing or outside a browser, and never
   * throws, so it is safe to call from any user-action handler.
   */
  sendEvent(eventName: string, params?: Record<string, string | number>): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const measurementId = environment.gaMeasurementId?.trim();
    const win = this.document.defaultView;
    if (!measurementId || !win) return;
    if (!this.clientId) this.clientId = this.getOrCreateClientId(win);

    const session = this.resolveSession(win);
    let query =
      'v=2&tid=' +
      encodeURIComponent(measurementId) +
      '&cid=' +
      encodeURIComponent(this.clientId) +
      '&sid=' +
      encodeURIComponent(session.sessionId) +
      '&sct=' +
      encodeURIComponent(String(session.sessionCount)) +
      '&en=' +
      encodeURIComponent(eventName);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        query += '&ep.' + encodeURIComponent(key) + '=' + encodeURIComponent(String(value));
      }
    }
    this.postCollect(query);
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

  /**
   * Resolve the current GA4 session, mirroring what gtag does: one session id
   * per browser session, a new id after 30 minutes of inactivity, a session
   * count that increments per session, and an engagement time measured since
   * the previous page view. State lives in localStorage so tabs share a
   * session; the in-memory fields are only a fallback when storage is
   * unavailable.
   */
  private resolveSession(win: Window): {
    sessionId: string;
    sessionCount: number;
    engaged: boolean;
    engagementMs: number;
    isNewSession: boolean;
  } {
    const now = Date.now();
    const keys = {
      sid: 'sadafm_ga_sid',
      sct: 'sadafm_ga_sct',
      last: 'sadafm_ga_last',
      pvc: 'sadafm_ga_pvc',
    };

    let sid = this.sessionId;
    let sct = this.sessionCount;
    let last = this.lastActivityAt;
    let pvc = this.pageViewsInSession;
    try {
      const storedSid = win.localStorage.getItem(keys.sid);
      if (storedSid !== null) {
        sid = storedSid;
        sct = Number(win.localStorage.getItem(keys.sct)) || 0;
        last = Number(win.localStorage.getItem(keys.last)) || 0;
        pvc = Number(win.localStorage.getItem(keys.pvc)) || 0;
      }
    } catch {
      // storage unavailable — keep the in-memory fields
    }

    let engagementMs = 0;
    let isNewSession = false;
    if (!sid || now - last > GoogleAnalyticsService.SESSION_TIMEOUT_MS) {
      // New session: the id is the start time in seconds (what gtag sends),
      // the count increments, engagement starts at zero.
      sid = String(Math.floor(now / 1000));
      sct += 1;
      pvc = 0;
      engagementMs = 0;
      isNewSession = true;
    } else {
      engagementMs = Math.max(now - last, 0);
    }
    pvc += 1;

    // A session counts as engaged once it has a second page view or the user
    // spent 10+ seconds on a page — the same thresholds GA4 uses.
    const engaged = pvc >= 2 || engagementMs >= 10_000;

    this.sessionId = sid;
    this.sessionCount = sct;
    this.lastActivityAt = now;
    this.pageViewsInSession = pvc;
    try {
      win.localStorage.setItem(keys.sid, sid);
      win.localStorage.setItem(keys.sct, String(sct));
      win.localStorage.setItem(keys.last, String(now));
      win.localStorage.setItem(keys.pvc, String(pvc));
    } catch {
      // ignore — the in-memory fields carry the session for this tab
    }

    return { sessionId: sid, sessionCount: sct, engaged, engagementMs, isNewSession };
  }

  /**
   * Fire-and-forget POST to /g/collect, exactly the shape the 2026-12-07
   * probe used: no-cors so the opaque response never throws, keepalive so
   * the hit still goes out if the user navigates away immediately. Failures
   * are silent by design — analytics must never break the app.
   */
  private postCollect(params: string): void {
    fetch('https://www.google-analytics.com/g/collect?' + params, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
    }).catch(() => undefined);
  }

  private sendPageView(path: string): void {
    const measurementId = environment.gaMeasurementId?.trim();
    const win = this.document.defaultView;
    if (!measurementId || !win || !this.clientId || this.lastSentPath === path) return;
    this.lastSentPath = path;

    const session = this.resolveSession(win);
    const referrer = this.document.referrer?.trim();

    // GA4 only counts a session when a session_start event arrives for it,
    // so start the session explicitly before its first page view.
    if (session.isNewSession) {
      this.postCollect(
        'v=2&tid=' +
          encodeURIComponent(measurementId) +
          '&cid=' +
          encodeURIComponent(this.clientId) +
          '&sid=' +
          encodeURIComponent(session.sessionId) +
          '&sct=' +
          encodeURIComponent(String(session.sessionCount)) +
          '&en=session_start',
      );
    }

    const params =
      'v=2&tid=' +
      encodeURIComponent(measurementId) +
      '&cid=' +
      encodeURIComponent(this.clientId) +
      '&sid=' +
      encodeURIComponent(session.sessionId) +
      '&sct=' +
      encodeURIComponent(String(session.sessionCount)) +
      '&seg=' +
      (session.engaged ? '1' : '0') +
      '&_et=' +
      encodeURIComponent(String(session.engagementMs)) +
      '&en=page_view' +
      '&dl=' +
      encodeURIComponent(win.location.origin + path) +
      (referrer ? '&dr=' + encodeURIComponent(referrer) : '') +
      '&dt=' +
      encodeURIComponent(this.document.title || path);
    this.postCollect(params);
  }
}
