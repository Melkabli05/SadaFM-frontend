import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, inject, PLATFORM_ID, Service } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '@auth0/auth0-angular';
import type { Faro, TransportItem } from '@grafana/faro-web-sdk';
import { environment } from '../../../environments/environment';
import { isPrivateMessagingPath, PRIVATE_MESSAGING_API } from '../http/private-messaging-path';
import { SadaFM_USER_ID_CLAIM } from '../auth/auth.constants';

/**
 * Grafana Faro frontend observability (errors, Web Vitals, sessions,
 * navigation, user actions, frustration signals and fetch/XHR traces).
 *
 * Opt-in only: with NG_APP_GRAFANA_FARO_COLLECTOR_URL empty (the default)
 * init() returns before the SDK is even downloaded, so local dev, SSR and
 * any deploy without the Grafana vars behave exactly as before. The SDK is
 * loaded with a dynamic import for the same reason — a disabled deploy does
 * not pay its bundle cost in the initial chunk.
 *
 * Privacy rules, deliberately stricter than the SDK defaults:
 * - No session replay: ReplayInstrumentation is never added and the replay
 *   package is not a dependency, so no DOM snapshots or input values exist
 *   to mask in the first place.
 * - No console capture (captureConsole: false): console lines can contain
 *   room/chat content.
 * - The user meta carries only a SHA-256 hash of the opaque SadaFM user id
 *   (or the Auth0 sub). Email, name and username are never sent, and
 *   beforeSend strips them again if anything else ever sets them.
 * - beforeSend also drops URL query strings and fragments (the Auth0
 *   callback carries code/state there) and redacts emails, bearer tokens
 *   and JWT-shaped strings from payloads.
 * - Only the production hosts, the Vercel preview host and localhost may
 *   send; any other host (a fork, a stray preview) stays silent even if
 *   the collector URL is baked into its build.
 */

const ALLOWED_HOSTS: ReadonlySet<string> = new Set([
  'sadafm.com',
  'www.sadafm.com',
  'jtalk-mocha.vercel.app',
  'localhost',
  '127.0.0.1',
]);

export function isAllowedFaroHost(hostname: string): boolean {
  return ALLOWED_HOSTS.has(hostname.toLowerCase());
}

/**
 * Resolve the collector endpoint from the two environment values.
 *
 * Grafana's wizard hands out one URL with the app key already embedded
 * (https://faro-collector-<region>.grafana.net/collect/<app-key>), which is
 * the preferred shape: paste it into NG_APP_GRAFANA_FARO_COLLECTOR_URL and
 * leave the app key empty. If the URL ends at /collect and a separate app
 * key is configured, the key is appended. Returns null — Faro disabled —
 * for an empty or malformed URL, or a plain-http URL off localhost.
 */
export function resolveFaroCollectorUrl(collectorUrl: string, appKey: string): string | null {
  const raw = collectorUrl.trim();
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null;
  const key = appKey.trim();
  if (key && /\/collect\/?$/.test(url.pathname)) {
    url.pathname = `${url.pathname.replace(/\/$/, '')}/${encodeURIComponent(key)}`;
  }
  // Telemetry is a cross-origin POST, not app-shell data. The query form
  // bypasses Angular's worker without introducing another CORS header.
  url.searchParams.set('ngsw-bypass', '1');
  url.hash = '';
  return url.toString();
}

