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

- **Rooms hallway** (`features/rooms`): live room list with a photo hero banner whose scenes follow the season and the time of day — sunny evening pictures end at 19:00 in autumn and winter, when it is already dark. The pictures are warm by design, never cold or bleak.
- **Voice rooms** (`features/room`): LiveKit audio, stage seats, hand-raising, reactions, chat.
- **People & matchmaking** (`features/people`): find language-exchange partners by the languages you speak and are learning.
- **Profile** (`features/profile`): your languages, avatar, follows.
- **Public pages** (`features/public`, `features/home`): pre-rendered, indexable, with structured data.

## Design system

Angular Material 3 (`mat-card`, `matButton`, `mat-divider`, `mat-icon`); the primary action button is the global `btn-lg-pill` 48px tonal pill (see `src/styles/_material-overrides.scss`). Brand: the three-bar mark + `SadaFM` in Manrope 700 (`public/brand/`).

## Deploying

Push to `main` — Vercel (project `jtalk`, team `melkabli05s-projects`) builds and deploys automatically to https://sadafm.com (and www). `jtalk-mocha.vercel.app` 308-redirects to sadafm.com.

The old name `jtalk` survives only in the Vercel project name and the Auth0 API audience `https://api.jtalk.app` — both deliberately unchanged. Renaming the audience would invalidate tokens; it is a separate migration, not a cosmetic rename.
