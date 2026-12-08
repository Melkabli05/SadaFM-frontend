# Native app setup

## Current scope

The native target is an Angular 22 app in a Capacitor 8 WebView. Its native entry uses Ionic for the shell, route outlet, menus, tabs, toast feedback, and refreshable rooms/notifications pages. The web/PWA entry keeps its existing shell, router outlet, service worker, and web Auth0 client. Angular Material remains on feature screens and dialogs that are not migrated yet. See [the Ionic adoption ADR](adr/ionic-adoption.md) for component ownership, lifecycle rules, and the Material burn-down plan.

The reviewed app id is `com.sadafm.app`, app name `SadaFM`, and custom authentication scheme `sadafm`. Confirm the bundle/application id before store submission. Room deep links, native push, and native audio behavior are outside the current phase.

## Phase 4 build-size note

The production web build's initial bundle is 1.35 MB raw (1.10 MB JavaScript and 247.36 kB CSS), unchanged from the Phase 3 baseline. The native initial bundle is 1.74 MB raw (1.47 MB JavaScript and 268.85 kB CSS), up about 220 kB from the 1.52 MB Phase 3 native baseline due to the Ionic router, tab/menu shell, and Ionic component runtime. The 1 MB warning remains; the native error ceiling is 1.8 MB so this required shell can build. The native bundle remains a follow-up optimization target.

## Local prerequisites and commands

- Node.js 24 or newer and Bun 1.4.5 (the repository lockfile is `bun.lock`).
- Android Studio with the Android SDK and a JDK supported by the generated Gradle project.
- macOS with Xcode and Xcode command line tools for iOS.

```sh
npx bun@1.4.5 install --frozen-lockfile
npm run build:native
npx cap sync
npx cap run android
npx cap run ios
```

The native build emits `dist/native/www`, disables Angular SSR and the service worker, and takes its absolute API base from `NG_APP_NATIVE_API_BASE_URL` (default `https://sadafm.com/api`). The native notifications stream is built from that same API base. Set `NG_APP_NATIVE_AUTH0_CLIENT_ID` to the client id of the native Auth0 application before testing sign-in. These values are public client configuration; never put client secrets, signing keys, or service credentials in the frontend.

## URLs and CORS

The configured WebView origins are:

| Target                           | Origin                  |
| -------------------------------- | ----------------------- |
| iOS (`iosScheme: capacitor`)     | `capacitor://localhost` |
| Android (`androidScheme: https`) | `https://localhost`     |
| Production web app               | `https://sadafm.com`    |

Both `SadaFM-user-service` and `SadaFM-live-communication-service` need explicit CORS allowlists containing `https://sadafm.com`, `capacitor://localhost`, and `https://localhost`. Replace any wildcard origin rule with these exact origins. The APIs use bearer tokens rather than cross-origin cookies. Allow the methods already used by the API (`GET`, `POST`, `PUT`, `PATCH`, and `DELETE`) and request headers `Authorization`, `Content-Type`, and `Last-Event-ID`; expose `Retry-After` for stream throttling. Apply this through the services' Micronaut `micronaut.server.cors.configurations.*` settings and verify preflight requests for JSON writes and the authenticated SSE `GET`. No backend changes were made in this branch.

The app constructs API and fallback SSE URLs from `environment.apiBaseUrl`. Notification streaming uses `fetch()` so it can retain its current streaming parser, bearer header, reconnect cursor, and abort behavior; do not enable `CapacitorHttp` without revalidating streaming. The production web stream's existing direct endpoint and proxy fallback are preserved.

## Auth0 setup

Create a separate Auth0 **Native** application for Capacitor; keep the existing SPA client for the web app. Configure it as a public client with Authorization Code + PKCE, no client secret, and refresh-token rotation. Add its client id to `NG_APP_NATIVE_AUTH0_CLIENT_ID`. The native SDK uses refresh tokens with iframe fallback disabled.

For the Auth0 tenant domain configured by `NG_APP_AUTH0_DOMAIN`, add this exact value to both **Allowed Callback URLs** and **Allowed Logout URLs**:

```text
sadafm://<NG_APP_AUTH0_DOMAIN>/capacitor/com.sadafm.app/callback
```

