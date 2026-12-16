# SadaFM Chats — Product & engineering specification

**Version 0.1 · 10 December 2026 · Proposed baseline**

Private messaging extends SadaFM's voice-room and language-exchange experience. This specification consolidates the preceding design proposal; it is not an audit of the actual repositories. All limits, policies, API names and deployment choices are proposed until validated. The accompanying SVGs are editable vector mockups, not screenshots of implemented software. Open `index.html` in a browser; diagrams and mockups also have PNG exports. `schema.sql` is an illustrative PostgreSQL starting point, not a production migration.

For the implemented frontend, the actual backend contract and rollout gates, see [Chats implementation](IMPLEMENTATION.md).

## 1. Product scope and priorities

The product loop is discover a room → meet people → follow → continue privately → practise languages → return to rooms. Do not build a generic messenger or replace voice rooms.

| Release | Scope |
|---|---|
| Foundation | Direct conversations, text, inbox, message requests, unread counts, send/retry, read position, blocking/reporting, rate limits, privacy, reconnect |
| V1 completion | Replies, reactions, GIFs/emojis, room shares/invitations, edit/delete, mute, typing, conversation search; delivery receipts only if reliable |
| Phase 2 | Images, voice notes, translation, corrections, transliteration, transcription, playback speed, vocabulary |
| Future | Private audio calls, group chat, intentional language partnerships |
| Out of scope | Video calls, broad file sharing, forwarding in V1 |

## 2. UX and navigation

Mobile: five destinations Rooms, People, Chats, Alerts, Profile. Move create-room FAB into Rooms (proposed change to current shell; validate with product). Inbox route opens conversation route; hide global navigation inside a conversation, preserve back state and per-conversation drafts. Desktop: existing rail, 300–360 px inbox, flexible chat panel, optional profile pane. Avoid stacked dialogs. Conversation header and composer stay visible; history independently scrolls. A private conversation opened from a voice room must not disconnect audio; retain minimized room controls where supported.

Entry points: public profile Message beside Follow, People discovery, followers/following member preview, voice-room participant menu, push deep link, Chats new conversation. Resolve the same canonical direct conversation across all entry points. No empty persistent thread until necessary. Public profile actions reflect server permissions.

![Desktop chat](mockups/desktop.svg)

![Mobile inbox and conversation](mockups/mobile.svg)

### Inbox

Search name/handle and conversation previews where permitted; tabs All, Unread, Requests. Sort by last visible activity; show avatar, name, last-message preview, timestamp, unread count, mute status. Pending requests separate from accepted chats. New conversation picker uses existing people search; no duplicate thread. Empty, loading, error, offline and no-results states are distinct. Preserve search and scroll on return. Do not expose hidden or blocked content through search.

### Conversation

Group adjacent messages by sender and time, show one contextual date label and retain at most one unread boundary. Use neutral Material surfaces for text: surface-container for incoming and surface-container-high for outgoing; alignment and tonal contrast identify ownership. Show time and delivery only when useful. Deleted content uses a compact, muted timeline row; consecutive same-sender deletions become one count with the latest time, without crossing a date or unread boundary. Preserve the original identities and use the last exposed sequence for the read cursor. Never retain deleted quote content; distinguish a known shared deletion from unavailable or hidden originals. Render GIFs at their actual proportions without a colored wrapper; reserve dimensions when verified metadata is available. Voice notes use the shared compact player with a tonal Play/Pause action, accessible seeking and lightweight speed control. Keep message actions contextual and keyboard-accessible without disabling native text selection. Reply preview, reaction picker, copy, edit/delete own messages, report received messages. Composer supports multiline text, send, GIF/emoji, room sharing; Enter behavior explicit on desktop, Shift+Enter newline. Preserve input on error. Keep draft separate per conversation. New messages autoscroll only if already near bottom; otherwise show a new-message indicator. Prepending older history preserves anchor. Keyboard and safe areas must not obscure composer. Mixed-language content uses content direction independent of interface direction (`dir=auto`, isolation for names). RTL mirrors navigation and bubble placement consistently.

