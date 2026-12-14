# SadaFM integration and release evidence

The Angular 22 / Angular Material 3 application in this repository is the frontend. The two Java 25 Micronaut 5 services own the HTTP contracts. The endpoint inventory covers 22 user operations and 32 voice-service operations, including the signed webhook. Each table identifies its source revision. [API fields, operations and validation](api.md)

## System and trust boundaries

| Component | State and responsibilities |
| --- | --- |
| Auth0 | Universal Login handles registration, login and logout. The browser requests the shared SadaFM API audience. Both services verify JWT signature against tenant JWKS, issuer, audience, expiry and a UUID user claim (default `https://sadafm.app/user_id`). Profile creation after a missing `GET /me` is separate from registering the Auth0 identity. Deleting the SadaFM profile leaves Auth0 identity management with Auth0. |
| User service | JDBC repositories and Flyway own profiles, uploaded pictures, languages, follows and blocks in PostgreSQL. Redis caches summaries and social sets. Committed profile changes publish on `user-events`. Batch summaries omit language matrices. Individual profiles carry them. Blocking severs follows both ways and affects directory results. |
| Voice service | PostgreSQL owns room definitions. Redis holds the live roster, stage, hand queue, leases, chat and reaction state. Lua performs atomic stage changes. Redis pub/sub distributes the hallway feed. LiveKit server SDK calls issue room-scoped grants and change participant permissions. The signed webhook updates media presence. |
| Browser | Auth0 access tokens authenticate same-origin HTTP and SSE. The current SDK settings persist refresh tokens in browser storage. The ephemeral LiveKit join token stays in memory. Room audio and server data travel directly to the returned LiveKit URL. The only stored room reference is an ID in session storage. |

One host can have one open room. Creating another returns the existing session. Room size is 2–12 stage seats including the host. Joining is as a listener unless a seat already belongs to the caller. A participant may claim an open seat or raise a hand. Vacating a seat can promote the next queued participant. Host departure and closing the room are distinct actions. Media disconnect gives seated non-host speakers a grace lease (30 seconds by default). Redis expiry notifications and delivery of the LiveKit webhooks matter for recovery.

Both services use RFC 9457 problem documents. A client should preserve the original status and detail, including a conflict on profile creation or a throttled comment. The username can change under the configured interval despite the older README saying it is fixed. Updates that include learning languages replace the entire list. The backend validates both membership and host-only actions. Comment deletion, chat mute, pinning, stage moderation, kicking, editing and closing are host operations. A kick records the backend's room ban. There is no separate invitation acceptance, moderator role, configurable timeout or transfer-host API.

## Transport contracts

| Channel | Messages and recovery |
| --- | --- |
| Authenticated HTTP SSE, `GET /api/v1/voice-rooms/feed` | `SNAPSHOT` carries `rooms`. `ROOM_OPENED` and `ROOM_UPDATED` carry `room`. `ROOM_CLOSED` carries `roomId`. `ROOM_STATS` carries `roomId` and `live` with speakers, participantCount and handRaiseCount. Empty named pings occur every 20 seconds. Reconnecting starts a new snapshot. The Material hallway also has a REST polling fallback. |
| LiveKit `room-events` | JSON with type, roomId and timestamp. Stage and hand events carry a stage snapshot, speaker reconnect events identify targetUserId, presence carries joined/left IDs and count, room edits carry settings, reaction bursts carry user/reaction pairs and profile updates carry profileUpdate. The Java envelope and enum also define comment pin events. |
| LiveKit `room-chat` | Posts carry the comment, deletes and pins identify commentId. Reaction events carry commentId, targetUserId, reaction and previous. Null reactions remove the previous selection. Chat mute events identify targetUserId. Topic changes carry the replacement topic or clear it. Snapshot pin state lives on each comment as pinnedAt. Muted-user lists are viewer-dependent. |
| LiveKit media and webhook | Create/join/stage-join returns room, role, canPublishAudio, liveKitUrl and liveKitToken. The join token defaults to two minutes. Listeners subscribe, publishers can send microphone audio only, clients cannot publish data. The client accepts server-originated packets. LiveKit sends signed participant join/leave notifications directly to the voice service at `POST /webhooks/livekit`. There is no SadaFM application WebSocket endpoint or client heartbeat. |

