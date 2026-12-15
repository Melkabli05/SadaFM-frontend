# Private chat media: rollout checks

The Angular web app uses the room comments' shared MessageComposer for new
messages and existing conversations. The composer does not know which feature
sends the message. An authenticated capabilities response enables the GIF and
record actions independently; missing or failed capability checks leave text
available. Requests and new conversations remain text-only.

The user service validates GIF provider slugs, limits uploads, and supplies
authorized audio via the normal authenticated API. No voice URL is shared or
cached: the browser requests the private binary only when the listener presses
Play, then releases the local object URL when the message leaves the view.

The recorder requests microphone access only after a tap, stops when leaving
the conversation or signing out, and never invokes the voice room's mic
controls. Recording is not available during a live or joining room session.
Voice drafts are kept in memory on a recoverable upload error and reuse the
same client ID for a retry. The preview waveform is measured from the mic;
received voice messages use actual elapsed playback progress without
fabricating a waveform.

Before enabling:
- **GIF**: confirm the server Klipy credential and the production provider
  response, content policy, and reduced-motion preview behavior.
- **Voice**: enforce trustworthy server-side duration/codec validation,
  define byte retention and backup growth limits, and try real recordings
  on iOS Safari and Android Chrome. Check blocks, failed uploads, reconnect,
  and account switching with two test accounts before rollout.
- Keep production settings unchanged until each feature's checks pass.

The inbox also uses server-scoped recipient-name search and unread filtering
when the service advertises those capabilities. Conversation lookup does not
depend on the current inbox page. The recipient picker uses real recent
conversations and the user's authorized following list; it doesn't infer
shared-room history. The reply UI preserves new-recipient text drafts during
navigation, clears them on account switch, and offers only supported actions
such as copy, report, view profile, and block. Search is by recipient name,
not private message content. Replies, reactions, room sharing, corrections,
translation, and transcription require separate contracts and aren't wired.
