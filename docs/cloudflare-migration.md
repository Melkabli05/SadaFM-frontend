# SadaFM frontend: Vercel to Cloudflare Workers

This migration moves the Angular browser build and the same-origin API gateway only. It does not move the Micronaut services, Auth0, Neon, Upstash, Firebase or LiveKit. The browser still connects to LiveKit directly. Keep the Vercel project, domains and credentials intact during validation.

## Preview on Workers Free

1. In Workers & Pages, import `Melkabli05/SadaFM-frontend` from GitHub. Grant the Cloudflare GitHub application access to **this repository only** if needed.
2. Use the existing GitHub-linked `sadafm-frontend` Worker as the preview. Its deploy command explicitly overrides the default name in `wrangler.jsonc`. Before the change reaches `develop`, use the migration branch for the first preview build. After merge, use `develop` as this Worker's deployment branch. Disable all other preview-branch builds to avoid using quota on every feature commit.
3. Project root: repository root. Build command: `bun install --frozen-lockfile && npm run build:cloudflare`. Deploy command: `npx --yes wrangler@4.173.1 deploy --name sadafm-frontend`. Build variables: `NODE_VERSION=24`, `BUN_VERSION=1.4.5`, `NG_CLI_ANALYTICS=false`, `SADAFM_CLOUDFLARE_PREVIEW=1`. Use the **build** variables section; Worker runtime secrets do not reach Angular's build.
4. Copy the frontend variables from the Vercel Preview scope or use equivalent test-environment values. See `.env.example`. Keep `NG_APP_API_BASE_URL` relative (`/api`) and leave `NG_APP_NOTIFICATIONS_STREAM_URL` unset to test the Cloudflare SSE proxy. Cloudflare preview builds disable GA4 and Faro so preview traffic cannot pollute production telemetry. Production builds retain the existing configuration. Never copy server secrets into the Angular build, Git or chat: everything compiled into the frontend is visible to browsers. The Cloudflare build fails rather than deploying missing required configuration.
5. Use the stable `workers.dev` URL for testing. In Auth0, add the exact preview origin to the relevant test SPA app's allowed callback, logout and web origins, following the same path conventions as the existing deployment. Do not use a wildcard or change the API audience. Review Render browser-origin restrictions and Firebase Authorized Domains or key restrictions where applicable. Use test accounts/data for write, microphone, and push flows.

The Worker deploys only `dist/app/browser`, not the Express server. Cloudflare serves the pre-rendered public pages and real 404s. Private deep links serve the no-index CSR shell via internal rewrites; URLs stay unchanged. API paths, the root path and the short/lowercase brand-asset aliases (`/icons/icon-192.png`, `/icons/icon-512.png`, `/brand/sadafm-mark.svg`) are configured Worker-first: the Worker redirects `www.sadafm.com` to the apex (308, path and query preserved) when it receives the request, and serves the aliases from the canonical `icon-192x192.png` / `icon-512x512.png` / `SadaFM-mark.svg` assets. The Worker uses the two fixed Render origins, excludes internal notifications and the old cron endpoint, and forwards authenticated API/SSE responses without reading the stream. The old Vercel schedule is unchanged during evaluation; no Cloudflare keep-alive cron is enabled. Decide explicitly whether it is needed before retiring Vercel, and account for Render cold starts in that decision. The app no longer ships Vercel Analytics or Speed Insights. Existing GA4 and optional Faro stay available in production. Keep provider-neutral observability rather than double-instrumenting users.

## Optional branch previews

Use Worker Previews from the staging Worker only for explicitly selected branches. Set the Workers Builds build command to `bun install --frozen-lockfile && npm run build:cloudflare:preview`; use `npx --yes wrangler@4.173.1 preview` for its Preview command (not `deploy` or `--env production`). The top-level `previews` block opts in to this command. Keep the `ASSETS` configuration at the top level, where Wrangler reads the branch build output.

Give these builds the required **build-time** test values in `.env.example`: a generic `bun run build` can succeed with Auth0 placeholders and skips Cloudflare's private-route rewrites, headers and no-index staging. Use the exact generated preview origin in your test Auth0 configuration if sign-in is required. The fixed API proxy origins are unchanged; use test users and data. Neither a failed legacy build nor this file change updates dashboard settings, retries a build, or changes the production Worker.

## Before releasing