/** Origin + pathname only: query strings and fragments never leave the browser. */
export function sanitizeFaroUrl(value: string): string {
  try {
    const url = new URL(value);
    return url.origin + url.pathname;
  } catch {
    return value.split(/[?#]/)[0] ?? value;
  }
}

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const URL_WITH_QUERY_PATTERN = /https?:\/\/[^\s"'<>]+/g;

function scrubString(value: string): string {
  return value
    .replace(URL_WITH_QUERY_PATTERN, (match) => sanitizeFaroUrl(match))
    .replace(BEARER_PATTERN, 'Bearer [redacted]')
    .replace(JWT_PATTERN, '[redacted]')
    .replace(EMAIL_PATTERN, '[redacted]');
}

function scrubValue(value: unknown, depth: number): void {
  if (depth > 6 || value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const entry: unknown = value[i];
      if (typeof entry === 'string') value[i] = scrubString(entry);
      else scrubValue(entry, depth + 1);
    }
    return;
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const entry = record[key];
    if (typeof entry === 'string') record[key] = scrubString(entry);
    else scrubValue(entry, depth + 1);
  }
}

/**
 * Last line of defence before anything is sent: keep only the opaque user
 * hash, sanitize the page URL, and redact secrets/PII-shaped strings from
 * the payload (error messages, span attributes, event attributes).
 */
export function scrubFaroItem(item: TransportItem): TransportItem {
  if (item.meta.user) {
    item.meta.user = item.meta.user.hash ? { hash: item.meta.user.hash } : {};
  }
  if (item.meta.page?.url) {
    item.meta.page.url = sanitizeFaroUrl(item.meta.page.url);
  }
  scrubValue(item.payload, 0);
  return item;
}

/** SHA-256 of the opaque id, truncated. Null when Web Crypto is unavailable. */
export async function hashFaroUserId(opaqueId: string): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(`sadafm:${opaqueId}`));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

function readOpaqueUserId(user: unknown): string | null {
  if (!user || typeof user !== 'object') return null;
  for (const key of [SadaFM_USER_ID_CLAIM, 'sub']) {
    const value: unknown = Reflect.get(user, key);
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Faro matches resource URLs as regexes, even if a transport supplies a string.
 * Exclude our own collector by origin and path, regardless of query parameters.
 */
export function faroCollectorIgnorePattern(collectorUrl: string): RegExp {
  return new RegExp(`^${escapeRegExp(sanitizeFaroUrl(collectorUrl))}(?:[?#]|$)`);
}

/**
 * Bounded auth-funnel vocabulary. Stage/provider are the only attributes
 * ever sent -- no user id, email, error message or return URL -- so the
 * series count in Loki is capped at 3 stages x 4 providers.
 */
export type AuthFunnelStage = 'start' | 'success' | 'failure';
export type AuthFunnelProvider = 'google' | 'password' | 'unknown' | 'other';

/**
 * Map an Auth0 connection name or a user `sub` to the bounded provider set.
 * Social subs look like "google-oauth2|<id>", database
 * (Username-Password-Authentication) subs like "auth0|<id>". Anything else
 * folds into 'other'; a missing value is 'unknown' (the sign-in start and
 * failure seams genuinely do not know the provider: no connection parameter
 * is sent, the user picks on Auth0's hosted page).
 */
export function authFunnelProvider(value: string | null | undefined): AuthFunnelProvider {
  if (!value) return 'unknown';
  const normalized = value.trim().toLowerCase();
  if (normalized === 'google-oauth2' || normalized.startsWith('google-oauth2|')) return 'google';
  if (
    normalized === 'auth0' ||
    normalized.startsWith('auth0|') ||
    normalized.startsWith('username-password')
  ) {
    return 'password';
  }
  return 'other';
}

@Service()
export class GrafanaFaroService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService, { optional: true });

  private initialized = false;
  private faro: Faro | null = null;
  private faroDisabled = false;
  // Auth-funnel events that arrive while the SDK chunk is still loading
  // (the Auth0 callback return can flip isAuthenticated before start()
  // resolves). Capped so a disabled/broken Faro never accumulates state.
  private pendingAuthEvents: { stage: AuthFunnelStage; provider: AuthFunnelProvider }[] = [];

  init(): void {
    if (this.initialized || !isPlatformBrowser(this.platformId)) return;
    const win = this.document.defaultView;
    if (!win || !isAllowedFaroHost(win.location.hostname)) {
      this.faroDisabled = true;
      this.pendingAuthEvents = [];
      return;
    }
    const collectorUrl = resolveFaroCollectorUrl(
      environment.grafanaFaro.collectorUrl,
      environment.grafanaFaro.appKey,
    );
    if (!collectorUrl) {
      this.faroDisabled = true;
      this.pendingAuthEvents = [];
      return;
    }
    this.initialized = true;
    // Fire and forget: observability must never block or break startup.
    void this.start(collectorUrl).catch(() => {
      this.faroDisabled = true;
      this.pendingAuthEvents = [];
    });
  }

  /**
   * One bounded auth-funnel step as a Faro custom event
   * (kind=event in Loki, domain 'auth'). No-op when Faro is disabled;
   * queued (capped) while the SDK is still loading. skipDedupe because two
   * identical consecutive steps (e.g. two failed attempts) are both real.
   */
  trackAuthFunnel(stage: AuthFunnelStage, provider: AuthFunnelProvider): void {
    try {
      if (this.faro) {
        this.faro.api.pushEvent('auth_funnel', { stage, provider }, 'auth', {
          skipDedupe: true,
        });
      } else if (!this.faroDisabled && this.pendingAuthEvents.length < 20) {
        this.pendingAuthEvents.push({ stage, provider });
      }
    } catch {
      // Observability must never break sign-in.
    }
  }

  private async start(collectorUrl: string): Promise<void> {
    const [{ FetchTransport, getWebInstrumentations, initializeFaro }, { TracingInstrumentation }] =
      await Promise.all([import('@grafana/faro-web-sdk'), import('@grafana/faro-web-tracing')]);

    // Same-origin /api calls (Vercel rewrites them to the two Render
    // services) plus the direct service origins get a W3C traceparent
    // header, so a browser trace joins the backend trace. Nothing else
    // does — Auth0, Klipy, Firebase and analytics hosts are excluded.
    const propagateTraceHeaderCorsUrls: RegExp[] = [
      new RegExp(`^${escapeRegExp(this.document.location.origin)}/api/`),
      new RegExp(`^${escapeRegExp(environment.userServiceOrigin)}/`),
      new RegExp(`^${escapeRegExp(environment.voiceServiceOrigin)}/`),
    ];

    const faro: Faro = initializeFaro({
      // Keep Grafana's built-in delivery and idempotency, but don't multiply
      // optional telemetry traffic when the collector or network is down.
      transports: [
        new FetchTransport({
          url: collectorUrl,
          concurrency: 1,
          retry: { maxAttempts: 2 },
        }),
      ],
      app: {
        name: 'sadafm-frontend',
        namespace: 'sadafm',
        environment: environment.production ? 'production' : 'development',
      },
      // Errors, Web Vitals, session, view, navigation, user actions,
      // frustration, performance and CSP signals. No console capture and
      // no session replay (see the class comment).
      instrumentations: [
        ...getWebInstrumentations({ captureConsole: false }),
        new TracingInstrumentation({
          // Grafana host identification fallback: one stable host for the
          // frontend app, never a per-browser/per-user identifier.
          resourceAttributes: {
            'service.name': 'sadafm-frontend',
            'service.namespace': 'sadafm',
            'deployment.environment': environment.production ? 'production' : 'development',
            'deployment.environment.name': environment.production ? 'production' : 'development',
            'grafana.host.id': 'sadafm-frontend',
          },
          instrumentationOptions: { propagateTraceHeaderCorsUrls },
        }),
      ],
      sessionTracking: {
        enabled: true,
        persistent: true,
        samplingRate: 1,
      },
      ignoreUrls: [
        faroCollectorIgnorePattern(collectorUrl),
        /auth0\.com/,
        /google-analytics\.com/,
        /klipy\.com/,
        PRIVATE_MESSAGING_API,
      ],
      beforeSend: (item) => isPrivateMessagingPath(item.meta.page?.url ?? '') ||
        isPrivateMessagingPath(this.document.location.pathname) ? null : scrubFaroItem(item),
    });

    this.faro = faro;
    const pending = this.pendingAuthEvents;
    this.pendingAuthEvents = [];
    for (const event of pending) {
      this.trackAuthFunnel(event.stage, event.provider);
    }

    this.syncOpaqueUser(faro);
  }

  /**
   * Attach only the hash of the opaque user id, and drop it on sign-out.
   * Auth0's user$ replays the current user to new subscribers, so
   * subscribing after the SDK loads still picks up a restored session.
   */
  private syncOpaqueUser(faro: Faro): void {
    if (!this.auth) return;
    let lastOpaqueId: string | null = null;
    this.auth.user$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((user) => {
      const opaqueId = readOpaqueUserId(user);
      if (opaqueId === lastOpaqueId) return;
      lastOpaqueId = opaqueId;
      if (!opaqueId) {
        faro.api.resetUser();
        return;
      }
      void hashFaroUserId(opaqueId)
        .then((hash) => {
          // A sign-out or account switch may have landed while hashing.
          if (hash && lastOpaqueId === opaqueId) faro.api.setUser({ hash });
        })
        .catch(() => undefined);
    });
  }
}

