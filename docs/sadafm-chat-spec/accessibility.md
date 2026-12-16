# Private chat accessibility checks

- The conversation menu provides a visible **Message actions** entry. Selecting a message never sends anything. Hover, keyboard focus, Shift+F10, and the optional long press on non-interactive bubble space are shortcuts; native text selection and browser scrolling and zoom stay available.
- Private replies use the authorized message menu and an optional compact quote. Swipe-to-reply remains off pending reliable touch-send and physical-device verification. The room-comment reply contract is separate.
- Voice play, native seeking, and direct playback-speed choices do not require a gesture. Record, Stop, preview, discard and Send are separate actions.
- GIFs start static. Play loads animation only after a deliberate action; Pause returns to a still preview or a labelled fallback. Known intrinsic dimensions are reserved before loading.
- Chat announcements are polite and bounded. Initial history, scheduled reconciliation and reconnect do not announce a history batch. Live hints contain only an account-scoped revision; message bodies stay on the authenticated history endpoint.

## Release checks

Use two approved test accounts. On an iPhone with VoiceOver and Android with TalkBack, read several messages, select text, open and exit actions, seek, change speed, retry audio, and record and review a note. Verify focus stays visible above the keyboard and returns to a useful control after menus or dialogs. Check that long press cancels on scroll, native selection or multiple fingers. Repeat at 320 CSS px, with large text, RTL, reduced motion and both themes. Then verify that a real-time update leaves draft text, focus, scroll and playing audio in place.

WCAG behavior references: [pointer gestures](https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures), [dragging movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements), [pause, stop, hide](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide), and [status messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages). Browser fixtures and automated checks do not replace physical device and assistive-technology testing or establish WCAG conformance.
