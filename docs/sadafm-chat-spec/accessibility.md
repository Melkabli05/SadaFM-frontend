# Private chat accessibility checks

- Every actionable message has its own **Message actions** button. On touch devices the small icon is visible with a 48 CSS px target; on pointer devices it is revealed on hover or keyboard focus. Shift+F10 and optional long press are shortcuts. The header menu contains only conversation actions. Text selection, scrolling and zoom remain native.
- Private replies use the authorized message menu and an optional compact quote. Swipe-to-reply remains off pending reliable touch-send and physical-device verification. The room-comment reply contract is separate.
- Voice play, native seeking, and direct playback-speed choices do not require a gesture. Record, Stop, preview, discard and Send are separate actions.
- GIFs start static and use one accessible control on the media itself. Preview and animation share one aspect-ratio-preserving frame. Animation starts only on request and stops when another GIF starts or the playing GIF leaves view. A network failure can be retried on the same surface.
- Copy confirmation is brief, announced once and does not move the composer. Chat announcements are polite and bounded. Initial history, scheduled reconciliation and reconnect do not announce a history batch. Live hints contain only an account-scoped revision; message bodies stay on the authenticated history endpoint.

## Release checks

Use two approved test accounts. On an iPhone with VoiceOver and Android with TalkBack, read several messages, select text, open and exit actions, seek, change speed, retry audio, and record and review a note. Verify focus stays visible above the keyboard and returns to a useful control after menus or dialogs. Check that long press cancels on scroll, native selection or multiple fingers. Repeat at 320 CSS px, with large text, RTL, reduced motion and both themes. Then verify that a real-time update leaves draft text, focus, scroll and playing audio in place.

WCAG behavior references: [pointer gestures](https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures), [dragging movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements), [pause, stop, hide](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide), and [status messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages). Browser fixtures and automated checks do not replace physical device and assistive-technology testing or establish WCAG conformance.
