# SadaFM Design System
Version 1.0 • Proposed standard • Material 3 Expressive • Responsive Angular web

**Talk. Listen. Connect.** Good conversations bring us closer.

This specification consolidates the preceding design review. It preserves the established palette and product direction, with proposed supplementary tokens and interaction standards. It is not a repository audit, compiled Angular theme, or accessibility certification. Examples use illustrative data. Existing API contracts and permissions take precedence over proposed behavior.

# Part I — Design foundations

## 01. Vision
SadaFM is a social audio and language-exchange platform, not an administrative dashboard or a generic SaaS interface. Own the brand, semantic tokens, domain components and interaction patterns; let Angular Material own standard control behavior. Scope: room discovery, voice rooms, engagement, people discovery, connections, own/public profiles, achievements, notifications, settings, onboarding, app shell and system feedback. No Ionic or additional component library is required.

## 02. Principles
- Human before technical: people, conversations and languages dominate.
- Expressive, not decorative: color, typography, shape and motion communicate meaning.
- Effortless by default: inherit context, suggest defaults, keep control with users.
- Conversation first: games and chat support audio rather than compete with it.
- Mobile first, not mobile only: adapt to available space.
- Inclusive by construction: RTL, keyboard, reduced motion and multilingual content.
- Framework first: use Angular Material and browser primitives before custom code.
- Trust and control: explicit mic, privacy, permissions and destructive actions.

Warm, social, calm, playful when appropriate, modern, predictable and consistent. Avoid generic AI-style dashboards, gratuitous decoration, mechanical repetition and overengineering. Native Android expressive components may not have Angular equivalents; adopt the principles without recreating the library.

## 03. Brand identity
Brand palette: Sada green #477C64 (connection), Sada sand #D5C294 (warmth), Sada ink #202820 (clarity). Functional interface primary remains blue. Dark symbol proposal: #83B49A, #D5C294, #E3E3E3. Use original logo asset; the three-bar reconstruction in the visual reference is illustrative. Navigation symbol 24–32px; standard wordmark about 120–144px; clear space at least one bar width. Use wordmark for authentication, symbol for compact rail, approved dark variant. No distortion or gratuitous gradients/shadows.

## 04. Token architecture
Reference palettes → Material semantic system tokens → minimal SadaFM domain tokens → components and patterns. Material system roles are authoritative for standard controls; domain tokens cover live/speaking, game accents, layout and other genuine gaps. Use public system/component override APIs, not private MDC selectors or variables. Do not duplicate every Material token in a parallel namespace. The JSON/CSS exports are reference values, not a compiled Material theme.

## 05. Color system

| Semantic role | Light | Dark |
|---|---|---|
| primary | `#0b57d0` | `#a8c7fa` |
| on-primary | `#ffffff` | `#062e6f` |
| primary-container | `#d3e3fd` | `#284777` |
| on-primary-container | `#041e49` | `#d3e3fd` |
| secondary | `#00639b` | `#9bcaff` |
| on-secondary | `#ffffff` | `#003353` |
| secondary-container | `#c2e7ff` | `#164b70` |
| on-secondary-container | `#004a77` | `#c2e7ff` |
| tertiary | `#146c43` | `#8fd5ac` |
| on-tertiary | `#ffffff` | `#00391e` |
| tertiary-container | `#c4eed0` | `#145233` |
| on-tertiary-container | `#002113` | `#c4eed0` |
| error | `#ba1a1a` | `#ffb4ab` |
| on-error | `#ffffff` | `#690005` |
| error-container | `#ffdad6` | `#93000a` |
| on-error-container | `#410002` | `#ffdad6` |
| background | `#f8f7f4` | `#131314` |
| surface | `#ffffff` | `#0f0f0f` |
| surface-container-lowest | `#ffffff` | `#0b0b0c` |
| surface-container-low | `#f5f4f0` | `#1b1b1b` |
| surface-container | `#f0eee9` | `#1e1f20` |
| surface-container-high | `#e9e7e2` | `#28292b` |
| surface-container-highest | `#e2e0db` | `#333537` |
| on-surface | `#1f1f1f` | `#e3e3e3` |
| on-surface-variant | `#444746` | `#c4c7c5` |
| outline | `#747775` | `#91948f` |
| outline-variant | `#c4c7c5` | `#444746` |
| inverse-surface | `#303030` | `#e3e3e3` |
| inverse-on-surface | `#f1f1ef` | `#303030` |
| live | `#137333` | `#81c995` |
| success | `#137333` | `#81c995` |
| warning | `#8a5100` | `#ffb95c` |
| information | `#0b57d0` | `#a8c7fa` |
| inactive | `#5f6361` | `#a8aca9` |

