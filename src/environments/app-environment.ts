export interface AppEnvironment {
  readonly production: boolean;
  readonly messagingEnabled?: boolean;
  readonly cloudflareWebAnalyticsToken?: string;
  readonly apiBaseUrl: string;
  readonly userServiceOrigin: string;
  /** True only when this build is served behind a WebSocket-capable same-origin proxy. */
  readonly chatSocketViaProxy?: boolean;
  readonly voiceServiceOrigin: string;
  readonly notificationsStreamUrl: string;
  /** Firebase Cloud Messaging web config (project "SadaFM Push"). */
  readonly firebase: {
    readonly apiKey: string;
    readonly authDomain: string;
    readonly projectId: string;
    readonly storageBucket: string;
    readonly messagingSenderId: string;
    readonly appId: string;
    /** FCM VAPID public key used by getToken — NOT the old app VAPID key. */
    readonly vapidKey: string;
  };
  /** Google Analytics 4 Measurement ID (NG_APP_GA_MEASUREMENT_ID). Empty = analytics disabled. */
  readonly gaMeasurementId: string;
  /**
   * Grafana Faro frontend observability. collectorUrl is the full collector
   * URL from Grafana Cloud Frontend Observability, app key already embedded
   * (NG_APP_GRAFANA_FARO_COLLECTOR_URL); appKey is only needed when the URL
   * ends at /collect without the key (NG_APP_GRAFANA_FARO_APP_KEY).
   * Empty collectorUrl = Faro disabled, SDK never loads.
   */
  readonly grafanaFaro: {
    readonly collectorUrl: string;
    readonly appKey: string;
  };
  readonly klipyApiKey: string;
  readonly auth0: {
    readonly domain: string;
    readonly clientId: string;
    readonly audience: string;
  };
}