![Requests, privacy and room sharing](mockups/states.svg)

### Design tokens

| Role | Active Material token |
|---|---|
| Background | `--mat-sys-background` |
| Surface | `--mat-sys-surface` |
| Incoming bubble | `--mat-sys-surface-container-high` |
| Outgoing bubble | `--mat-sys-primary-container` |
| Outgoing ink | `--mat-sys-on-primary-container` |
| Primary action | `--mat-sys-primary` |
| Text | `--mat-sys-on-surface` |

The mockups in this folder predate Ocean & Coral. Use [DESIGN.md](../../DESIGN.md) and the theme tokens for implementation.

Use Material public theme APIs, semantic tokens, 16px mobile padding, 44–48px avatars, 48px action targets, content-driven bubbles max 70–80% with readable width, tonal surfaces, restrained borders, short interruptible motion and reduced-motion support. Test contrast, keyboard focus, screen reader labels, large text, narrow screens and RTL. No Ionic or extra UI framework.

## 3. Permissions and conversation lifecycle

Recommended policy (eligible adults only): mutual followers direct; one-way and unrelated users send requests when recipient permits. Existing accepted conversations continue after a change to initiation preference, unless blocked, suspended or otherwise restricted. No self-chat. Blocking either direction prevents further sending immediately; unblock re-evaluates eligibility, never automatically accepts a previously declined request. Deleted accounts cannot receive new messages. Age policy is a release blocker; do not enable adult-to-minor contact by default.

| Recipient preference | Mutual | Recipient follows sender only | Sender follows recipient only | Neither |
|---|---|---|---|---|
| Everyone (requests) | Direct | Request | Request | Request |
| People I follow | Direct | Direct | Deny | Deny |
| Mutual connections | Direct | Deny | Deny | Deny |
| Nobody | Deny | Deny | Deny | Deny |

Blocked/restricted overrides every row. Check relationship and permissions server-side on each mutation, including concurrent block/send. A privacy setting controls initiation, not historical access. Explicitly decide history visibility after blocking and account deletion.

![Conversation lifecycle](diagrams/lifecycle.svg)

### Requests

One text-only introductory message, no further messages until accepted, no links or attachments initially, no typing or read receipts while pending. Recipient may accept, decline, report or block. Acceptance activates the same thread. Decline closes it without revealing viewing activity; repeated requests subject to cooldown and abuse controls. Expiration proposed at seven days. Handle simultaneous requests/acceptance atomically. Sender sees neutral pending/closed state, not sensitive recipient activity. Request notifications are distinct from normal chats.

## 4. Message behavior and limits

| Type | Behavior |
|---|---|
| TEXT | Plain text, safe rendering, emoji supported |
| GIF | Provider reference/validated media URL; reuse existing GIF integration |
| ROOM_SHARE | Room reference + safe display snapshot; live availability checked separately |
| ROOM_INVITATION | Existing invitation authorization and lifecycle; never grants access implicitly |
| SYSTEM | Server-generated only |
| IMAGE / VOICE | Deferred; object storage, authorization, scanning and quotas needed |

Replies reference a message in the same conversation; original is not altered. Deleted/hidden reply targets use a safe placeholder. Reactions one per user per message, replace/remove idempotently. Own text edits within window; show edited label. Delete for me changes personal visibility; delete for everyone removes eligible content for both with tombstone to preserve ordering. Do not leak removed content via previews, search or notifications. Report received message, copy either, reply/react either; no forwarding in V1. Mute suppresses delivery alerts, not history or unread counts. Archive, mark unread and clear-chat-for-me are secondary; archive is personal, clear history uses a visibility cutoff and does not erase the other participant's history.