Activity accents (container/foreground pairs):

| Activity | Light container | Light foreground | Dark container | Dark foreground |
|---|---|---|---|---|
| hot-seat | #fce8d9 | #a84413 | #69301a | #ffc29d |
| quick-quiz | #d3e3fd | #0b57d0 | #284777 | #d3e3fd |
| word-clue | #c4eed0 | #146c43 | #145233 | #c4eed0 |
| two-truths | #eadffc | #6742a0 | #493568 | #eadffc |
| story-chain | #f6dce7 | #94365f | #61334d | #f6dce7 |
| poll | #c2e7ff | #004a77 | #164b70 | #c2e7ff |
| 30s-mic | #ffedcb | #785500 | #59441c | #ffda86 |

Use neutral surfaces for most content; blue for actions/unread, green for actual live/speaking/success, gray for ended or inactive, red for errors/destructive operations. Use paired foreground/container roles. Warning light container #ffedd0; status information container #d3e3fd; success container #c4eed0; inactive container #e9e7e2. Do not rely on color alone. Activity accents identify categories; global primary stays blue. Avoid nested outlines and tinted cards everywhere.

## 06. Typography
Roboto or approved existing Latin sans-serif; Noto Sans Arabic and script-aware fallback. Tabular numerals for timers. Use sentence case.

| Role | Size / line height (px) | Weight |
|---|---|---|
| display-large | 57 / 64 | 400 |
| display-medium | 45 / 52 | 400 |
| display-small | 36 / 44 | 400 |
| headline-large | 32 / 40 | 500 |
| headline-medium | 28 / 36 | 500 |
| headline-small | 24 / 32 | 500 |
| title-large | 22 / 28 | 500 |
| title-medium | 16 / 24 | 600 |
| title-small | 14 / 20 | 600 |
| body-large | 16 / 24 | 400 |
| body-medium | 14 / 20 | 400 |
| body-small | 12 / 16 | 400 |
| label-large | 14 / 20 | 500 |
| label-medium | 12 / 16 | 500 |
| label-small | 11 / 16 | 500 |

Application: desktop page headline large; mobile headline medium; room title title large; profile headline medium; dialog headline small; sections title medium/large; participant title small; chat body medium; timestamps body small; buttons label large; game question headline small/title large; timer title large tabular. Weight 400 reading, 500 controls, 600–700 selective headings. Support text scaling, Arabic line height and long translated strings.

## 07. Spacing
4px base, 8px common rhythm. Steps: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96px. Icon/text 8; metadata 4–8; avatar/identity 12; fields 16; card elements 12–16; mobile padding 16; tablet 24; desktop 24–32; sections 24–32; major sections 32–48; list rows internal 8–12; dialogs 24; sheets 16–24. Related content closer together. No blank space solely for symmetry.

## 08. Shape
Scale: 0, 4, 8, 12, 16, 28, 32px, full/pill. Status and avatars full; chips 8–12 or full; fields 8–12; list containers 12–16; room cards 20–24; standard cards 16–20; activity 24–28; primary/icon buttons full; FAB 16–28; dialog 28; bottom sheet top 28; floating panel 24–28. Meaningful shape transitions (mic on pill, muted rounded rectangle) accompany explicit state labels. No random asymmetric styling.

## 09. Elevation
Prefer tonal separation. Levels 0–5: page content none; raised surfaces 0 1px 3px; floating controls 0 2px 6px; menus 0 4px 12px; dialogs 0 6px 20px; exceptional overlays 0 8px 28px (illustrative shadow geometry, use Material elevation). Modal scrim and focus behavior as appropriate. No nested shadows or glossy glass effects.

