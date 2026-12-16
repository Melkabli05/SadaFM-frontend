import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, inject, PLATFORM_ID, Service } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Stored consent choice. Absence of a stored choice means `granted`. */
export type AnalyticsConsent = 'granted' | 'denied';

/** Coarse sign-in state attached to hits once the app reports it. */
export type AnalyticsAuthState = 'signed_in' | 'signed_out' | 'anonymous';

/** Values accepted for event parameters and user properties. */
export type AnalyticsParamValue = string | number | boolean | null | undefined;

export type AnalyticsParams = Record<string, AnalyticsParamValue>;

export interface SendEventOnceOptions {
  /**
   * `session` (default) remembers the key in sessionStorage, so a reload in
   * the same tab does not re-fire; `memory` only dedupes within this page.
   */
  scope?: 'session' | 'memory';
  /** Re-arm the key after this many milliseconds. Omit to dedupe forever
   *  (within the chosen scope). */
  ttlMs?: number;
}

export interface SetUserPropertiesOptions {
  /**
   * When true, `props` is the complete set: stored properties that are not
   * present in `props` are deleted, so stale values from a previous profile
   * state cannot keep riding on hits. Default false (merge).
   */
  replace?: boolean;
}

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
 * Consent (added 2026-12-13): the choice lives in localStorage under
 * `sadafm_analytics_consent` (`granted` | `denied`) and is changed through
 * setConsent(). There is deliberately NO default-denied state: with nothing
 * stored the service behaves exactly as it did before consent existed —
 * granted — until the user explicitly denies. Every collect carries the
 * consent-mode `gcs` parameter (G111 granted, G100 denied). When denied, NO
 * collect is sent at all — no page views, no events, no client id or session
 * is created or persisted, and any previously stored identifiers and user
 * properties are wiped — with exactly one exception: the
 * `consent_choice_made` event for the denial itself, sent as a cookieless
 * ping with a throwaway client id that is never persisted, no session id,
 * and no user properties, so the denial rate stays measurable without
 * tracking the user who denied.
 *
 * Debug mode (added 2026-12-13): visiting any URL with `?ga_debug=1` turns
 * on GA4 DebugView for this tab only — the flag lives in sessionStorage
 * (`sadafm_ga_debug`), never localStorage or a cookie, and every collect
 * then carries `_dbg=1` plus a `debug_mode` event parameter.
 * `?ga_debug=0` turns it back off.
 *
 * Parameter hygiene (added 2026-12-13): every event name and parameter is
 * validated and sanitized centrally in sanitizeParams(), so call sites
 * cannot leak PII by accident — see that method for the exact rules. Every
 * hit also carries common context parameters (surface, client_type, and
 * auth_state once the app reports it) so events can be segmented without
 * each call site repeating them. Page locations are templated
 * (/rooms/:room_id, /profile/:profile_id) and stripped of query strings,
 * so room/profile ids and tokens in URLs never reach GA4.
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
  // Raw (query-stripped, untemplated) path of the last page view, used only
  // in memory to dedupe page views and re-arm scroll. The templated path is
  // what is reported to GA4; the raw path never leaves the browser.
  private lastSentPath: string | null = null;
  private clientId: string | null = null;

  // Cached consent choice; null = not read from storage yet. Kept in sync
  // across tabs through the `storage` event.
  private consent: AnalyticsConsent | null = null;
  private authState: AnalyticsAuthState | null = null;
  private debugMode = false;

  // Keys already fired through sendEventOnce with scope 'memory'. Session
  // scope keys live in sessionStorage instead. Values are fire timestamps,
  // used for ttlMs re-arming.
  private readonly onceKeys = new Map<string, number>();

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
  private static readonly CONSENT_KEY = 'sadafm_analytics_consent';
  private static readonly DEBUG_KEY = 'sadafm_ga_debug';
  private static readonly ONCE_KEY_PREFIX = 'sadafm_ga_once:';
  private static readonly USER_PROPERTIES_KEY = 'sadafm_ga_up';
  /** GA4 caps an event at 25 parameters; common context shares the budget. */
  private static readonly MAX_EVENT_PARAMS = 25;
  /** GA4 truncates event parameter values at 100 characters. */
  private static readonly MAX_PARAM_VALUE_LENGTH = 100;
  /** GA4 caps user properties at 25 per user, values at 36 characters. */
  private static readonly MAX_USER_PROPERTIES = 25;
  private static readonly MAX_USER_PROPERTY_VALUE_LENGTH = 36;

  /** Parameter keys that must never be sent, whatever the value. */
  private static readonly PII_PARAM_KEYS: ReadonlySet<string> = new Set([
    'email', 'e_mail', 'mail', 'name', 'full_name', 'first_name', 'last_name',
    'username', 'user_name', 'display_name', 'phone', 'phone_number',
    'address', 'password', 'passwd', 'token', 'access_token', 'refresh_token',
    'secret', 'api_key', 'auth', 'authorization', 'user_id', 'uid',
    'date_of_birth', 'dob',
  ]);

  /** Keys whose raw value is free-text search input: replaced by a length
   *  band (`<key>_length_band`), never sent as typed. */
  private static readonly SEARCH_TERM_KEYS: ReadonlySet<string> = new Set([
    'search_term', 'search_query', 'query', 'q',
  ]);

  /** Keys whose value is a URL: query string and fragment are stripped. */
  private static readonly URL_PARAM_KEYS: ReadonlySet<string> = new Set([
    'link_url', 'url', 'page_location', 'page_referrer', 'referrer',
    'destination', 'href',
  ]);

  /** Event names GA4 reserves for itself; sendEvent refuses them so app code
   *  cannot forge automatic events (the service sends its own internally). */
  private static readonly RESERVED_EVENT_NAMES: ReadonlySet<string> = new Set([
    'ad_click', 'ad_exposure', 'ad_impression', 'ad_query', 'adunit_exposure',
    'app_clear_data', 'app_exception', 'app_remove', 'app_update',
    'error', 'first_open', 'first_visit', 'in_app_purchase',
    'notification_dismiss', 'notification_foreground', 'notification_open',
    'notification_receive', 'os_update', 'page_view', 'screen_view',
    'session_start', 'user_engagement',
  ]);

  init(): void {
    if (this.initialized || !isPlatformBrowser(this.platformId)) return;
    const measurementId = environment.gaMeasurementId?.trim();
    if (!measurementId) return;
    this.initialized = true;

    const win = this.document.defaultView;
    if (!win) return;

    this.refreshDebugMode(win, win.location.search);
    // Listeners are registered even when consent is denied: every handler
    // gates on consent before recording anything, and registering now means
    // a later setConsent(true) starts tracking without a reload.
    if (this.hasConsent(win)) {
      this.clientId = this.getOrCreateClientId(win);
    }

    // Engagement and enhanced-measurement listeners live here, not in a
    // component: they are global (scroll depth, outbound clicks, any form,
    // tab visibility) and this service is the one file that owns GA4.
    if (this.hasConsent(win)) this.startEngagementClock();
    win.addEventListener('scroll', this.onScroll, { passive: true });
    win.addEventListener('pagehide', this.onPageHide);
    win.addEventListener('storage', this.onStorage);
    this.document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.document.addEventListener('click', this.onDocumentClick);
    this.document.addEventListener('focusin', this.onFormFocusIn);
    this.document.addEventListener('submit', this.onFormSubmit, true);
    this.destroyRef.onDestroy(() => {
      win.removeEventListener('scroll', this.onScroll);
      win.removeEventListener('pagehide', this.onPageHide);
      win.removeEventListener('storage', this.onStorage);
      this.document.removeEventListener('visibilitychange', this.onVisibilityChange);
      this.document.removeEventListener('click', this.onDocumentClick);
      this.document.removeEventListener('focusin', this.onFormFocusIn);
      this.document.removeEventListener('submit', this.onFormSubmit, true);
    });

    // The initial navigation already completed before this initializer ran,
    // so report the current page directly instead of waiting for a
    // NavigationEnd that will never come for it. sendPageView itself gates
    // on consent, so a denied browser sends nothing here.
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

  // --- Consent ------------------------------------------------------------

  /** Current consent choice. Default is `granted` until the user denies —
   *  this preserves the behaviour from before consent existed. */
  getConsent(): AnalyticsConsent {
    const win = this.document.defaultView;
    if (!win || !isPlatformBrowser(this.platformId)) return 'denied';
    return this.readConsent(win);
  }

  hasConsent(win?: Window): boolean {
    const target = win ?? this.document.defaultView;
    if (!target || !isPlatformBrowser(this.platformId)) return false;
    return this.readConsent(target) === 'granted';
  }

  /**
   * Record the user's consent choice and act on it immediately.
   *
   * Granting (from denied): persists `granted`, creates the client id,
   * sends `consent_choice_made`, and reports the current page so the
   * session starts from the moment of consent, no reload needed.
   *
   * Denying: persists `denied`, wipes the stored client id, session and
   * user properties, drops the engagement clock, and sends the single
   * cookieless `consent_choice_made` ping described in the class doc —
   * the only collect a denied browser ever makes. Nothing else is sent
   * while denied, and sendEventOnce keys are not consumed, so events
   * attempted while denied can still fire after a later grant.
   *
   * Calling with the already-current choice is a no-op (no duplicate
   * consent_choice_made). Returns the resulting choice.
   */
  setConsent(granted: boolean): AnalyticsConsent {
    const next: AnalyticsConsent = granted ? 'granted' : 'denied';
    if (!isPlatformBrowser(this.platformId)) return next;
    const win = this.document.defaultView;
    if (!win) return next;

    const previous = this.readConsent(win);
    this.consent = next;
    try {
      win.localStorage.setItem(GoogleAnalyticsService.CONSENT_KEY, next);
    } catch {
      // Storage unavailable: the in-memory choice still gates this tab.
    }
    if (previous === next) return next;

    if (next === 'denied') {
      this.wipeIdentifiers(win);
      this.sendConsentPing(win);
      return next;
    }

    // Granted again (or for the first time after a stored denial).
    this.clientId = this.getOrCreateClientId(win);
    this.engagementStartMs = 0;
    this.engagementAccumulatedMs = 0;
    this.startEngagementClock();
    if (this.initialized) {
      this.sendEvent('consent_choice_made', { consent_state: 'granted' });
      this.lastSentPath = null;
      this.sendPageView(this.router.url);
    }
    return next;
  }

  private readConsent(win: Window): AnalyticsConsent {
    if (this.consent) return this.consent;
    let stored: string | null = null;
    try {
      stored = win.localStorage.getItem(GoogleAnalyticsService.CONSENT_KEY);
    } catch {
      stored = null;
    }
    // Anything other than an explicit denial — including no stored choice
    // at all — is granted, preserving pre-consent behaviour.
    this.consent = stored === 'denied' ? 'denied' : 'granted';
    return this.consent;
  }

  /** Another tab changed the consent choice: adopt it here too. */
  private onStorage = (event: StorageEvent): void => {
    if (event.key !== GoogleAnalyticsService.CONSENT_KEY) return;
    const win = this.document.defaultView;
    if (!win) return;
    this.consent = event.newValue === 'denied' ? 'denied' : 'granted';
    if (this.consent === 'denied') {
      // The other tab already wiped storage and sent the ping; just stop
      // tracking here without sending anything ourselves.
      this.clientId = null;
      this.sessionId = null;
      this.userProperties = {};
      this.engagementStartMs = 0;
      this.engagementAccumulatedMs = 0;
      this.lastSentPath = null;
    } else if (this.initialized && !this.clientId) {
      this.clientId = this.getOrCreateClientId(win);
      this.engagementStartMs = 0;
      this.engagementAccumulatedMs = 0;
      this.startEngagementClock();
      this.sendPageView(this.router.url);
    }
  };

  /** Remove every persisted identifier so a denial leaves nothing behind
   *  that could link a later grant to the pre-denial browser identity. */
  private wipeIdentifiers(win: Window): void {
    this.clientId = null;
    this.sessionId = null;
    this.sessionCount = 0;
    this.lastActivityAt = 0;
    this.pageViewsInSession = 0;
    this.firstVisitPending = false;
    this.userProperties = {};
    this.authState = null;
    this.lastSentPath = null;
    this.scrollReportedForPath = null;
    this.engagementStartMs = 0;
    this.engagementAccumulatedMs = 0;
    try {
      for (const key of [
        'sadafm_ga_cid', 'sadafm_ga_sid', 'sadafm_ga_sct', 'sadafm_ga_last',
        'sadafm_ga_pvc', GoogleAnalyticsService.USER_PROPERTIES_KEY,
      ]) {
        win.localStorage.removeItem(key);
      }
    } catch {
      // ignore — in-memory state is already cleared
    }
  }

  /**
   * The one collect a denied browser makes: `consent_choice_made` with a
   * throwaway client id (generated for this ping, never persisted), no
   * session id/count, no user properties, no page location — just the
   * choice, the coarse surface/client context, and gcs=G100.
   */
  private sendConsentPing(win: Window): void {
    const measurementId = environment.gaMeasurementId?.trim();
    if (!measurementId) return;
    const params = this.sanitizeParams(
      { consent_state: 'denied' },
      this.commonContext(win),
    );
    let query =
      'v=2&tid=' + encodeURIComponent(measurementId) +
      '&cid=' + encodeURIComponent(this.newClientId()) +
      '&en=consent_choice_made&gcs=G100' +
      this.paramQuery(params);
    if (this.debugMode) query += '&_dbg=1';
    this.postCollect(query);
  }

  // --- Debug mode -----------------------------------------------------------

  /**
   * `?ga_debug=1` enables DebugView for this tab (sessionStorage only);
   * `?ga_debug=0` disables it. Checked on init and on every navigation, so
   * the flag can be added mid-session. Never persisted beyond the tab.
   */
  private refreshDebugMode(win: Window, searchOrUrl: string): void {
    try {
      const queryStart = searchOrUrl.indexOf('?');
      const search = queryStart >= 0 ? searchOrUrl.slice(queryStart) : '';
      const flag = new URLSearchParams(search).get('ga_debug');
      if (flag === '1') {
        win.sessionStorage.setItem(GoogleAnalyticsService.DEBUG_KEY, '1');
      } else if (flag === '0') {
        win.sessionStorage.removeItem(GoogleAnalyticsService.DEBUG_KEY);
      }
      this.debugMode =
        win.sessionStorage.getItem(GoogleAnalyticsService.DEBUG_KEY) === '1';
    } catch {
      this.debugMode = false;
    }
  }

  // --- Sending events -------------------------------------------------------

  /**
   * Send any custom event through the same direct Measurement Protocol
   * mechanism as page views: same client id, session id and session count,
   * plus en=<eventName> and the given parameters as ep.<name> values
   * (epn.<name> for numbers). Never sends a session_start — only page views
   * start sessions. No-op when the measurement id is missing, consent is
   * denied, the event name is invalid/reserved, or outside a browser, and
   * never throws, so it is safe to call from any user-action handler.
   * Parameters are sanitized centrally (see sanitizeParams) and common
   * context (surface, client_type, auth_state) is added automatically.
   * Returns whether the hit was actually sent.
   */
  sendEvent(eventName: string, params?: AnalyticsParams): boolean {
    return this.dispatchEvent(eventName, params, false);
  }

  /** sendEvent for the service's own enhanced-measurement events, which use
   *  GA4 automatic names (user_engagement, scroll, click, form_*) that
   *  public callers are not allowed to forge. Consent, sanitization and
   *  context apply exactly as for caller events. */
  private dispatchEvent(
    eventName: string,
    params: AnalyticsParams | undefined,
    internal: boolean,
  ): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    const measurementId = environment.gaMeasurementId?.trim();
    const win = this.document.defaultView;
    if (!measurementId || !win) return false;
    if (!internal && !this.isValidEventName(eventName)) return false;
    if (!this.hasConsent(win)) return false;
    if (!this.clientId) this.clientId = this.getOrCreateClientId(win);

    const session = this.resolveSession(win, false);
    // A custom event can be the first hit of a session (e.g. banner_viewed
    // on the rooms landing page before the page-view initializer runs).
    // GA4 only counts a session when session_start arrives, and resolving
    // the session here would otherwise suppress it in sendPageView, so
    // start the session explicitly first, exactly as sendPageView does.
    if (session.isNewSession && eventName !== 'session_start') {
      const templatedPath = this.templatePath(win.location.pathname);
      const attribution = {
        dl: win.location.origin + templatedPath,
        dr: this.document.referrer?.trim()
          ? this.stripUrlQuery(this.document.referrer.trim())
          : undefined,
      };
      this.postEvent('session_start', session, undefined, win, attribution);
      if (this.firstVisitPending) {
        this.firstVisitPending = false;
        this.postEvent('first_visit', session, undefined, win, attribution);
      }
    }
    return this.postEvent(eventName, session, params, win);
  }

  /**
   * sendEvent, but at most once per `key` (per tab session by default, or
   * per page with scope 'memory'; ttlMs re-arms the key after a delay).
   * For milestones that must not double-count across reloads or repeated
   * renders — e.g. sendEventOnce('onboarding_seen', 'onboarding_seen').
   * The key itself is only stored locally, never sent. A call that does
   * not send (denied consent, invalid name) does not consume the key.
   * Returns whether this call sent the event.
   */
  sendEventOnce(
    key: string,
    eventName: string,
    params?: AnalyticsParams,
    options?: SendEventOnceOptions,
  ): boolean {
    const cleanKey = key?.trim().slice(0, 200);
    if (!cleanKey) return false;
    const win = this.document.defaultView;
    const scope = options?.scope ?? 'session';
    const ttlMs = options?.ttlMs;
    const now = Date.now();

    let lastFired = this.onceKeys.get(cleanKey) ?? 0;
    if (scope === 'session' && win) {
      try {
        const stored = Number(
          win.sessionStorage.getItem(GoogleAnalyticsService.ONCE_KEY_PREFIX + cleanKey),
        );
        if (stored) lastFired = Math.max(lastFired, stored);
      } catch {
        // sessionStorage unavailable — memory map still dedupes this page
      }
    }
    if (lastFired && (ttlMs === undefined || now - lastFired < ttlMs)) {
      return false;
    }

    if (!this.sendEvent(eventName, params)) return false;

    this.onceKeys.set(cleanKey, now);
    if (scope === 'session' && win) {
      try {
        win.sessionStorage.setItem(
          GoogleAnalyticsService.ONCE_KEY_PREFIX + cleanKey,
          String(now),
        );
      } catch {
        // ignore — memory map still dedupes this page
      }
    }
    return true;
  }

  /**
   * Report the coarse sign-in state so it rides on every hit as the
   * `auth_state` context parameter. Pass null to stop reporting it.
   * Also settable through setUserProperties({ auth_state: ... }), where it
   * is treated as context rather than a stored user property.
   */
  setAuthState(state: AnalyticsAuthState | null): void {
    this.authState =
      state === 'signed_in' || state === 'signed_out' || state === 'anonymous'
        ? state
        : null;
  }

  /**
   * Set GA4 user properties: persisted in localStorage and appended as
   * up.<name> to every subsequent hit (page views and events), which is how
   * the collect endpoint receives them without gtag.js. Keys must be
   * lowercase snake_case, values are truncated to GA4's 36-char limit, and
   * at most 25 properties are kept. Numbers and booleans are stringified.
   * Passing null, undefined or an empty string for a key DELETES that
   * property (clearing a stale value), and { replace: true } makes `props`
   * the complete set, deleting anything not present. PII keys (email,
   * name, user_id, ...) are always refused. Callers must never pass PII
   * values either.
   */
  setUserProperties(
    props: Record<string, AnalyticsParamValue>,
    options?: SetUserPropertiesOptions,
  ): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const win = this.document.defaultView;
    if (!win) return;
    // Nothing is persisted while consent is denied.
    if (!this.hasConsent(win)) return;

    const current = options?.replace ? {} : { ...this.loadUserProperties(win) };
    if (options?.replace && !('auth_state' in props)) this.authState = null;
    let changed = options?.replace === true;

    for (const [key, value] of Object.entries(props)) {
      if (key === 'auth_state') {
        this.setAuthState(
          typeof value === 'string' ? (value as AnalyticsAuthState) : null,
        );
        continue;
      }
      if (!this.isValidUserPropertyKey(key)) continue;
      if (value === null || value === undefined || value === '') {
        if (key in current) {
          delete current[key];
          changed = true;
        }
        continue;
      }
      const clean = String(value).trim().slice(
        0,
        GoogleAnalyticsService.MAX_USER_PROPERTY_VALUE_LENGTH,
      );
      if (!clean || this.looksLikeEmail(clean)) continue;
      if (current[key] !== clean) {
        current[key] = clean;
        changed = true;
      }
    }

    // GA4 keeps at most 25 user properties; drop the overflow rather than
    // letting Google silently discard an arbitrary subset.
    const keys = Object.keys(current);
    if (keys.length > GoogleAnalyticsService.MAX_USER_PROPERTIES) {
      for (const key of keys.slice(GoogleAnalyticsService.MAX_USER_PROPERTIES)) {
        delete current[key];
      }
      changed = true;
    }

    if (!changed && !options?.replace) return;
    this.userProperties = current;
    try {
      if (Object.keys(current).length === 0) {
        win.localStorage.removeItem(GoogleAnalyticsService.USER_PROPERTIES_KEY);
      } else {
        win.localStorage.setItem(
          GoogleAnalyticsService.USER_PROPERTIES_KEY,
          JSON.stringify(current),
        );
      }
    } catch {
      // in-memory copy still rides on hits for this tab
    }
  }

  /** Drop stored user properties, e.g. on sign-out, so the next user on
   *  this browser is not attributed with the previous user's languages.
   *  Also clears auth_state; call setAuthState('signed_out') afterwards if
   *  the signed-out state should keep being reported. */
  clearUserProperties(): void {
    this.userProperties = {};
    this.authState = null;
    const win = this.document.defaultView;
    if (!win) return;
    try {
      win.localStorage.removeItem(GoogleAnalyticsService.USER_PROPERTIES_KEY);
    } catch {
      // ignore
    }
  }

  private loadUserProperties(win: Window): Record<string, string> {
    if (this.userProperties) return this.userProperties;
    let parsed: Record<string, string> = {};
    try {
      const raw = win.localStorage.getItem(GoogleAnalyticsService.USER_PROPERTIES_KEY);
      const value: unknown = raw ? JSON.parse(raw) : null;
      if (value && typeof value === 'object') {
        for (const [key, entry] of Object.entries(value)) {
          // Prune anything stale or invalid left by older builds: bad keys,
          // PII keys, non-strings, email-shaped values, overflow past 25.
          if (Object.keys(parsed).length >= GoogleAnalyticsService.MAX_USER_PROPERTIES) break;
          if (!this.isValidUserPropertyKey(key)) continue;
          if (typeof entry !== 'string' || !entry || this.looksLikeEmail(entry)) continue;
          parsed[key] = entry.slice(0, GoogleAnalyticsService.MAX_USER_PROPERTY_VALUE_LENGTH);
        }
      }
    } catch {
      parsed = {};
    }
    this.userProperties = parsed;
    return parsed;
  }

  private isValidUserPropertyKey(key: string): boolean {
    return (
      /^[a-z][a-z0-9_]{0,23}$/.test(key) &&
      !GoogleAnalyticsService.PII_PARAM_KEYS.has(key) &&
      !/^(ga_|google_|firebase_)/.test(key)
    );
  }

  private userPropertyQuery(win: Window): string {
    let query = '';
    for (const [key, value] of Object.entries(this.loadUserProperties(win))) {
      query += '&up.' + encodeURIComponent(key) + '=' + encodeURIComponent(value);
    }
    return query;
  }

  // --- Validation and sanitization ------------------------------------------

  /**
   * GA4 event names: start with a letter, letters/digits/underscores only,
   * max 40 chars, no ga_/google_/firebase_ prefix, and not a name GA4
   * reserves for automatic events.
   */
  private isValidEventName(eventName: string): boolean {
    return (
      typeof eventName === 'string' &&
      /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(eventName) &&
      !/^(ga_|google_|firebase_)/i.test(eventName) &&
      !GoogleAnalyticsService.RESERVED_EVENT_NAMES.has(eventName)
    );
  }

  /**
   * Central parameter hygiene, applied to every event (caller params merged
   * over common context, caller wins on key collision):
   *
   * - Keys must be [A-Za-z][A-Za-z0-9_]{0,39}, without a reserved prefix,
   *   and not a PII key (email, name, user_id, token, ... — dropped whole).
   * - `search_term` / `search_query` / `query` / `q` are never sent raw:
   *   they become `<key>_length_band` (0, 1-3, 4-10, 11-20, 21-50, 51+).
   * - URL-valued keys (link_url, url, page_location, ...) lose their query
   *   string and fragment; any other value that looks like a URL with a
   *   query string is stripped the same way.
   * - Email-shaped values are dropped whatever the key.
   * - Strings are trimmed and truncated to 100 chars; empty strings,
   *   null/undefined, NaN and Infinity are dropped; booleans become
   *   'true'/'false'; finite numbers stay numeric (sent as epn.).
   * - At most 25 parameters survive, common context included; context keys
   *   are reserved first so segmentation never falls off the end.
   */
  private sanitizeParams(
    params: AnalyticsParams | undefined,
    context: Record<string, string>,
  ): Record<string, string | number> {
    const clean: Record<string, string | number> = {};
    const budget = GoogleAnalyticsService.MAX_EVENT_PARAMS;

    const put = (key: string, value: string | number): void => {
      if (!(key in clean) && Object.keys(clean).length >= budget) return;
      clean[key] = value;
    };

    // Reserve slots for common context first, then let caller params fill
    // the rest (and override context values for the same key).
    for (const [key, value] of Object.entries(context)) put(key, value);
    if (!params) return clean;

    for (const [key, value] of Object.entries(params)) {
      if (value === null || value === undefined) continue;
      if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(key)) continue;
      if (/^(ga_|google_|firebase_)/i.test(key)) continue;
      const lowerKey = key.toLowerCase();

      if (GoogleAnalyticsService.SEARCH_TERM_KEYS.has(lowerKey)) {
        const length = String(value).trim().length;
        put(key + '_length_band', this.lengthBand(length));
        continue;
      }
      if (GoogleAnalyticsService.PII_PARAM_KEYS.has(lowerKey)) continue;
      if (/(^|_)(email|phone|password|secret|token)$/.test(lowerKey)) continue;

      if (typeof value === 'number') {
        if (Number.isFinite(value)) put(key, value);
        continue;
      }
      if (typeof value === 'boolean') {
        put(key, value ? 'true' : 'false');
        continue;
      }
      let text = String(value).trim();
      if (!text || this.looksLikeEmail(text)) continue;
      if (GoogleAnalyticsService.URL_PARAM_KEYS.has(lowerKey) || /^https?:\/\//i.test(text)) {
        text = this.stripUrlQuery(text);
        if (!text) continue;
      }
      put(key, text.slice(0, GoogleAnalyticsService.MAX_PARAM_VALUE_LENGTH));
    }
    return clean;
  }

  private lengthBand(length: number): string {
    if (length === 0) return '0';
    if (length <= 3) return '1-3';
    if (length <= 10) return '4-10';
    if (length <= 20) return '11-20';
    if (length <= 50) return '21-50';
    return '51+';
  }

  private looksLikeEmail(value: string): boolean {
    return /[^\s@]+@[^\s@]+\.[^\s@]+/.test(value);
  }

  /** Origin + path only: query strings and fragments (tokens, search terms,
   *  invite codes) never reach GA4. Unparseable values are cut at ?/#. */
  private stripUrlQuery(value: string): string {
    try {
      const url = new URL(value);
      return url.origin + url.pathname;
    } catch {
      return value.split(/[?#]/)[0] ?? value;
    }
  }

  /**
   * Common context attached to every hit: which surface the user is on,
   * whether this is the installed PWA or a browser tab, the auth state once
   * reported, and debug_mode while DebugView is on for this tab.
   */
  private commonContext(win: Window, pathname?: string): Record<string, string> {
    const context: Record<string, string> = {
      surface: this.surfaceForPath(pathname ?? win.location.pathname),
      client_type: this.isStandalonePwa(win) ? 'pwa' : 'web',
    };
    if (this.authState) context['auth_state'] = this.authState;
    if (this.debugMode) context['debug_mode'] = '1';
    return context;
  }

  private isStandalonePwa(win: Window): boolean {
    try {
      if (win.matchMedia?.('(display-mode: standalone)').matches) return true;
    } catch {
      // matchMedia unavailable — fall through to the iOS flag
    }
    return (win.navigator as Navigator & { standalone?: boolean }).standalone === true;
  }

  /** Coarse surface from the (templated) path, for segmentation. */
  private surfaceForPath(pathname: string): string {
    const segments = this.templatePath(pathname).split('/').filter(Boolean);
    const first = segments[0] ?? '';
    switch (first) {
      case '':
        return 'home';
      case 'rooms':
        return segments.length > 1 ? 'room' : 'rooms';
      case 'room':
        return 'room';
      case 'profile':
      case 'profiles':
      case 'user':
      case 'users':
        return 'profile';
      case 'login':
      case 'signup':
      case 'sign-up':
      case 'register':
      case 'auth':
      case 'callback':
        return 'auth';
      case 'search':
      case 'discover':
      case 'explore':
        return 'search';
      case 'settings':
      case 'account':
        return 'settings';
      case 'about':
      case 'privacy':
      case 'terms':
        return 'info';
      default:
        return /^[a-z][a-z0-9_-]{0,23}$/.test(first) ? first : 'other';
    }
  }

  /**
   * Template a path for reporting: strip query/fragment, and replace id
   * segments so each room/profile does not become its own page in GA4 and
   * ids never leave the browser. /rooms/<id> -> /rooms/:room_id,
   * /profile/<id> -> /profile/:profile_id, and any UUID / long hex /
   * purely numeric segment anywhere -> :id.
   */
  private templatePath(path: string): string {
    const clean = (path || '/').split(/[?#]/)[0] || '/';
    if (clean === '/chats' || clean.startsWith('/chats/')) return '/chats';
    const segments = clean.split('/').filter(Boolean);
    const templated = segments.map((segment, index) => {
      const previous = segments[index - 1] ?? '';
      if (previous === 'rooms' || previous === 'room') return ':room_id';
      if (['profile', 'profiles', 'user', 'users'].includes(previous)) {
        return ':profile_id';
      }
      if (
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment) ||
        /^[0-9a-f]{16,}$/i.test(segment) ||
        /^\d+$/.test(segment)
      ) {
        return ':id';
      }
      return segment;
    });
    return '/' + templated.join('/');
  }

  private paramQuery(params: Record<string, string | number>): string {
    let query = '';
    for (const [key, value] of Object.entries(params)) {
      // Numeric parameters use epn. so GA4 can register them as custom
      // metrics (duration, rooms available, score); strings use ep.
      const prefix = typeof value === 'number' ? '&epn.' : '&ep.';
      query += prefix + encodeURIComponent(key) + '=' + encodeURIComponent(String(value));
    }
    return query;
  }

  /**
   * Build one Measurement Protocol event hit from the resolved session and
   * post it. Shared by sendEvent and by sendPageView for session_start and
   * first_visit, so every event carries the same client id, session id and
   * session count. Internal events bypass the reserved-name check (they are
   * the service's own), but their parameters go through the same
   * sanitization and context as caller events.
   */
  private postEvent(
    eventName: string,
    session: {
      sessionId: string;
      sessionCount: number;
      engaged?: boolean;
      engagementMs?: number;
    },
    params: AnalyticsParams | undefined,
    win: Window,
    extra?: { dl?: string; dr?: string },
  ): boolean {
    const measurementId = environment.gaMeasurementId?.trim();
    if (!measurementId || !this.clientId) return false;
    const clean = this.sanitizeParams(params, this.commonContext(win));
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
      encodeURIComponent(eventName) +
      '&gcs=G111';
    // gtag parity: every hit carries the (templated, query-stripped) page
    // location/title plus engaged flag and engagement time. Custom events
    // sent without dl/dt/seg are dropped from page/session reporting, so
    // banner_viewed & co. never surfaced even though the POST went out.
    const templatedPath = this.templatePath(win.location.pathname);
    const pageLocation = extra?.dl ?? win.location.origin + templatedPath;
    query += '&dl=' + encodeURIComponent(pageLocation);
    if (extra?.dr) query += '&dr=' + encodeURIComponent(extra.dr);
    const rawTitle = this.document.title?.trim() ?? '';
    const title =
      templatedPath !== win.location.pathname || !rawTitle || this.looksLikeEmail(rawTitle)
        ? templatedPath
        : rawTitle.slice(0, GoogleAnalyticsService.MAX_PARAM_VALUE_LENGTH);
    query += '&dt=' + encodeURIComponent(title);
    query += '&seg=' + (session.engaged ? '1' : '0');
    query +=
      '&_et=' + encodeURIComponent(String(Math.round(session.engagementMs ?? 0)));
    // user_engagement carries its foreground time as _et as well as the
    // epn. parameter, which is how GA4 builds engaged-session time.
    const engagementMs = clean['engagement_time_msec'];
    if (eventName === 'user_engagement' && typeof engagementMs === 'number') {
      query += '&_et=' + encodeURIComponent(String(Math.round(engagementMs)));
    }
    query += this.paramQuery(clean);
    query += this.userPropertyQuery(win);
    if (this.debugMode) query += '&_dbg=1';
    this.postCollect(query);
    return true;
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
   * is still visible. While consent is denied nothing is reported and the
   * clock stays stopped.
   */
  private flushEngagement(): void {
    const totalMs = this.engagementAccumulatedMs + this.stopEngagementClock();
    this.engagementAccumulatedMs = 0;
    const win = this.document.defaultView;
    if (!win || !this.hasConsent(win)) return;
    if (totalMs >= 1000) {
      this.dispatchEvent('user_engagement', { engagement_time_msec: totalMs }, true);
    }
    if (!this.document.hidden) this.startEngagementClock();
  }

  private onVisibilityChange = (): void => {
    if (this.document.hidden) {
      this.engagementAccumulatedMs += this.stopEngagementClock();
      this.flushEngagement();
    } else {
      const win = this.document.defaultView;
      if (win && this.hasConsent(win)) this.startEngagementClock();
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
    if (!win || !this.hasConsent(win)) return;
    if (this.scrollReportedForPath === this.lastSentPath) return;
    const total = this.document.documentElement?.scrollHeight ?? 0;
    if (total <= 0) return;
    const depth = ((win.scrollY + win.innerHeight) / total) * 100;
    if (depth >= 90) {
      this.scrollReportedForPath = this.lastSentPath;
      this.dispatchEvent('scroll', { percent_scrolled: 90 }, true);
    }
  }

  private onDocumentClick = (event: Event): void => {
    const win = this.document.defaultView;
    if (!win || !this.hasConsent(win)) return;
    const target = event.target as Element | null;
    const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!anchor) return;
    const href = anchor.getAttribute('href') ?? '';
    if (!href.startsWith('http://') && !href.startsWith('https://')) return;
    let url: URL;
    try {
      url = new URL(href, win.location.href);
    } catch {
      return;
    }
    if (url.origin === win.location.origin) return;
    const params: Record<string, string> = {
      // Origin + path only: outbound query strings can carry tokens or
      // search terms and are stripped here and again in sanitizeParams.
      link_url: (url.origin + url.pathname).slice(0, 100),
      link_domain: url.hostname.slice(0, 100),
      outbound: 'true',
    };
    const id = anchor.id?.trim();
    if (id) params['link_id'] = id.slice(0, 100);
    this.dispatchEvent('click', params, true);
  };

  private formLabel(form: HTMLFormElement): { form_id: string; form_name: string } {
    const id = form.id?.trim() || form.getAttribute('name')?.trim() || 'unknown';
    const name = form.getAttribute('name')?.trim() || form.id?.trim() || 'unknown';
    return { form_id: id.slice(0, 100), form_name: name.slice(0, 100) };
  }

  private onFormFocusIn = (event: Event): void => {
    const win = this.document.defaultView;
    // Gate before marking the form seen, so a form first touched while
    // denied can still fire form_start after a later grant.
    if (!win || !this.hasConsent(win)) return;
    const target = event.target as HTMLElement | null;
    const form = target?.closest?.('form') as HTMLFormElement | null;
    if (!form || this.seenForms.has(form)) return;
    this.seenForms.add(form);
    this.dispatchEvent('form_start', this.formLabel(form), true);
  };

  private onFormSubmit = (event: Event): void => {
    const form = event.target as HTMLFormElement | null;
    if (!form || form.tagName !== 'FORM') return;
    this.dispatchEvent('form_submit', this.formLabel(form), true);
  };

  /**
   * One stable client id per browser, so repeat visits count as the same
   * user. Stored in localStorage; a fresh id when nothing is stored yet (or
   * storage is unavailable — then it lasts the session only). Only ever
   * called while consent is granted.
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
  private resolveSession(
    win: Window,
    countPageView = true,
  ): {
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
    // Only page views count toward the page-view total; custom events
    // resolving the session must not inflate it (or fake engagement).
    if (countPageView) pvc += 1;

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
    // Let the browser send telemetry directly; Angular's worker may synthesize a 504.
    fetch('https://www.google-analytics.com/g/collect?ngsw-bypass=true&' + params, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
    }).catch(() => undefined);
  }

  private sendPageView(path: string): void {
    const measurementId = environment.gaMeasurementId?.trim();
    const win = this.document.defaultView;
    if (!measurementId || !win) return;
    // A navigation can carry ?ga_debug=1/0; honour it before sending.
    this.refreshDebugMode(win, path);
    if (!this.hasConsent(win)) return;
    if (!this.clientId) this.clientId = this.getOrCreateClientId(win);

    // Dedupe on the raw query-stripped path (moving between two rooms is
    // two page views), but report the templated path (neither room id
    // reaches GA4). Query strings are stripped from both.
    const rawPath = (path || '/').split(/[?#]/)[0] || '/';
    if (this.lastSentPath === rawPath) return;
    this.lastSentPath = rawPath;
    const templatedPath = this.templatePath(rawPath);
    const pageLocation = win.location.origin + templatedPath;
    const referrer = this.document.referrer?.trim();
    const documentReferrer = referrer ? this.stripUrlQuery(referrer) : '';

    const session = this.resolveSession(win);

    // GA4 only counts a session when a session_start event arrives for it,
    // so start the session explicitly before its first page view. A fresh
    // browser reports first_visit right after it, before the page view.
    // Both carry dl/dr (templated, query-stripped) so the session's landing
    // page and traffic source are attributed even if the page_view is lost.
    if (session.isNewSession) {
      const attribution = { dl: pageLocation, dr: documentReferrer || undefined };
      this.postEvent('session_start', session, undefined, win, attribution);
      if (this.firstVisitPending) {
        this.firstVisitPending = false;
        this.postEvent('first_visit', session, undefined, win, attribution);
      }
    }

    // The document title can embed a room or profile name; when the path
    // was templated, report the templated path as the title instead.
    const rawTitle = this.document.title?.trim() ?? '';
    const title =
      templatedPath !== rawPath || !rawTitle || this.looksLikeEmail(rawTitle)
        ? templatedPath
        : rawTitle.slice(0, GoogleAnalyticsService.MAX_PARAM_VALUE_LENGTH);

    const context = this.sanitizeParams(undefined, this.commonContext(win, templatedPath));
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
      '&en=page_view&gcs=G111' +
      '&dl=' +
      encodeURIComponent(pageLocation) +
      (documentReferrer ? '&dr=' + encodeURIComponent(documentReferrer) : '') +
      '&dt=' +
      encodeURIComponent(title) +
      this.paramQuery(context) +
      this.userPropertyQuery(win) +
      (this.debugMode ? '&_dbg=1' : '');
    this.postCollect(params);

    // Short pages can already be at 90% depth without any scrolling; check
    // once the layout has settled. The path guard makes a late check a
    // no-op after the user has already navigated on.
    win.setTimeout(() => {
      if (this.lastSentPath === rawPath) this.checkScrollDepth();
    }, 800);
  }
}
