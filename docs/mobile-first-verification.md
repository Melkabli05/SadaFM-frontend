# Mobile-first verification

This PR updates the responsive web app, not the Flutter app. It does not change the Ocean & Coral colors, room permissions, storage, auth, audio transports, or backend APIs.

## Cases to verify before merging

| Flow | Acceptance check |
| --- | --- |
| App shell | At 320, 360, 375, 390, 430, 600, 768, 1024 and 1440 CSS px: no two-dimensional page scroll, nav and active-room controls don't cover the last item, and desktop sidebar behavior is unchanged. |
| Rooms | Discovery remains a usable single column on narrow phones. Check a long title and language, availability, loading, no rooms, and a room that can be re-entered. |
| Create room and invite | On a short iPhone and Android device, open the keyboard on title or search, scroll to the last result or advanced control, dismiss the keyboard, and verify the primary action and focus restoration. |
| Active room | Check 1, 2 and 8 speakers, hand requests, activities/polls, chat, composer and microphone. The stage must yield space before the composer or dock is lost. Test browser toolbar changes, keyboard, rotation, and an installed PWA if available. |
| Session continuity | With two test accounts, keep speaking while the other minimizes/reopens the room, opens People and Alerts, opens an activity, and returns. Verify there is no unintended audio disconnect or role change. |
| People and profiles | Check long names/handles, the action column, edit/save/retry, account settings and full/quick profile navigation. Keep existing server-owned permissions and privacy. |
| Alerts | Check page and drawer at narrow widths, 0 and 99+ unread, long labels, group expansion, filter selection, keyboard navigation and list scroll. |
| Notebook and home | Verify empty and populated notebook, search/no matches and review/edit. On home, test a long notice and keyboard access to the action. |
| Accessibility | Check increased text, zoom/reflow, light/dark, high contrast, reduced motion, keyboard focus, RTL/mixed-direction text, 44–48 px product touch targets and accessible names. |

Check overflow on the actual routes rather than inferring it from the root style: `document.documentElement.scrollWidth <= innerWidth` is a useful first check but doesn't detect clipping inside components. Inspect actual computed bounds and visible controls. Avoid changing global clipping or introducing an extra viewport listener before tracing the cause.

Suggested existing commands: `npm ci`, `npm run build`, `npm run lint`, `npm test -- --watch=false`. Do not count a headless browser as real iOS/Android or audio-continuity verification.