## 10. Iconography
Use approved Material Symbols. Semantic icons: Rooms mic; People group; Alerts bell; Profile person; listening headphones; mute mic-off; raise hand; activities gamepad; languages translate; settings gear; follow person-add; share; privacy shield; reactions smile; invite; leave. Sizes 16 inline, 20 secondary, 24 standard, 28 emphasized, 32 activity, 40 illustration, 48 large empty state. Filled selected navigation where useful. Accessible names for icon-only controls. Language names/native scripts, not country flags as language identifiers; flags valid for country.

## 11. Motion
| Interaction | Duration | Treatment |
|---|---:|---|
| Instant/press | 80–100ms | Immediate feedback |
| Filter/follow | 150ms | Tonal selection |
| Mic | 150–200ms | Shape and icon |
| Dismiss notification | 200ms | Collapse/fade |
| Activity expansion | 250ms | Container transition |
| Side panel | 250–300ms | Directional |
| Bottom sheet | 300ms | Enter easing |
| Achievement | 300–400ms | Brief celebration |
| Speaking | Audio-driven | Smoothed |

Easing: standard cubic-bezier(0.2,0,0,1); enter (0,0,0,1); exit (0.3,0,1,1); expressive (0.2,0.8,0.2,1); linear. Proposed web values, not native spring physics. Reduced motion, interruptibility, transform/opacity where appropriate; no continuous decoration, speaker reorder, chat animation on every event, or delayed actions. Avoid confetti during calls.

# Part II — Layout and responsive architecture

## 12. Responsive window classes
| Class | Width | Layout |
|---|---|---|
| Compact | <600px | Single pane |
| Medium | 600–839px | Adaptive pane |
| Expanded | 840–1199px | Rail |
| Large | 1200–1599px | Multiple panes |
| Extra large | >=1600px | Constrained wide content |

Use viewport/container queries for visuals, CDK breakpoint observation only for behavior changes. No device detection.

## 13. Layout grid
Compact/medium/expanded: 4/8/12 columns; margins 16/24/24–32px; gutters 12–16/16–20/24px; discovery 1/2/2–4 columns. Navigation bottom bar/bar or rail/rail. Settings single/adaptive/list-detail. Notifications page/page or overlay/panel. Chat bottom/adaptive/side.

Maximum content widths: auth 440px; profile editor 640; public profile 960; own profile 1100; settings content 720; room and people discovery 1440; room available width; notifications 360–420; chat 320–400. No stretched forms.

## 14. Application shell
Primary destinations Rooms, People, Alerts, Profile. Create room distinct FAB; theme quick action uses shared appearance state. Compact rail 72–80px, expanded drawer 224–256px, mobile bar 64–80px plus safe area. Selected tonal icon and label, no redundant permanent outline (retain keyboard focus). Unread count on Alerts. Drawer expansion user-controlled; opening alerts must not expand it. Persistent minimized room session shows room title, connection, mic and return action, preserving audio/session where supported. No accidental disconnect when browsing.

# Part III — Component library

## 15. Buttons and actions
Filled primary (Join), tonal supporting (Edit profile), outlined secondary (Cancel), text low-emphasis (View all), destructive confirmed action, disabled neutral. Visual heights small 32–36, medium 40, large 48, XL 56px; aim for 48px hit areas. Default, hover, pressed, focus-visible, disabled, selected and loading states. Preserve button width while loading, prevent duplicate submissions, one dominant action per ordinary decision context.

## 16. Icon buttons and connected controls
Standard neutral, tonal supporting, filled emphasized, selected state with clear icon and label. Room toolbar: mic/speak request primary, reactions, activities, hand/management or overflow, separate leave. Connected controls for related actions; selected shapes change only for meaning. Do not wrap existing Material controls solely to style them.

## 17. Chips, filters and statuses
Filter chips select condition; input chips removable selection; suggestion chips optional action; status label communicates state; count badge communicates meaningful count; segmented control small mutually exclusive set. Do not wrap every metadata value. Live uses green dot + text; private lock; muted mic-off; ended neutral history.

## 18. Forms and inputs
Persistent descriptive labels, placeholder only guidance, 48–56px fields, clear required state, validation after interaction/submission, adjacent errors, understandable server feedback. Save disabled if unchanged/invalid/submitting; cancel discards, preserve draft on failure. Browser autocomplete, password manager/paste allowed. Long forms logical sections. Profile bio 300 characters from screenshot; display name 50; username editable every 30 days per current UI, verify backend. Searchable country/language selection. Do not invent validation regex as contract. Use native and Material controls, avoid custom dropdowns.