| Proposed default | Value |
|---|---|
| Text limit | 4,000 characters; define Unicode counting semantics |
| Edit window | 15 minutes |
| Delete for everyone | 24 hours |
| Request | One initial text message; 7-day expiration |
| History page | 30 messages, cursor-based |
| Typing TTL | 5 seconds |
| Participants | Exactly two |
| Reactions | One per user/message |

Rate limits configurable per sender, recipient and account risk; avoid arbitrary hardcoded frontend copies. Define cooldowns, retention, moderation policy and media limits before release.

## 5. Delivery, synchronization and notifications

Sending = pending server ack; Sent = committed; Delivered = authenticated recipient client ack (optional); Read = eligible recipient has read through sequence; Failed = retry possible. Never infer delivery from API success. Retry reuses client message ID. Read cursor monotonically advances, not beyond authorized visible history. Counts exclude own/hidden/ineligible messages and are authoritative on server; avoid deriving from partial frontend history. Requests do not leak read/presence. Read receipts, typing and online presence have privacy controls; reciprocal receipts are an open product decision.

![Message delivery](diagrams/delivery.svg)

Use one authenticated user-scoped real-time connection if existing infrastructure supports it; no socket per conversation. Persist before broadcasting. Redis Pub/Sub is ephemeral, not durable. Reconnect refreshes inbox and reconciles missing messages, edits, deletes, reactions and read changes using an event cursor or authoritative snapshots; message sequence alone cannot recover edits. Handle duplicate/out-of-order events, reconnect gaps and multiple devices. Reconcile optimistic sends against ack and event using client ID. Use transactional outbox if no equivalent reliable publication exists.

Notifications: Chats owns unread counts, Alerts remains social/room activity. Do not increment both. Foreground open conversation suppresses redundant alerts; other page gets lightweight in-app feedback; background uses existing Web Push if permission/subscription valid. Mute and quiet hours suppress relevant delivery, not persistence. Default previews off; deep links authorize after opening. Avoid disruptive sounds in voice rooms. User preferences and browser permission are separate.

## 6. Architecture

Java 25 / Micronaut / PostgreSQL / Redis / Angular / Angular Material / LiveKit (assumed existing stack; verify versions and deployment). Reuse existing authenticated user, follow/block, room and notification capabilities. Implement a messaging module in an existing backend first; separate deployment only when evidence warrants. PostgreSQL source of truth; Redis ephemeral typing/presence, rate limiting, fan-out; LiveKit remains audio transport, not private durable message storage. No Kafka, Elasticsearch, Cassandra or new state framework without demonstrated need.

![System architecture](diagrams/architecture.svg)

### Backend boundaries

Conversation service owns canonical pair, membership, lifecycle and consent. Message service owns validation, ordering, persistence, mutations and idempotency. Authorization uses existing relationships/block/account policies. Realtime gateway delivers user-scoped events; notification module honors preferences. Moderation access is restricted and audited. Use transaction boundaries and database constraints for invariants, not distributed locks by default. Existing service ownership may require adapting boundaries; avoid cross-service database joins.

### Data model

![Relational model](diagrams/erd.svg)

| Entity | Responsibility |
|---|---|
| conversation | Canonical user pair, status, sequence allocator, last message, timestamps |
| conversation_member | Per-user read cursor, mute/archive, clear cutoff |
| message | Sequence, sender, client ID, type, content, reply, edit/delete timestamps |
| message_reaction | Unique message/user reaction |
| message_visibility | Per-user hidden messages if supported |
| message_request | Requester/recipient, status, expiry, response time |
| outbox_event | Committed domain event publication with retry |

See `schema.sql` for illustrative constraints. Canonical sorted pair unique; exactly two members enforced transactionally (or via constrained membership design). Unique conversation+sequence, sender+client ID, reaction pair. Reply FK scoped to conversation. Allocate ordering atomically with message insertion; avoid MAX+1 races. Index inbox by membership/activity and messages by conversation/sequence; measure query plans. User IDs may be externally owned; no invented cross-database foreign keys. Per-user preview must respect visibility cutoffs. Data retention, tombstone policy and report evidence retention require explicit decisions.

