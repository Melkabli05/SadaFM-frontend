export interface AppEnvironment {
  readonly production: boolean;
  readonly apiBaseUrl: string;
  readonly userServiceOrigin: string;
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
  readonly klipyApiKey: string;
  readonly auth0: {
    readonly domain: string;
    readonly clientId: string;
    readonly audience: string;
  };
}