## 19. Avatars and identity
24px stacks, 32 chat, 40 small member rows, 48 connections/alerts, 56–64 mobile stage, 72–88 desktop stage, 80–96 quick profile, 96–112 full. Actual photo → stable initial fallback → neutral icon. Speaking ring green, muted neutral and mic-off, host role label, raised hand icon, active turn blue, reconnecting warning. Role, mic state, speaking activity and turn state independent. No constantly shifting participants.

## 20. Cards
Room card: title, language, host/topic, count and selected avatars, live/access status and join. Person card: identity, languages, follow. Activity card: distinctive icon, name and short description. Achievement card: collectible icon, title, earned/progress. Standard neutral surfaces; content-driven height, avoid unrelated equal-height cards and nested outlines.

## 21. Lists and rows
Leading visual, primary content, supporting content, optional trailing action. Connections: avatar/name/handle/language/relationship/follow; settings: icon/title/description/chevron; notifications: avatar/message/time/unread/context action. Subtle separators only where needed.

## 22. Dialogs, sheets and overlays
| Interaction | Mobile | Desktop |
|---|---|---|
| Confirmation | Dialog | Dialog |
| Room member preview | Bottom sheet | Dialog/anchored preview |
| Activities | Sheet/full screen | Dialog |
| Connections | Route | Page/focused dialog |
| Profile editing | Route | Page/dialog |
| Notifications | Page | Independent panel |
| Country | Searchable picker | Autocomplete/dialog |
| Secondary actions | Menu/sheet | Menu |
| Long content | Route | Route |

No stacked dialog chains. Restore focus, keyboard dismissal, scroll lock, Escape, appropriate modal semantics through Material/CDK.

## 23. Feedback
Snackbar lightweight success (Profile updated), reversible removal with Undo; persistent inline errors with retry; ongoing reconnect banner with clear connection state. Avoid toast for every real-time event. Keep actual operation state explicit, no premature success.

# Part IV — Product-specific patterns

## 24. Room discovery
Room title and language primary; host/topic/count/avatar stack secondary; live/private/full/restricted contextual; join action; optional engagement indicator. No raw language codes, IDs, fake urgency or popularity. Relevant language/topic defaults, access to all rooms, preserve filters on return, avoid disruptive reorder. Server controls visibility and eligibility. Compact single-column cards, medium two columns, larger 2–4 based on width. Room content is voice-first; decorative room imagery is not required.

## 25. Voice room architecture
Compact header (title/language/topic/count, share, overflow); stable adaptive stage; audience; collapsible activity; flexible chat; persistent composer and audio controls. Desktop chat 320–400px independent scroll; mobile up to eight visible speakers in a 4×2 grid when needed, audience horizontal strip, chat below and composer fixed above audio controls/keyboard. One speaker centered without giant blank stage, two balanced, four single row, eight two rows on mobile. Do not display empty slots unless actionable. Expanded activity may compact stage to participant strip. Keep audio controls accessible. Header room information, moderation, raised hands and game management contextual; no duplicate switch-game actions. Minimized session bar retains room state.

## 26. Audio controls and participant permissions
Proposed matrix, verify actual authorization: host listens/speaks, manages stage and room, starts activity and ends room; moderator actions only as delegated; speaker speaks and may start activity if delegated; listener requests speak; all may listen/leave and react/chat if allowed. Leave separate from end room; confirm destructive room termination. Mic states: muted, permission requesting, unavailable, denied, connecting, active, forcibly muted. Never display active before media confirmation. Join muted by default as proposed safety goal. Maintain stable toolbar, request/cancel hand raise, role-aware moderation, explicit permission feedback.

## 27. Engagement system
Launcher: suggested ready-made activity, quick start, all activities with distinct category icon/color; inherit room language, choose suitable pack, optional customization and custom prompt, no unnecessary form. 30s Mic treated as room mode subject to actual behavior. Activity frame: icon/name/status, timer/round, main content, interaction, feedback, contextual host menu, collapse. Lifecycle available → preparing → active → result → next round → completed → closed. Standings only for scoring activities. No duplicate switch/end controls. Participation voluntary, no forced game involvement. Backend authoritative for game state, score, deadline, answer validity, progression. Display countdown from server deadline, not client-side round decisions.

