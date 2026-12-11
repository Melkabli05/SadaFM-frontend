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
 * Full event set (added 2026-12-11): first_visit fires once per browser
 * when no client id existed before; user_engagement fires when the page is
 * hidden or unloaded with the accumulated foreground time; scroll fires once
 * per page at 90% depth; click fires for outbound links only; form_start and
 * form_submit fire for every form through delegated document listeners; all
 * other app actions are wired at their call sites and call sendEvent().
 * None of these is automatic the way gtag.js enhanced measurement would be
 * — gtag.js never sent from this browser, so every one is wired by hand.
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
  // User properties (native/target language, level) persisted so they ride
  // on every hit as up.<name> until cleared on sign-out. No PII is stored.
  private userProperties: Record<string, string> | null = null;
  private lastSentPath: string | null = null;
  private clientId: string | null = null;

  // True when the client id was created fresh for this browser: the next new
  // session is a first visit. Set by getOrCreateClientId, consumed by
  // sendPageView once the session_start for that session has gone out.
  private firstVisitPending = false;

  // Foreground engagement clock for user_engagement: started in init, the
  // accumulated milliseconds are reported when the page is hidden or
  // unloaded, then the clock restarts if the page is visible again.
  private engagementStartMs = 0;
  private engagementAccumulatedMs = 0;

  // Path the 90% scroll event already fired for; re-arms on navigation
  // because sendPageView changes lastSentPath.
  private scrollReportedForPath: string | null = null;

  // Forms that already fired form_start, so the first interaction per form
  // is counted once. WeakSet: a form element is dropped with its page.
  private readonly seenForms = new WeakSet<HTMLFormElement>();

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

    // Engagement and enhanced-measurement listeners live here, not in a
    // component: they are global (scroll depth, outbound clicks, any form,
    // tab visibility) and this service is the one file that owns GA4.
    this.startEngagementClock();
    win.addEventListener('scroll', this.onScroll, { passive: true });
    win.addEventListener('pagehide', this.onPageHide);
    this.document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.document.addEventListener('click', this.onDocumentClick);
    this.document.addEventListener('focusin', this.onFormFocusIn);
    this.document.addEventListener('submit', this.onFormSubmit, true);
    this.destroyRef.onDestroy(() => {
      win.removeEventListener('scroll', this.onScroll);
      win.removeEventListener('pagehide', this.onPageHide);
      this.document.removeEventListener('visibilitychange', this.onVisibilityChange);
      this.document.removeEventListener('click', this.onDocumentClick);
      this.document.removeEventListener('focusin', this.onFormFocusIn);
      this.document.removeEventListener('submit', this.onFormSubmit, true);
    });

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
    this.postEvent(eventName, session, params);
  }

  /**
   * Set GA4 user properties: persisted in localStorage and appended as
   * up.<name> to every subsequent hit (page views and events), which is how
   * the collect endpoint receives them without gtag.js. Keys must be
   * lowercase snake_case, values are truncated to GA4's 36-char limit.
   * Callers must never pass PII (name, email, user id).
   */
  setUserProperties(props: Record<string, string>): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const win = this.document.defaultView;
    if (!win) return;
    const current = this.loadUserProperties(win);
    let changed = false;
    for (const [key, value] of Object.entries(props)) {
      if (!/^[a-z][a-z0-9_]{0,23}$/.test(key)) continue;
      const clean = value.trim().slice(0, 36);
      if (!clean || current[key] === clean) continue;
      current[key] = clean;
      changed = true;
    }
    if (!changed) return;
    this.userProperties = current;
    try {
      win.localStorage.setItem('sadafm_ga_up', JSON.stringify(current));
    } catch {
      // in-memory copy still rides on hits for this tab
    }
  }

  /** Drop stored user properties, e.g. on sign-out, so the next user on
   *  this browser is not attributed with the previous user's languages. */
  clearUserProperties(): void {
    this.userProperties = {};
    const win = this.document.defaultView;
    if (!win) return;
    try {
      win.localStorage.removeItem('sadafm_ga_up');
    } catch {
      // ignore
    }
  }

  private loadUserProperties(win: Window): Record<string, string> {
    if (this.userProperties) return this.userProperties;
    let parsed: Record<string, string> = {};
    try {
      const raw = win.localStorage.getItem('sadafm_ga_up');
      const value: unknown = raw ? JSON.parse(raw) : null;
      if (value && typeof value === 'object') {
        for (const [key, entry] of Object.entries(value)) {
          if (typeof entry === 'string' && entry) parsed[key] = entry.slice(0, 36);
        }
      }
    } catch {
      parsed = {};
    }
    this.userProperties = parsed;
    return parsed;
  }

  private userPropertyQuery(win: Window): string {
    let query = '';
    for (const [key, value] of Object.entries(this.loadUserProperties(win))) {
      query += '&up.' + encodeURIComponent(key) + '=' + encodeURIComponent(value);
    }
    return query;
  }

  /**
   * Build one Measurement Protocol event hit from the resolved session and
   * post it. Shared by sendEvent and by sendPageView for session_start and
   * first_visit, so every event carries the same client id, session id and
   * session count.
   */
  private postEvent(
    eventName: string,
    session: { sessionId: string; sessionCount: number },
    params?: Record<string, string | number>,
  ): void {
    const measurementId = environment.gaMeasurementId?.trim();
    if (!measurementId || !this.clientId) return;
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
        // Numeric parameters use epn. so GA4 can register them as custom
        // metrics (duration, rooms available, score); strings use ep.
        const prefix = typeof value === 'number' ? '&epn.' : '&ep.';
        query += prefix + encodeURIComponent(key) + '=' + encodeURIComponent(String(value));
      }
    }
    const win = this.document.defaultView;
    if (win) query += this.userPropertyQuery(win);
    this.postCollect(query);
  }

  // --- Engagement (user_engagement) ---------------------------------------

  private startEngagementClock(): void {
    if (this.engagementStartMs === 0) this.engagementStartMs = Date.now();
  }

  private stopEngagementClock(): number {
    if (this.engagementStartMs === 0) return 0;
    const ms = Date.now() - this.engagementStartMs;
    this.engagementStartMs = 0;
    return Math.max(ms, 0);
  }

  /**
   * Report the foreground time accumulated since the last report as a
   * user_engagement event. Short bursts under a second are skipped: they are
   * tab switches, not engagement. The clock restarts afterwards if the page
   * is still visible.
   */
  private flushEngagement(): void {
    const totalMs = this.engagementAccumulatedMs + this.stopEngagementClock();
    this.engagementAccumulatedMs = 0;
    if (totalMs >= 1000) {
      this.sendEvent('user_engagement', { engagement_time_msec: totalMs });
    }
    if (!this.document.hidden) this.startEngagementClock();
  }

  private onVisibilityChange = (): void => {
    if (this.document.hidden) {
      this.engagementAccumulatedMs += this.stopEngagementClock();
      this.flushEngagement();
    } else {
      this.startEngagementClock();
    }
  };

  private onPageHide = (): void => {
    this.flushEngagement();
  };

  // --- Enhanced measurement: scroll, outbound clicks, forms ---------------

  private onScroll = (): void => {
    this.checkScrollDepth();
  };

  /**
   * Once per page, when the user reaches 90% depth — the GA4 scroll
   * definition. Short pages can already be at 90% without scrolling, so
   * sendPageView also schedules a delayed check after each navigation.
   */
  private checkScrollDepth(): void {
    const win = this.document.defaultView;
    if (!win) return;
    if (this.scrollReportedForPath === this.lastSentPath) return;
    const total = this.document.documentElement?.scrollHeight ?? 0;
    if (total <= 0) return;
    const depth = ((win.scrollY + win.innerHeight) / total) * 100;
    if (depth >= 90) {
      this.scrollReportedForPath = this.lastSentPath;
      this.sendEvent('scroll', { percent_scrolled: 90 });
    }
  }

  private onDocumentClick = (event: Event): void => {
    const target = event.target as Element | null;
    const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!anchor) return;
    const href = anchor.getAttribute('href') ?? '';
    if (!href.startsWith('http://') && !href.startsWith('https://')) return;
    const win = this.document.defaultView;
    if (!win) return;
    let url: URL;
    try {
      url = new URL(href, win.location.href);
    } catch {
      return;
    }
    if (url.origin === win.location.origin) return;
    const params: Record<string, string> = {
      link_url: url.href.slice(0, 100),
      link_domain: url.hostname.slice(0, 100),
      outbound: 'true',
    };
    const id = anchor.id?.trim();
    if (id) params['link_id'] = id.slice(0, 100);
    this.sendEvent('click', params);
  };

  private formLabel(form: HTMLFormElement): { form_id: string; form_name: string } {
    const id = form.id?.trim() || form.getAttribute('name')?.trim() || 'unknown';
    const name = form.getAttribute('name')?.trim() || form.id?.trim() || 'unknown';
    return { form_id: id.slice(0, 100), form_name: name.slice(0, 100) };
  }

  private onFormFocusIn = (event: Event): void => {
    const target = event.target as HTMLElement | null;
    const form = target?.closest?.('form') as HTMLFormElement | null;
    if (!form || this.seenForms.has(form)) return;
    this.seenForms.add(form);
    this.sendEvent('form_start', this.formLabel(form));
  };

  private onFormSubmit = (event: Event): void => {
    const form = event.target as HTMLFormElement | null;
    if (!form || form.tagName !== 'FORM') return;
    this.sendEvent('form_submit', this.formLabel(form));
  };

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
      // No id was stored: this browser has never been seen before.
      this.firstVisitPending = true;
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
    // so start the session explicitly before its first page view. A fresh
    // browser reports first_visit right after it, before the page view.
    if (session.isNewSession) {
      this.postEvent('session_start', session);
      if (this.firstVisitPending) {
        this.firstVisitPending = false;
        this.postEvent('first_visit', session);
      }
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
      encodeURIComponent(this.document.title || path) +
      this.userPropertyQuery(win);
    this.postCollect(params);

    // Short pages can already be at 90% depth without any scrolling; check
    // once the layout has settled. The path guard makes a late check a
    // no-op after the user has already navigated on.
    win.setTimeout(() => {
      if (this.lastSentPath === path) this.checkScrollDepth();
    }, 800);
  }
}
