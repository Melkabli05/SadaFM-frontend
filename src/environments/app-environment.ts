export interface AppEnvironment {
  readonly production: boolean;
  readonly apiBaseUrl: string;
  readonly notificationsStreamUrl: string;
  readonly vapidPublicKey: string;
  readonly klipyApiKey: string;
  readonly auth0: {
    readonly domain: string;
    readonly clientId: string;
    readonly audience: string;
  };
}