## 28. Individual activities
| Activity | Main content | User action | Host/context |
|---|---|---|---|
| Quick Quiz | Question, choices, timer, round | Select answer once, submitted state, synchronized correct/incorrect result | Next/reveal per rules |
| Word Clue | Clue, letter slots, length, timer | Guess, permitted hints | Hint letter/reveal only authorized |
| Poll | Question, choices | One-tap vote, results with counts/percentages per rules | Close or next poll |
| Hot Seat | Prompt, highlighted speaker, timer | Speak or skip with consent | Rotate/next turn |
| Two Truths | Three statements | Select lie, synchronized reveal | Manage round |
| Story Chain | Existing story, turn | Add line | Manage turn |
| 30s Mic | Timer, current/next/waiting queue | Speak/request turn | Turn management |

Never send hidden answer to unauthorized participants before reveal. Keep scoring server-side. Quiz example: Which word means the same as happy? Curious/Joyful/Quiet/Careful. Word clue example: expression whose meaning differs from literal words (IDIOM). Poll example: Travel/Culture/Technology/Movies. Hot Seat example: What have you always wanted to learn? All examples illustrative, no production scoring logic.

## 29. Chat, comments and GIFs
Flat conversational feed, avatar 32, name title small, body medium, timestamp body small. Group consecutive messages. Persistent multiline composer with GIF and send; contextual reply, reaction, report. Pending/sent/failed states; retry preserves content. GIF picker preserves text draft, recent/trending where supported, bounded media, reduced motion and offscreen playback control. No forced autoscroll while reading history; new messages action instead. Reconnect without resetting room UI where possible.

## 30. Profiles and language identity
Own profile identity/photo/name/handle/location, follower counts inline, one edit action, settings, bio, languages, achievements; joined date secondary. Public profile same foundation, no private prompts or account fields; follow, invite if permitted, current room only if visibility allows. Quick profile focused context; room participant profile role/moderation. Consolidated editor full screen mobile, page/dialog desktop, explicit Save/Cancel, availability check for username, crop/preview photo, preserve drafts. Language groups native, speaking, learning; native needs no level when valid. Guided selection, searchable language picker, no unnecessary 20-language capacity counter unless near limit. Language names/native scripts, not national flags. Proposed levels beginner/elementary/intermediate/advanced/fluent; map to backend values; no inference from participation. Profile language cards or rows, labels for proficiency and optional bar display.

## 31. Connections
Followers/following tabs; short search placeholder with accessible label; name/handle/language search, case-insensitive, Arabic normalization where appropriate; pagination and duplicate prevention. Compact rows 64–80px, avatars 44–48, horizontal padding 16–24, tonal follow controls. No repeated Partner badge unless explicit partnership exists. States: no relation → Follow; follows you → Follow back; you follow → Following/manage; mutual → You follow each other; blocked → Unblock if permitted. Full-screen route mobile, desktop dialog/page/list-detail when useful. Open profile within same navigation surface, restore tab/search/scroll on back. Contextual room profile actions, no stacked dialogs. Shared relationship state across discovery, rooms, profile and alerts. Server authoritative for counts, blocking, permissions and notification subscriptions.

## 32. Achievements
Earned colorful, locked muted, distinct icons/shapes, server progress, details/criteria/earned date if available. Up to three featured achievements; gallery 2–3 columns mobile, 4–5 desktop. Earned first, then nearest completion. Hide prominent zero-value metrics from main profile; no meaningless activity incentives. Existing examples from screenshots: First word (1 clue), First to solve (first in round), 3 in a row (3 consecutive clues), 10 words solved (10 clues), Quiz streak (3 correct rounds), Lie detector (3 lies), Room regular (3 activities), Poll voter (5 polls), Story contributor (5 lines), 3 active days (3 distinct days). Example 3/10 earned. New achievement categories only with meaningful verifiable server criteria.

