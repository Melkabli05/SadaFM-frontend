# Chats frontend implementation

Private Chats extends the existing room shell. Navigating into Chats does not change the LiveKit session or replace the return-to-room controls. The mobile thread has its own focused view; desktop keeps the inbox visible. Inbox previews, consent, restrictions, timestamps and per-thread unread counts come from User Service.

## Contract and activation

- The matching User Service candidate is `review/messaging-hardening` at `b43896246aff81669ad8f0eeb3acf12c9dbc2e52`. This client uses the existing conversation API and the keyset `/api/v1/message-requests/page` route.
- The frontend build setting is `NG_APP_MESSAGING_ENABLED=true`. The app also requires an authenticated `GET /api/v1/conversations/privacy` response with `eligible: true`. Active accounts are eligible regardless of their incoming preference. A disabled backend, suspended account, account change or unavailable endpoint never enables navigation based on a client guess.
- Incoming messages are off by default. In **Settings → Privacy & safety**, people can choose No one, Mutual followers, or Everyone (others send a request first). The web client uses `privacy.messagingContactPolicy` when the preferences API exposes it. Until that server rollout, the setting reads and writes the existing `/api/v1/conversations/privacy` endpoint. Account restrictions, blocks and abuse limits still apply.
- Before a wide rollout, verify with real devices and synthetic accounts that new users can set the policy, nonmutual requests need acceptance, and block, logout and reconnect remain reliable. Local Chromium fixtures do not replace physical Safari/iOS and Chrome/Android checks.
- Reverting either flag removes access, with the backend remaining authoritative. Do not remove Flyway migrations to rollback access. Confirm the application no longer exposes Chats after the frontend asset rollout.

## Data handling

A message is keyed by sender and client message ID across optimistic, HTTP and SSE-reconciled states. Retries reuse the original immutable payload. History and drafts are bounded and held in memory only. Account changes cancel outstanding requests and clear drafts, history, unread previews and request data. The existing authenticated, account-scoped notification stream carries revision-only `messaging.refresh` signals; HTTP returns the authoritative content. Reconnect refreshes the current bounded pages; it is not content replay. Cloudflare, Vercel, local development and the Node proxy direct messaging requests to User Service. Private routes are client-rendered, and private payloads are excluded from SSR transfer caching, service-worker data caches and telemetry.

## Intentionally unavailable

The backend does not expose a global unread summary, full inbox search, a direct conversation/permissions lookup, or full requester profiles in the request DTO. Chats therefore does not invent an app-wide unread number or search filter. Unresolved deep links may show authorized history with the composer withheld until active state is known. Request names use existing matching participant data when available. Starting a message does not claim delivery, presence or direct-send eligibility. Attachments, editing, receipts, typing and reactions remain off. The older proposed mockups are illustrative; the implementation uses the active Ocean & Coral Material roles in `DESIGN.md`.

## Expressive UI

The inbox uses one preview per row: restriction, failed send, draft, pending state, then the server preview. Unread counts and ordering stay with the server. New message uses authenticated People search, and optional starters only fill the draft. Confirmed message groups, contextual reporting, a growing composer, and the existing compact room player share the same Ocean & Coral theme. Search applies to People in the picker; Chats still does not expose a server-backed inbox search or total unread count. Corrections, translation, reactions and embedded room shares are not enabled by these design changes.