## 7. Proposed HTTP contracts

All paths illustrative; align with existing conventions. Authenticate every endpoint, derive sender from principal, authorize object access, validate payloads and return consistent errors. Do not expose existence of inaccessible resources. Use cursor tokens bound to user/query and capped page size.

| Method | Path | Purpose |
|---|---|---|
| GET | /api/v1/conversations | Inbox, filter/search/cursor |
| POST | /api/v1/conversations | Resolve/create direct thread or request |
| GET | /api/v1/conversations/{id} | Authorized details |
| PATCH | /api/v1/conversations/{id}/preferences | Mute/archive |
| PUT | /api/v1/conversations/{id}/read | Advance read sequence |
| GET | /api/v1/conversations/unread-count | Global count |
| GET | /api/v1/conversations/{id}/messages | Cursor history |
| POST | /api/v1/conversations/{id}/messages | Send |
| PATCH | /api/v1/messages/{id} | Edit own message |
| DELETE | /api/v1/messages/{id}?scope=me/everyone | Delete |
| PUT / DELETE | /api/v1/messages/{id}/reaction | Set/remove reaction |
| POST | /api/v1/messages/{id}/reports | Report |
| GET | /api/v1/message-requests | Pending requests |
| POST | /api/v1/message-requests/{id}/accept | Accept |
| POST | /api/v1/message-requests/{id}/decline | Decline |

Reuse existing profile, blocking and notification settings endpoints. Resolve/create may return a non-persisted eligibility result until first send; choose one contract consistently. First request and initial message must be atomic.

### Example payloads (proposed)

```json
{"recipientId":"uuid","clientMessageId":"uuid","type":"TEXT","content":{"text":"Hello!"},"replyToMessageId":null}
```

```json
{"id":"uuid","conversationId":"uuid","sequence":42,"senderId":"uuid","clientMessageId":"uuid","type":"TEXT","content":{"text":"Hello!"},"createdAt":"2026-12-10T20:30:00Z","editedAt":null,"deletedAt":null}
```

Inbox summary: conversation ID, participant summary, relationship/permission state, last visible message, last activity, unread count, mute state, request status, pagination cursor. Read request: `{ "throughSequence": 42 }`. Errors: invalid payload, unauthorized, inaccessible, conflict (expired request/edit window), rate-limited with retry hint, transient failure. Use stable domain error codes and safe user-facing copy.

## 8. Real-time contract

Envelope: eventId, type, version, occurredAt, conversationId, payload; user-scoped delivery, no arbitrary subscriptions. Proposed events: `message.created`, `message.updated`, `message.deleted`, `message.reaction.updated`, `conversation.updated`, `conversation.read`, `conversation.unread.updated`, `conversation.typing`, `message-request.created`, `message-request.updated`, `user.presence.updated`, `conversation.restricted`. Typing/presence ephemeral, throttled, TTL, permission-aware. Persistent event publication after commit. Consumer deduplicates event IDs, handles stale versions and resyncs when gaps detected. Reauthorize on reconnect and invalidate delivery after block/suspension. Do not log message payloads or tokens.

## 9. Security, privacy and moderation

Secure transport (TLS), encrypted storage/backups, least-privilege access, audited administrative access, safe text rendering (no raw HTML), validated GIF/media references, no arbitrary server-side URL fetching, CSRF protection as applicable, authenticated WebSocket origin checks, rate limits, authorization per conversation/message, no message content in logs/analytics. No claim of end-to-end encryption. If E2EE is required, settle before architecture is finalized; it affects moderation, search, backup and multi-device keys.

Privacy controls: initiation policy, optional read receipts, typing, online presence (default off proposed), message previews (default off). Block/report always available; report reasons harassment, spam/scam, unwanted sexual content, hate, threats, other; optional notes and block. Explain submitted evidence; limit context to authorized relevant messages. Restrict moderators and audit access. DarijaGuard may later help Arabic/Latin-script Darija moderation only after accuracy/privacy validation; avoid naive word bans. Age-related protections and policies, retention/deletion, consent and reporting workflows must be decided before public rollout.