## 33. Notifications
Mobile dedicated destination; desktop independent trailing panel 360–420px, sticky header/filters, independently scrolling, non-modal on wide screens where appropriate. Preserve nav state; close/Escape and RTL mirror. Natural text: “Jilali 2 followed you” not repeated type; “hosted Spanish practice · Room ended” neutral, no green active styling for ended. Consistent blue unread dot, event icon separate. Filters All/Unread/Rooms/Social; count only where useful. Chronological Today/Yesterday/Earlier; prioritize genuinely actionable live events, contextual Join/Accept/Decline/Follow back when eligible. Room ended/expired remove action, verify authorization. Mark all as read preserves history; remove one with Undo where possible; clear history separate confirmation/recovery. Automatic sync if supported, retry on failure; reconcile cross-device counts, deduplicate events, preserve scroll, group related followers where meaningful but not unrelated invitations. Empty states distinguish no history, caught up, empty filter and error. In-app inbox separate from push permission/delivery, toast, sound/vibration; quiet hours suppress relevant delivery rather than necessarily discarding history.

## 34. Settings
Categorize: Appearance (system/light/dark), Notifications (live hosts, room invitations, mentions, followers, push delivery, quiet hours), Voice rooms (hand-raise sound/vibration, keep screen on), Privacy & safety (invite permissions, live status, blocked people), Activities (personalized suggestions), Account (email, sign out, delete). Mobile index/subpages; desktop list-detail. Theme state shared with nav; system follows OS. Ordinary preferences save immediately with recovery; sensitive operations explicit confirmation. Browser push enabled/not enabled/permission blocked/unsupported states; device capabilities and subscription separate from preference. Quiet hours reveal start/end, handle overnight/timezone/DST. Invite wording Everyone/People I follow/Nobody, verify semantics. Privacy enforced server-side. Account delete discoverable but not giant red banner; confirm actual retention/deletion consequences and recent authentication as appropriate.

## 35. Authentication and onboarding
Short progressive flow: auth → essential display name → native languages → learning languages → optional photo/bio/topics → first conversation. Collect only necessary fields; optional deferred. Use accessible autofill and validation, preserve input on errors. Existing backend constraints authoritative.

# Part V — System states and accessibility

## 36. Standard states
Initial loading skeleton matches content; background refresh preserves content; pagination small list-end progress; audio connecting explicit; submitting button-level feedback; temporary failure inline retry; offline cached data stale status; context-specific empty explanation. Examples: No rooms available → explore languages; No connections yet → discover people; You're all caught up → no unread; connection interrupted → retry; microphone permission → enable; first in room → invite. Do not fill blank space with irrelevant cards.

## 37. Accessibility
Target WCAG 2.2 AA: normal text 4.5:1; large text 3:1; essential control boundaries and meaningful graphics 3:1; product touch target 48×48 CSS px (WCAG AA minimum 24×24 subject to exceptions); visible unobscured focus; reflow at 320 CSS px where applicable. Test foreground/background pairs in actual themes and states. Keyboard access, accessible names/landmarks, focus trap/restoration, selective live announcements, explicit mic/connectivity state, chat live region without flooding, no timer announcement every second, alternative to swipe-only action, zoom/text scaling, reduced motion, non-color status, media descriptions/playback controls. Voice accessibility needs evaluation beyond chat; captions/transcription require separate privacy and product review.

## 38. Internationalization and RTL
Logical padding/margin/inset/text alignment; mirror directional icons when meaningful, not inherently directional media. Global direction and CDK directionality; mixed-language names/handles/email/chat/bio isolation with appropriate local direction. Centralized parameterized translations, locale plural/date/time/number formatting, native-script language labels, script-aware font fallback, flexible layouts. Avoid concatenating translated fragments. Test Arabic and long translations, both themes.

# Part VI — Content and communication

## 39. Voice and tone
Discovery inviting; rooms natural/concise; games playful; profile personal; settings neutral; moderation firm/respectful; errors specific/helpful; privacy transparent; deletion direct/factual. Sentence case, short action labels, no jargon or excessive exclamation marks.

| Avoid | Prefer |
|---|---|
| Initialize room session | Join room |
| Configure engagement | Choose an activity |
| Submit language proficiency | Select your level |
| No records found | No people found |
| Session terminated | Room ended |
| Execute game action | Start game |
| 2/20 language entities | Your languages |
| Notification successfully dismissed | Notification removed |
| Failed to execute request | Couldn't connect. Try again. |
| Following relationship established | You're now following Chadia |
| User engagement statistics | Achievements |
| Spanish practice (es) | Spanish practice |

