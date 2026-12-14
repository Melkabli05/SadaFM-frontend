# SadaFM frontend: Vercel to Cloudflare Workers

This migration moves the Angular browser build and the same-origin API gateway only. It does not move the Micronaut services, Auth0, Neon, Upstash, Firebase or LiveKit. The browser still connects to LiveKit directly. Keep the Vercel project, domains and credentials intact during validation.

## Preview on Workers Free

1. In Workers & Pages, import `Melkabli05/SadaFM-frontend` from GitHub. Grant the Cloudflare GitHub application access to **this repository only** if needed.
2. Use the existing GitHub-linked `sadafm-frontend` Worker as the preview. Its deploy command explicitly overrides the default name in `wrangler.jsonc`. Before the change reaches `develop`, use the migration branch for the first preview build. After merge, use `develop` as this Worker's deployment branch. Disable all other preview-branch builds to avoid using quota on every feature commit.
3. Project root: repository root. Build command: `bun install --frozen-lockfile && npm run build:cloudflare`. Deploy command: `npx --yes wrangler@4.173.1 deploy --name sadafm-frontend`. Build variables: `NODE_VERSION=24`, `BUN_VERSION=1.4.5`, `NG_CLI_ANALYTICS=false`, `SADAFM_CLOUDFLARE_PREVIEW=1`. Use the **build** variables section; Worker runtime secrets do not reach Angular's build.
4. Copy the frontend variables from the Vercel Preview scope or use equivalent test-environment values. See `.env.example`. Keep `NG_APP_API_BASE_URL` relative (`/api`) and leave `NG_APP_NOTIFICATIONS_STREAM_URL` unset to test the Cloudflare SSE proxy. Cloudflare preview builds disable GA4 and Faro so preview traffic cannot pollute production telemetry. Production builds retain the existing configuration. Never copy server secrets into the Angular build, Git or chat: everything compiled into the frontend is visible to browsers. The Cloudflare build fails rather than deploying missing required configuration.
5. Use the stable `workers.dev` URL for testing. In Auth0, add the exact preview origin to the relevant test SPA app's allowed callback, logout and web origins, following the same path conventions as the existing deployment. Do not use a wildcard or change the API audience. Review Render browser-origin restrictions and Firebase Authorized Domains or key restrictions where applicable. Use test accounts/data for write, microphone, and push flows.

The Worker deploys only `dist/app/browser`, not the Express server. Cloudflare serves the pre-rendered public pages and real 404s. Private deep links serve the no-index CSR shell via internal rewrites; URLs stay unchanged. Only API paths are configured Worker-first. The Worker uses the two fixed Render origins, excludes internal notifications and the old cron endpoint, and forwards authenticated API/SSE responses without reading the stream. The old Vercel schedule is unchanged during evaluation; no Cloudflare keep-alive cron is enabled. Decide explicitly whether it is needed before retiring Vercel, and account for Render cold starts in that decision. Vercel analytics scripts are disabled in the Cloudflare build; existing GA4 and optional Faro stay available.

## Before releasing

- Verify public page metadata and indexability on `/`, `/about` and `/privacy`; verify private links and 404 status. Verify the Auth0 sign-in/callback/sign-out sequence and restored sessions after refresh and install/update of the PWA.
- Verify user/live API routing, avatar upload and read, notification SSE first event, heartbeats, reconnect and background/foreground behavior, and errors without redirects to the SPA. Verify Firebase push with a test account. Check real LiveKit join, mic, leave, and navigation during a call.
- Check requests served by the Worker on the Free plan. Static assets are not metered as dynamic requests; gateway calls and SSE connections/reconnections count. Keep this distinction when evaluating quota. Confirm the two Render services have sufficient capacity independently.
- Keep DNS unchanged until this checklist passes and an explicit cutover is approved.

## Production and rollback

Create a separate Worker from reviewed `main`, with production build variables and without `SADAFM_CLOUDFLARE_PREVIEW`. In the production project's deploy command use `npx --yes wrangler@4.173.1 deploy --name sadafm-web` (the dashboard project name must agree). Keep Git previews disabled on that Worker. Attach `sadafm.com` only at cutover. Record affected apex and www DNS records/settings first, and preserve mail, TXT and unrelated records. Preserve the existing permanent `www.sadafm.com` → `https://sadafm.com` redirect (path and query included) with a host-specific Cloudflare redirect rule; do not enable a catch-all redirect. Check TLS, HTTP redirects, PWA updates and login again on the production host.

If it fails smoke testing, remove the Worker custom domain attachment and restore the recorded Vercel apex/www configuration; verify the previous Vercel deployment, TLS and Auth0 login. Keep the active Vercel project available during the rollback window, and only decide on retirement or disabling its cron after production is stable.

- [Cloudflare Static Assets](https://developers.cloudflare.com/workers/static-assets/)
- [Cloudflare Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/)
- [Static asset billing and limits](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