## 10. Frontend implementation guidance

Feature boundary `features/chat/`: routes/pages inbox and conversation; reusable conversation row, message bubble, composer, actions, request and room-share components; data access API + lightweight shared state; typed contracts. Adapt to existing structure, avoid needless wrappers. Signals for local/derived UI, existing HTTP and realtime transport, streams where appropriate for cancellation/event processing. Lazy routes, built-in forms, Material menu/dialog/snackbar/bottom sheet/list/buttons; CSS Grid/Flexbox, CDK only where justified. Central theme overrides, no giant CSS file, no custom Material clones. Server authoritative for permission, unread, ordering, invitation lifecycle, rate limits. Preserve drafts and scroll; use stable message IDs for rendering; avoid loading entire history or N+1 calls.

## 11. Implementation sequence and acceptance

| Phase | Deliverable / exit condition |
|---|---|
| 0 | Confirm scope, age/privacy/retention, existing API/WS/security, deployment ownership |
| 1 | Canonical pair, persistence, authorization, request lifecycle, blocking and rate limits; concurrent tests pass |
| 2 | Real-time delivery, idempotency, reconnect, read cursor and inbox counts |
| 3 | Responsive inbox and conversation, composer, pagination, pending/retry |
| 4 | Reporting, moderation, privacy settings and safety tests (release gate) |
| 5 | Replies, reactions, GIF, edit/delete, mute and search |
| 6 | Profiles, room shares, notification integration and deep links |
| 7 | Accessibility, RTL, dark mode, cross-device, load/security testing, staged rollout |
| 8 | Language learning enhancements after usage feedback |

### Test matrix

| Case | Expected result |
|---|---|
| Concurrent create | One canonical conversation |
| Retry after lost acknowledgement | One persisted message |
| Unauthorized conversation/message/reply | No data leak; denied |
| Block races with send | No unauthorized post-block send according to transaction policy |
| Request pending / expired / declined | No additional messages; no read leak |
| Connected recipient | Real-time event with accurate state |
| Offline recipient / reconnect | Missing creates and mutations reconciled |
| Duplicate/out-of-order events | Stable deduplicated state |
| Pagination/prepend | No missing/duplicate history; scroll retained |
| Multi-device read | Monotonic cursor and consistent unread count |
| Edit/delete | Ownership, limits, visibility, previews and tombstones correct |
| Reaction update | One reaction per user/message |
| Mute/quiet hours/preview off | Appropriate delivery suppressed/redacted |
| Room ended/restricted | Join unavailable; server rechecks access |
| Keyboard / RTL / dark / zoom | Composer usable, content readable, focus intact |
| Active voice room | Audio survives chat navigation |
| Account deletion | Verified retention and visibility behavior |

Integration tests with real PostgreSQL and Redis where practical; test concurrent transactions, authorization, retries and reconnect. Monitor send latency, error rates, reconnect failures, outbox lag and abuse signals without collecting content. Roll out behind existing feature flag if available; rollback UI exposure without deleting persisted messages. Define operational ownership and alert thresholds based on measured baseline.

## 12. Decisions still open

- Adult eligibility and minor-contact policy; initial privacy default and read-receipt reciprocity.
- E2EE requirement, retention and deletion semantics, report evidence and moderator access.
- V1 exact scope and delivery acknowledgements; archive/mark unread/clear chat prioritization.
- Request cooldown/rate limits, GIF provider contract, room invitation integration.
- Existing backend ownership, user ID type, realtime protocol, notification APIs, database migrations, current design tokens and routes.

These are recommendations, not confirmed implementation facts. No repository was inspected and no migrations were executed. The mockups are static, synthetic examples; the original in-chat interactive prototype is represented by vector screens rather than exported verbatim.