- Verify public page metadata and indexability on `/`, `/about` and `/privacy`; verify private links and 404 status. Verify the Auth0 sign-in/callback/sign-out sequence and restored sessions after refresh and install/update of the PWA.
- Verify user/live API routing, avatar upload and read, notification SSE first event, heartbeats, reconnect and background/foreground behavior, and errors without redirects to the SPA. Verify Firebase push with a test account. Check real LiveKit join, mic, leave, and navigation during a call.
- Check requests served by the Worker on the Free plan. Static assets are not metered as dynamic requests; gateway calls and SSE connections/reconnections count. Keep this distinction when evaluating quota. Confirm the two Render services have sufficient capacity independently.
- Keep DNS unchanged until this checklist passes and an explicit cutover is approved.

## Production, legacy redirect and rollback

Do not remove the Vercel routing or keep-alive configuration while public traffic still uses it. After Cloudflare stabilizes, keep the Vercel project only as an HTTP redirect (not a second running frontend):

1. Once Cloudflare serves the apex over HTTPS and production smoke checks pass, edit the existing `jtalk-mocha.vercel.app` domain in Vercel and set a domain-specific redirect to `sadafm.com`. Leave the apex attachment on Vercel during the rollback window; do not set a redirect on the apex itself.
2. Start with a temporary redirect during the rollback window. Verify that `/`, an existing room link and a query string reach the equivalent path and query on `https://sadafm.com`, with no host loop. Then make the legacy redirect permanent (308). Test the actual default Vercel domain; do not assume a redirect configured on another domain also covers it.
3. Once the rollback window passes, stop Vercel Git deployments and retire the legacy cron. Leave the Vercel project/domain in place so the redirect still resolves. If the dashboard does not permit a redirect for the generated domain, use a minimal redirect-only deployment on that existing Vercel project after the cutover; it must not serve the Angular build or proxy API calls.
4. Remove the remaining `vercel.json` runtime configuration and obsolete `api/keep-alive.mjs` after the old deployment no longer serves the app. Retain the previously working Vercel deployment and record how to promote it until rollback is no longer needed.

References: [Vercel domain redirects](https://vercel.com/docs/domains/working-with-domains/deploying-and-redirecting), [Cloudflare Worker custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/).


Create a separate Worker from reviewed `main`, with production build variables and without `SADAFM_CLOUDFLARE_PREVIEW`. In the production project's deploy command use `npx --yes wrangler@4.173.1 deploy --env production`. The production environment targets `sadafm-web` and disables both `workers.dev` and version preview URLs; the staging Worker remains separate. Keep Git previews disabled on that Worker. Attach `sadafm.com` only at cutover. Cloudflare cannot attach the apex custom domain while the existing Vercel CNAME remains; record the full apex and www routing state first, remove only the conflicting apex record when ready to attach, and preserve mail, TXT and unrelated records. If custom-domain provisioning fails, restore the saved record right away. Preserve the existing permanent `www.sadafm.com` → `https://sadafm.com` redirect (path and query included) with a host-specific Cloudflare redirect rule; do not enable a catch-all redirect. Check TLS, HTTP redirects, PWA updates and login again on the production host.

If it fails smoke testing, disable the new redirect if enabled, remove the Worker custom domain attachment, and restore the recorded Vercel apex/www configuration; verify the previous Vercel deployment, TLS and Auth0 login. Keep the active Vercel project available during the rollback window, and only decide on retirement or disabling its cron after production is stable.

- [Cloudflare Static Assets](https://developers.cloudflare.com/workers/static-assets/)
- [Cloudflare Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/)
- [Static asset billing and limits](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)

## Cloudflare Web Analytics (Free)

Reuse the existing **sadafm.com** Web Analytics site. Configure its public beacon token as the production Workers **build** variable `NG_APP_CLOUDFLARE_WEB_ANALYTICS_TOKEN`. The Angular app loads the official beacon once, on the exact production host only. It skips local and preview builds and OAuth callback documents. This replaces Vercel Analytics and Speed Insights for page traffic and browser performance; GA4 and optional Faro retain their existing roles.

At cutover, switch the existing Web Analytics site to manual installation (turn off automatic script injection without deleting the site or its data). Never enable both methods: duplicate beacons would skew metrics, and rewriting HTML at the edge can invalidate the Angular service worker's asset hashes. Confirm there is one beacon script and that an actual page-view/performance event reaches Cloudflare before calling collection live. Ad blockers and visitor preferences can limit reported traffic.

Reference: [Cloudflare Web Analytics FAQs](https://developers.cloudflare.com/web-analytics/faq/).
