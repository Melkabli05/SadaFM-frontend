# Conversation indicators: current behavior and privacy gates

| Indicator | Current implementation |
| --- | --- |
| Sending | Text/GIF accepted into the local outbox and pending, not proof of persistence |
| Uploading | Voice upload is still pending; voice remains available to retry |
| Checking delivery | The request outcome is uncertain; retry uses the same client message ID |
| Sent | The server confirmed the message commit, by HTTP acknowledgment or authenticated history |
| Failed | A definitive rejection with retry/discard available where applicable |
| Delivered, shared Read, typing, recording, presence | Not exposed by this change |

Only the latest active outgoing committed message carries the visible **Sent** check, with a text alternative. In-progress and failed states stay attached to their own bubbles. A retry or reconciliation retains the optimistic bubble's identity. Existing private read tracking still advances the reader's own unread cursor: it changes neither the other participant's private cursor nor the other participant's sync revision.

## Before adding shared activity

- Choose an explicit consent and audience policy. Do not equate transport connectivity, the room visibility preference, or the notification-attention lease with consent to share conversation activity.
- Use an independently authorized, purpose-specific read marker that starts after opt-in. The existing private unread cutoff can jump over content the recipient has not individually viewed. Do not reinterpret it as evidence that all earlier messages were read. No retroactive disclosure on enabling a preference.
- Delivery needs an authenticated recipient application acknowledgment for the actually loaded message, with bounds, idempotency, multi-device rules and deletion handling. Redis publication, an SSE frame, an FCM send, and a successful server write are not recipient acknowledgments.
- Typing and voice recording belong in short-lived per-account and per-session Redis state, with a server-controlled expiry. Use the existing authenticated SSE connection and a distinct non-replayed event, not the durable outbox, push notifications, Alerts or unread revisions. Share type and expiry only: no composer text, audio, waveform, duration or draft details.
- A recording signal must be produced only after the actual recorder starts. Drop or clear it on stop, cancellation, navigation, backgrounding, account changes, permission changes and disconnect; server expiry remains the fallback.
- Recheck active membership, both privacy policy and blocking before publication and before rendering or fetching protected state. Disable sharing in pending or restricted threads. Keep presence and last-seen separate until audience and retention rules are explicit.
