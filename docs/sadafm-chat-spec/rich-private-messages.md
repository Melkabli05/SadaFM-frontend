# Rich private message actions

Private replies, reactions, and mutations are gated by the authenticated messaging capabilities response. The User Service is the source of truth for visibility and permissions. A screen that has not confirmed support must not expose the new action.

| Action | Contract |
| --- | --- |
| Reply | Send text, GIF, or voice with an optional `replyToMessageId`. It must reference a visible message in the same active conversation. Retry reuses the message ID and exact original payload, including the reply target. |
| Locate quoted message | `GET /api/v1/conversations/{conversationId}/messages/{messageId}/context` returns a bounded window around an authorized anchor. Hidden, deleted, cleared, or out-of-scope targets do not expose original content. |
| React | `PUT .../messages/{messageId}/reaction` replaces the viewer's one reaction; `DELETE` removes it. Replaying a request is safe. Selecting the same reaction again uses DELETE. |
| Edit | `PATCH .../messages/{messageId}` accepts text and the expected edit timestamp. Only the original sender may edit text within 15 minutes; a stale timestamp produces a conflict instead of overwriting. |
| Remove | `DELETE .../messages/{messageId}/for-me` changes the viewer's visibility; `DELETE .../messages/{messageId}/for-everyone` is sender-only and creates a shared tombstone. The latter requires explicit confirmation in the UI and removes private voice bytes. |

Reply is available from the message menu by tap or keyboard. Swipe-to-reply is not enabled in this release: a synthetic mobile browser sometimes dropped the next Send tap, so the reliable tap and keyboard paths ship first.

Quoted content is short and evaluated for the viewer at read time, not copied into replies. Message edits, removals, and reactions cause an account-scoped history refresh on the existing authenticated stream, not a notification, new unread message, or bump in conversation order. Phone-level notifications that were already delivered cannot reliably be recalled.

Translation, corrections, forwarding, and audio transcription are not part of this release. Device and assistive-technology checks are still required before claiming accessibility conformance.

## Action presentation

The direct message button, keyboard shortcut, and optional hold open the same actions: a compact bottom sheet on touch layouts and an anchored menu on desktop. Reactions are available in the first surface, not a submenu. The mobile strip wraps before it would reduce targets below 48 CSS px. Selecting a reaction only affects that message, and a refusal restores its confirmed state.

Reporting opens a separate, focused confirmation with the server-supported reasons (Spam, Harassment, Inappropriate content, Other). The previous action surface closes before the report or deletion confirmation opens. Closing an action surface returns focus to the originating control when the message is still present.