## Flows and Material coverage

| Flow | Material entry point and integration |
| --- | --- |
| Sign in, return to a room, onboard, profile and appearance | Auth0 redirect, guarded shell, profile read/create/patch, native and learned languages, versioned avatar upload and account deletion. Appearance is a browser preference. The session and profile services remain shared. |
| Directory and relationships | People uses backend matchmaking and prefix search, follow/unfollow and block. Profile Overview loads followers, following and blocked accounts, supports pagination and unblocking. Room participant profiles resolve by UUID. |
| Hallway and host tools | Room cards consume authenticated feed/list calls and batched identities. Creation consumes the session returned by the service. Hosts edit title, topic and seats, moderate participants and close rooms. |
| Stage and presence | LiveKit drives remote audio, mute, active speakers and connection status. REST supplies authoritative roster and hand queue. The stage supports direct seat claims, hand raise/lower, host promotion/demotion/mute and removal. Reconnection refreshes room, roster, stage and chat. |
| Chat and reactions | Chat opens from the service snapshot. Text, replies, corrections, room bursts and comment reactions go to the backend. The host can mute chat, delete comments, pin a topic and pin a comment. The existing stage banner presents one pin at a time. |
| Unsupported prototype controls | Speaking simulation and chat-error simulation were removed from visible actions. Participant removal uses the kick contract. Separate moderator assignment, stage invitations and translation would require additional contracts. |

## Deployment

Vercel serves the built browser directory. The user-service rewrite precedes the broader voice rewrite. The SPA fallback targets Angular's emitted `index.csr.html`. Private API responses use `Cache-Control: private, no-store`. Static assets have independent cache rules. The local Express server supports streamed requests and responses. `USER_SERVICE_URL` and `VOICE_SERVICE_URL` override its upstream origins. Vercel uses the destinations in vercel.json. Node's system CA option allows the local proxy to trust the workstation trust store while validating TLS. [Vercel rewrites](https://vercel.com/docs/routing/rewrites)

Each Render blueprint builds its service Dockerfile, uses the cloud profile and exposes liveness. The frontend Auth0 audience and tenant match the blueprint values. Auth0 must allow the actual application origin as a callback, logout URL and web origin. The voice service needs LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET. Configure the webhook on the LiveKit project against the Render voice origin. Browser signaling and WebRTC media bypass Vercel. SSE runs over the HTTP rewrite and can reconnect if a proxy cuts the stream.

The cloud configuration contains database connection credentials in source. Before treating this deployment as production-ready, move the database and Redis credentials into Render secrets and rotate the existing values with the database operators. This requires coordinated infrastructure access and changes to both service configurations. No credentials are included here.

One backend reliability issue remains in comment moderation. CommentRepository pins and unpins by reading the Redis list, finding an index in the returned copy, then writing to that index with LSET. Concurrent deletion or trimming can move the index before the write. An atomic operation that checks the comment ID and updates its pin would preserve the existing API. This finding comes from source inspection.

The web audio processor uses the official Krisp package on a local microphone, checks browser support and reads the processor's enabled state. Echo cancellation, automatic gain control and browser noise suppression remain available independently. Enhanced processing depends on the browser, LiveKit deployment, model access and project entitlement. Billing and compatibility need checking against the selected plan. [LiveKit noise cancellation](https://docs.livekit.io/transport/media/noise-cancellation/) · [LiveKit Cloud comparison](https://docs.livekit.io/intro/cloud/)

## Verification scope

This document records the integration contracts as inspected; it is not a
release checklist. Current verification is the frontend unit tests
(`npm run test`), the production build on Vercel, and live checks against
https://sadafm.com after each deploy. Authenticated end-to-end acceptance
(two participant sessions, device switching, audio, push delivery) is
checked manually against production.
