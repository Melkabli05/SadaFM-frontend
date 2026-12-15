# Chats web preview

This is a development-only, frontend-only slice. Start the existing SadaFM dev app, sign in with an authorized development account and open `/chats/preview`. It lives under the existing authenticated layout so it does not own or replace the voice-room session. The route and its client-rendering override are absent from production; no Chats destination or badges were added to production navigation.

The preview uses synthetic fixtures and in-memory state. It includes a responsive inbox and conversation, request accept/decline examples, per-thread drafts, plain-text replies, and a simulated failure/retry path. Use **Preview options → Simulate a send failure** to see retry; nothing is sent or saved. The URL can open a sample conversation directly (for example, `/chats/preview?with=nadia`). Shared-room cards are display-only.

This work does not restore the messaging backend. There is no messaging endpoint, SSE, Matrix client, write to browser storage, or encryption claim in the preview. Real delivery status, read/unread sync, request permissions, room authorization, media, and learning tools remain gated on a separately approved backend. No changes were made to Flutter.

## Verification

A standalone Angular 22.3.2 browser harness used the repository's actual Material theme and tokens. Five Vitest state/model tests and seven Chromium checks passed: desktop split view, mobile draft/back behavior, plain-text rendering and retry, request gating and focus, missing deep link recovery, a 320 px dark RTL layout with 200% root text, and absence of messaging requests. This does not verify the authenticated app end to end, a live voice session, Safari, physical devices, or screen readers.
