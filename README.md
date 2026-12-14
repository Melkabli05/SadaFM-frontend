# SadaFM-frontend

Live audio rooms for language practice — [https://sadafm.com](https://sadafm.com).
Learn a language by talking: join a room, take a seat on the stage, speak.

Angular 22 · Angular Material 3 · Auth0 · LiveKit · SSR/SSG · Vercel.

## The SadaFM system

Three repositories, one app:

- **This repo — the frontend.** Angular single-page app, server-rendered for public pages.
- [SadaFM-user-service](https://github.com/Melkabli05/SadaFM-user-service) — identity and social graph: profiles, the language matrix, language-exchange matchmaking, follows and blocks. Java 25 / Micronaut 5.
- [SadaFM-live-communication-service](https://github.com/Melkabli05/SadaFM-live-communication-service) — the real-time voice rooms: room lifecycle, stage, presence, grace leases. Java 25 / Micronaut 5 / LiveKit.

The browser talks only to the frontend origin. In production, Vercel rewrites API calls (see `vercel.json`): `/api/v1/users/*` goes to the user service, everything else under `/api/*` goes to the live-communication service. There are no environment variables on Vercel — the config lives in code (`src/environments/environment.ts`): `apiBaseUrl: '/api'`, Auth0 domain `dev-fffl5f080xabhazz.us.auth0.com`, audience `https://api.jtalk.app`.

## Routes

- `/` — homepage, pre-rendered (SSG), indexable.
- `/about` — public page, indexable.
- `/rooms`, `/room`, `/people`, `/profile` — the app itself, behind the Auth0 login; intentionally `noindex`.
- Anything else — 404 page.

## Running locally

Prerequisites: Node.js and npm.

```bash
npm install
npm run dev        # ng serve on http://localhost:3000
```

API calls go to the relative `/api` path. In production Vercel rewrites that to the two Render services; for local development, point `apiBaseUrl` in `src/environments/environment.development.ts` at a running backend.

```bash
npm run build        # production build (generates the sitemap first)
npm run test         # unit tests
npm run lint         # ESLint
npm run format       # Prettier
npm run serve:ssr:app  # serve the SSR build from dist/
```

## Features

- **Rooms hallway** (`features/rooms`): live room list with an adaptive discovery banner (followed hosts live, rooms in your languages, a daily starter topic).
- **Voice rooms** (`features/room`): LiveKit audio, stage seats, hand-raising, reactions, chat.
- **People & matchmaking** (`features/people`): find language-exchange partners by the languages you speak and are learning.
- **Profile** (`features/profile`): your languages, avatar, follows.
- **Public pages** (`features/public`, `features/home`): pre-rendered, indexable, with structured data.

## Design system

Angular Material 3 (`mat-card`, `matButton`, `mat-divider`, `mat-icon`); shared UI lives in `src/app/shared/ui/` (AppButton, FollowButton, EmptyState, UserAvatar, and friends — see `docs/design-system.md`). Brand: the three-bar mark + `SadaFM` in Manrope 700 (`public/brand/`).

## Deploying

Push to `main` — Vercel (project `jtalk`, team `melkabli05s-projects`) builds and deploys automatically to https://sadafm.com (and www). `jtalk-mocha.vercel.app` serves the same app on its own origin; `www` redirects to the apex.

The old name `jtalk` survives only in the Vercel project name and the Auth0 API audience `https://api.jtalk.app` — both deliberately unchanged. Renaming the audience would invalidate tokens; it is a separate migration, not a cosmetic rename.
## Grafana Faro (frontend observability)

Errors, Web Vitals, sessions, navigation and fetch/XHR traces via the
Grafana Faro Web SDK (`src/app/core/services/grafana-faro.ts`). It is
opt-in: with no collector URL configured the SDK never loads and the app
behaves exactly as before. Session replay and console capture are off, and
the only user identifier sent is a hash of the opaque SadaFM user id — no
email, name or username.

### Setup in Grafana Cloud

1. Sign in to Grafana Cloud (instance `vibrantivy361.grafana.net`) and open **Observability > Frontend**.
2. Click **Create new**. Set **Application Name** to `sadafm-frontend`
   (this must match `app.name` in `grafana-faro.ts`; signals are filtered
   by it).
3. Under **CORS Allowed Origins**, add exactly these origins (origins are
   matched exactly; an empty list blocks everything, and changes take up
   to two minutes to propagate):
   - `https://sadafm.com`
   - `https://www.sadafm.com`
   - `https://jtalk-mocha.vercel.app`
   - `http://localhost:3000`
4. Click **Create** and follow the wizard to the configuration page. Copy
   the collector URL it shows — it already embeds the app key:
   `https://faro-collector-<region>.grafana.net/collect/<app-key>`.
   That single value is all the frontend needs; do not split the key out
   unless you prefer the two-variable form below.

### Environment variables

Set in Vercel (Project Settings > Environment Variables) for Production,
or in a local `.env` (see `.env.example`). Both are optional and empty
means disabled; the build never fails on them.

| Variable | Value |
| --- | --- |
| `NG_APP_GRAFANA_FARO_COLLECTOR_URL` | Full collector URL from the Grafana configuration page, app key embedded. Empty = Faro disabled. |
| `NG_APP_GRAFANA_FARO_APP_KEY` | Leave empty when the URL already embeds the key. Only set it when the collector URL ends at `/collect` without the key; it is then appended. |

Redeploy after changing them — the values are baked in at build time by
`scripts/generate-environment.mjs`, like the Auth0/Firebase/GA4 config.
To turn Faro off, clear `NG_APP_GRAFANA_FARO_COLLECTOR_URL` and redeploy.

### Verify

Load https://sadafm.com with DevTools open: the Network tab should show
POSTs to the `faro-collector-…grafana.net/collect/…` URL, and the app
should appear under **Observability > Frontend** in Grafana Cloud with
sessions, Web Vitals and errors. API calls under `/api/` should carry a
`traceparent` header; for those traces to join the backend traces, the
two Render services must accept and propagate `traceparent` (CORS
`Access-Control-Allow-Headers` for direct cross-origin calls).

Notes: session sampling is 1 (every session) while traffic is small —
lower `sessionTracking.samplingRate` in `grafana-faro.ts` if volume or
cost grows. Only `sadafm.com`, `www.sadafm.com`, `jtalk-mocha.vercel.app`
and localhost may send, whatever URL is baked into a build.

References: [Frontend Observability instrumentation setup](https://grafana.com:443/docs/grafana-cloud/monitor-applications/frontend-observability/instrument/faro/),
[Capture traces](https://grafana.com/docs/grafana-cloud/observe-and-act/monitor-applications/frontend-observability/instrument/tracing-instrumentation/?pg=dashboards&plcmt=kubernetes-cluster-filesystem-metrics),
[Session tracking](https://grafana.com:443/docs/grafana-cloud/monitor-applications/frontend-observability/instrument/session-tracking/),
[Web Vitals](https://grafana.com:443/docs/grafana-cloud/monitor-applications/frontend-observability/instrument/web-vitals/).

## Cloudflare Workers migration

Vercel remains the production host during validation. See the
[Cloudflare preview, cutover and rollback runbook](docs/cloudflare-migration.md)
for the parallel deployment and verification checklist.