## 40. Date, time and numbers
Just now/2m ago for recent alerts, Yesterday or localized date for older. Room 24 min; timer 00:18; 12 people/4 speakers/120 followers; locale compact numbers; Intermediate; 3 of 10; Member since November 2026. Backend authoritative timestamps/counts; frontend formats display.

# Part VII — Engineering architecture

## 41. Angular-first implementation
Angular/browser primitives → CDK accessibility/overlay/directionality → Material controls/theme → SadaFM foundations → domain components → features. Use Material buttons/FAB/icon buttons, slide toggle, form fields/input, native select or MatSelect, autocomplete, chips, tabs, menus, dialog, bottom sheet, sidenav/drawer, progress, tooltip, badge, snackbar, list primitives. Grid/Flexbox for layout; custom CDK overlay only where needed. Angular signals for local/shared/derived presentation state; existing async/streaming mechanisms where appropriate, RxJS not inherently an anti-pattern.

## 42. Folder structure
```
src/
  styles/
    _theme.scss
    _theme-light.scss
    _theme-dark.scss
    _tokens.scss
    _typography.scss
    _motion.scss
    _material-overrides.scss
    _base.scss
  app/
    core/ (theme, i18n, auth, notifications)
    layout/ (shell, navigation, active-room-bar)
    shared/ui/ (avatar, language-indicator, empty-state, connection-status)
    features/ (discovery, room, engagement, people, profile, notifications, settings, auth)
```
Theme entry composes public Material APIs, light/dark define semantic values, tokens cover domain/spacing/shape, typography fonts/type, motion shared values, overrides supported component rules, base minimal document defaults, feature SCSS layout/domain only. Adapt existing boundaries; no needless renaming or one partial per tiny component.

## 43. Theming contract
Centralize Material color roles, typography, density, supported component overrides and minimal product tokens. Consume `--mat-sys-surface`, `--mat-sys-on-surface`, etc. where supported. Reference CSS included is NOT a production theme; map through installed version's public APIs. Avoid private selectors, repeated hex values, duplicated RTL, JS visual positioning, unnecessary fixed heights, global feature styles, rebuilt ripples/hover, custom animation engines, duplicated mobile/desktop views. Use logical CSS, Grid/Flexbox, content sizing, scoped styles, native transitions. Example product values: space 1=.25rem, 2=.5rem, 3=.75rem, 4=1rem, 6=1.5rem, 8=2rem; card radius 1.25rem, panel 1.75rem; motion fast 100, standard 200, emphasized container 300ms (earlier emphasized token 250ms; resolve naming before implementation); speaking aliases live; page background semantic light/dark.

## 44. Custom component policy
Shared: avatar, language indicator, connection status, empty state. Room/discovery: room card, participant avatar, stage, audience strip, toolbar, chat message/composer. Engagement: launcher, frame, game content. People/profile: person row, identity, quick profile, relationship action. Achievement item, notification item, settings row if repetition warrants. No SadaButton/Input/Select/Dialog wrappers unless a concrete cross-app need cannot be met through theming/composition. Keep feature ownership and avoid speculative abstraction.

## 45. Component contract
For each reusable component document purpose, anatomy, variants, inputs, outputs, default/loading/selected/disabled/error states, responsive behavior, accessibility, theme tokens, RTL, approved examples, restrictions, tests. Avoid speculative configuration and excessive inputs.

## 46. State ownership
Theme shared appearance; locale global localization; auth infrastructure; room membership/session backend; microphone availability browser/media SDK; speaking audio SDK; permissions, follower counts, relationships, notifications/unread, scoring/deadline, achievements backend with appropriate local reconciliation. Active filter URL/local, menus local, drafts form state. Computed presentation values in signals; no independently mirrored stores. Backend business rules must not be duplicated in Angular.

## 47. Performance
Audio independent of unrelated rendering; lazy-load appropriate routes/activity modules; correct avatar dimensions, lazy loading where appropriate; constrain GIF decoding/offscreen playback; stable identities and targeted participant updates; paginate chat/alerts; cancel stale search; timers don't rerender entire room; CSS theme changes no reload; prefer CSS resize; clean subscriptions. Proposed standard Core Web Vitals targets LCP ≤2.5s, INP ≤200ms, CLS ≤0.1 (not measured). Separate audio latency/reconnection/reliability measurements.

