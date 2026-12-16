# Realtime messaging: compatibility and validation

The current production contract is one authenticated `GET /api/v1/notifications/stream` per browser account context through Web Locks and BroadcastChannel where supported. It uses DPoP or Bearer as configured. `messaging.refresh` is a numeric revision and an optional SSE comment; it is not content, a read receipt, or a delivery receipt. `messaging.notice` is an ephemeral, separately authorized attention candidate. Private message content stays on authenticated conversation APIs.

## Recovery

- PostgreSQL stores the message and durable revision/outbox record together. Publishing is after commit and independent of accepting the message.
- The worker detaches request JDBC context. A missed Redis publication can be recovered silently from the durable revision. Shared backend safety checks are per connected account and source on each instance, not per tab.
- The browser verifies the SSE media type and protocol frames. A gap on a follower tab also requests silent authoritative catch-up; the revision observed on the stream is not proof that HTTP reconciliation succeeded.
- Transient chat reads retry only within the existing coalesced reconciliation; no new periodic poll, transport or write retries. An older history invalidation is retained when an expanded snapshot still cannot be read. Account changes cancel outstanding work; a deferred retry cannot query a thread already left. After the finite retry budget, existing visibility/online/reconnect events and a manual retry can take over.
- Failed unread summary reads keep the last authoritative badge for the same account and retry within a finite budget. Switching accounts clears those counts. The badge remains unread conversations plus unseen inbound requests, independent of paginated inbox rows.
- Mute state belongs to the member. A successful mute/unmute publishes an actor-only settings invalidation on the existing stream. It doesn't stop synchronization, send a banner/push, or change the other member's mute settings or unread count.

## Proposed typed envelope: separate compatibility rollout

The v2 envelope has not replaced numeric `messaging.refresh` frames. Old clients expect a decimal revision. A separate rollout should negotiate/advertise support first; old clients must keep receiving valid v1 data. Store any new scope atomically alongside the revision before emitting it. Preserve an authoritative, silent, bounded reconciliation path for unknown kinds, unsupported clients, gaps, or failed HTTP requests. Do not mark the new applied-state checkpoint until the corresponding authoritative read succeeds.

Permit only minimal, account-authorized resource IDs in scoped hints, not text, actors' private data, media URLs, or more notification information. Restriction changes should fall back to an account-scoped invalidation when a resource identifier is no longer authorized. Add a privacy and backward-compatibility audit plus old/new clients in the same rollout test before enabling v2.

## Evidence boundaries

Durable publish acknowledgment, recipient SSE frame arrival, visible-message rendering, OS push delivery, and reading/playing content are distinct. A local two-account SSE test cannot prove production browser-to-browser delivery, real FCM deduplication, or physical-device accessibility. Recheck performance only on warm production samples with sample size and timing boundaries reported. No new read/delivered receipts, typing indicators, or presence are introduced here.