For **Allowed Web Origins** and **Allowed Origins (CORS)** on the Native application, add:

```text
capacitor://localhost
https://localhost
```

Keep `https://sadafm.com` in the existing web SPA's settings. The `sadafm://...` value is a redirect URI, not an HTTP origin, so it belongs in callback/logout settings rather than CORS origin lists.

The OS scheme handler is registered on Android and iOS. The app accepts only the configured `sadafm` scheme, Auth0 tenant host, and `/capacitor/com.sadafm.app/callback` path. Auth0's SDK processes the response and validates the stored PKCE transaction state; unknown schemes and paths are ignored. Login and logout open the Auth0 URL through Capacitor Browser. On iOS that plugin uses `SFSafariViewController`, which does not share cookies with Safari; decide whether that SSO behavior is acceptable or whether an `ASWebAuthenticationSession` integration is required.

Auth0 refresh tokens use the SDK's `localstorage` cache, matching the current web session approach. This storage is accessible to JavaScript in the WebView and is a security tradeoff; refresh-token rotation limits token lifetime but does not make local storage equivalent to OS-secured storage. A secure-storage plugin is not included. Decide whether the app's threat model requires a maintained Keychain/Keystore-backed storage integration before store release.

## DPoP status

DPoP remains disabled as requested. `dpop-headers.ts` currently obtains an Auth0 access token and sends only `Authorization: Bearer ...`; the HTTP interceptor and SSE tests assert that no `DPoP` header is sent. There is no DPoP proof builder, `htu` computation, nonce state, or persisted DPoP key in this frontend, so no `htu` behavior was changed or tested. If DPoP is enabled later, its target URI must be derived from the actual absolute request URL (without query or fragment), never from the WebView origin.

## Native project and signing

`android/` and `ios/` contain generated Capacitor projects and plugin registrations. Android debug/release signing, iOS Team ID, provisioning profiles, store identifiers, and release certificates are not configured here. Keep keystores, provisioning profiles, signing certificates, and service credentials out of Git.

## Manual device QA still required

Run the following on a real iPhone and Android phone before release. Expected behavior is listed for each step; emulator and device behavior has not been verified from this machine.

1. Install the native build and sign in with two accounts. Auth0 opens outside the WebView, returns through the `sadafm://` callback, validates PKCE state, and lands on the requested route. An altered state or unrelated scheme/path must not authenticate or navigate.
2. Sign out. Auth0 returns through the registered logout URI, the in-app browser closes, and the app shows a signed-out state.
3. Relaunch after a successful login. The rotated refresh-token session restores or returns cleanly to sign-in if the stored refresh token is unavailable.
4. Open rooms and profile. API calls go to the configured HTTPS API host with a bearer token; both services return CORS headers for the native WebView origin.
5. Open notifications and keep the app active. The authenticated SSE stream stays open, reconnects after network loss, and resumes from `Last-Event-ID`.
6. Confirm native and web builds do not register the Angular service worker in the WebView; the web PWA continues to use its existing service worker and web push flow. Pull to refresh on Rooms and Notifications and confirm the Ionic refresher completes after each request.
7. Test a notched iPhone and an Android edge-to-edge device in light and dark mode. Content stays clear of system bars, status text contrasts with the themed background, and no safe-area padding is doubled.
8. Test the room chat composer, grammar correction input, and search with the keyboard open. Focused controls and their actions remain visible.
9. Press Android back with a Material dialog open, a Material sheet open, an Ionic menu open, a navigable route, and at the app root. The top overlay closes first, Ionic route history is used next, and the app exits only at the root.
10. Join a voice room with two accounts. Verify microphone permission, publish/receive audio, mute, device switching, room leave cleanup, app background/resume, a phone-call interruption, Bluetooth change, and network reconnect. Do not treat WebView background audio as supported until those device checks pass.

## Remaining work beyond this phase

Room App Links/Universal Links and their `.well-known` files, native push registration and backend delivery, and LiveKit background audio are not implemented. Apple Team ID, Android signing fingerprint, Auth0 native client id, native-device verification, and the secure-storage decision remain outstanding.