# Part VIII — Governance and quality

## 48. Documentation
Living reference: foundations, tokens, standard/domain components, responsive patterns, accessibility, release notes. Lightweight showcase initially; Storybook only if isolation/testing benefit justifies maintenance. Cover light/dark/system, LTR/RTL, compact/medium/expanded, default/selected/disabled/loading/error, long/missing/multilingual content, touch/mouse/keyboard, standard/reduced motion.

## 49. Responsive testing
Viewports: 320×568, 360×800, 390×844, 430×932, 768×1024, 1024×768, 1280×800, 1440×900, 1920×1080. Portrait/landscape, zoom, enlarged text, keyboard, safe areas, dynamic viewport. Real iOS Safari and Android Chrome for audio permission, wake lock and persistent controls.

## 50. Definition of done
- [ ] Approved semantic tokens and Material-first controls
- [ ] Mobile/tablet/desktop, light/dark, RTL/LTR
- [ ] Long and multilingual content, keyboard and visible focus, accessible names/roles
- [ ] Loading, empty, error, network retry and offline behavior
- [ ] Backend-authoritative rules and no redundant calculations/state
- [ ] Reduced motion, no unnecessary layout shifts
- [ ] Appropriate unit and interaction tests
- [ ] Design-system consistency review

## 51. Anti-patterns
No global CSS god file, repeated hardcoded colors, private Material overrides, nested cards/outlines, primary emphasis everywhere, large blank cards, generic AI bento dashboards, gratuitous gradients, repeated edit buttons, stacked dialogs, technical labels, flags as languages, duplicate game actions, frontend scoring, per-feature follow state, unnecessary wrappers, forced animation or scaled-down desktop layouts. Use the corresponding standards above.

# Part IX — Migration strategy

## 52. Roadmap
1. Audit tokens, overrides, duplicates and styles.
2. Establish light/dark palette, typography, spacing, shape, elevation, motion.
3. Standardize Material controls and feedback.
4. Rebuild responsive shell, navigation, overlays, minimized room.
5. Refine discovery cards, search, filters, grids.
6. Refine stage, audience, controls, chat, moderation, connection.
7. Refine activity frame, launcher, packs, interaction/progression.
8. Refine people, profiles, connections, languages, achievements.
9. Refine notifications and categorized settings.
10. Validate accessibility, responsive, RTL, dark, regression; remove legacy CSS.

P0 theme consolidation, duplicate styling removal, shell, room toolbar/stage, accessibility. P1 launcher, shared activity components, profile/language, alerts, settings. P2 achievement illustrations and advanced expressive animation.

## 53. Success metrics
Join available room 1–2 actions; mic, raise hand, answer, vote, GIF picker, follow, open profile each 1; suggested activity 1–2; notification settings 2–3 from alerts; one coherent profile edit flow; automatic reconnect where supported; zero duplicate visible actions, accidental mic activation (goal), unnecessary horizontal page scroll. Proposed targets not measured results.

# Part X — Reference and decisions

## 54. Final design decisions
Material 3 Expressive-inspired responsive Angular web + Material/CDK; primary #0B57D0, dark #A8C7FA; background #F8F7F4/#131314; multilingual Material typography; 4px base and 8px rhythm; semantic shape; tonal elevation; Material Symbols; purposeful motion; adaptive mobile-first; WCAG 2.2 AA target; RTL/LTR; centralized public theming; signals where appropriate; backend-authoritative rules; minimal abstractions. Calm during conversation, playful during activities, social in discovery, predictable in settings.

## 55. References and status
- Material Design 3: https://m3.material.io/
- Google Design: https://design.google/
- Angular Material theming: https://material.angular.dev/guide/theming
- Angular accessibility: https://angular.dev/best-practices/a11y
- WCAG 2.2: https://www.w3.org/TR/WCAG22/

This export is a consolidated written rendition of the preceding chat specification, not a byte-for-byte export of interactive widgets. Visual examples are reconstructed in the companion HTML; no actual app actions occur. Proposed supplementary palette, typography, sizes, breakpoints, motion, component architecture and navigation require approval. Repository, compiled theme, API contracts and complete accessibility have not been audited. Existing logo asset and actual business rules take precedence. No original screenshots with private account information are included.
