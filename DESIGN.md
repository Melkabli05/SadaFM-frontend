# SadaFM — Web Design System

> Less effort. More connection.

**Scope:** responsive Angular web application, mobile browsers, tablet and desktop. Not Flutter or Ionic.  
**Status:** SadaFM Design System v1 — Ocean & Coral. This document is the design authority for the web app; where code and this document disagree, fix the code (or amend this document in the same reviewed change). Exact semantic color values live only in `src/styles/_theme.scss`; typography, spacing, shape and motion tokens live only in `src/styles/_tokens.scss`.  
**Audience:** designers, frontend engineers and coding agents (including Codex). Read alongside `AGENTS.md`, the actual theme source and feature/API specifications.

## 1. Product and design intent

SadaFM is a voice-first social language-exchange experience. People discover conversations, listen, speak when ready, play activities, meet language partners and retain what they learn. The interface should feel like walking into a conversation, not opening a dashboard or taking an exam. **Quiet while reading, tactile while acting, warm while meeting someone.** Material 3 Expressive informs how we use color, shape, type and motion; Ocean & Coral gives it a SadaFM identity.

- **People first:** avatars, conversation topics and useful language information are the content. Avoid decorative room covers, stock illustrations and unnecessary promotional banners in the signed-in experience.
- **Intelligent simplicity:** move effort from the person to the product. Reuse known information, select safe defaults, preserve drafts and scroll position, synchronize automatically and show the next useful action. Prefer a simple rule over an AI feature when both solve the same problem.
- **Expressive with purpose:** use contrast in color, size, shape, motion and containment to direct attention. Do not make every element large, saturated or pill-shaped.
- **Listen first:** joining as a listener should be straightforward; speaking is voluntary. Never enable the microphone or start an activity without appropriate user intent and authorization.
- **Progressive disclosure:** give each surface one clear primary action. Keep frequent controls visible; put occasional actions and advanced settings in menus or sheets. Keep explanations that teach or help someone recover; remove labels, badges and confirmations that only repeat what the interface already says.
- **Continuity:** navigation, profile previews and private conversations must not unintentionally terminate an active voice session.
- **Truthful UI:** use verified server capabilities and data. Never invent users, activity results, presence, compatibility scores, delivery receipts or success states. Distinguish pending, confirmed and failed actions; put recovery next to the affected control.

### 1.1 The design test

If an element doesn't help someone understand what's happening, act with confidence, or connect with another person, simplify it or remove it. Start with the smallest useful treatment: an icon on an invite, not a colored row; a check on the answer, not a second result panel; a useful explanation, not a score repeated in more places.

## 2. Source of truth and implementation rules

1. Inspect the installed Angular/Angular Material version, theme entry point, existing tokens, overlays and reusable components first.
2. Angular Material is the default component library. Use supported Material 3 theming and public component override APIs. Material 3 Expressive is a design direction; verify actual component support before assuming parity with Android or Flutter.
3. Centralize global color, typography, density, shape and component overrides in the existing theme system. A single logical theme may be split into cohesive Sass modules; do not create a giant stylesheet or parallel theme engine.
4. Feature styles should mainly define layout, alignment, responsive behavior and genuine product-specific visuals. Consume semantic tokens instead of copying colors or restyling library internals.
5. Prefer CSS Grid, Flexbox, logical properties, browser primitives and Angular CDK for demonstrated needs. No new UI framework, custom overlay system or utility library just for styling.
6. Use existing Angular standalone components, signals/computed state and modern template control flow. RxJS remains appropriate for cancellable asynchronous search and realtime streams. Avoid duplicated state, unnecessary effects and generic wrapper components.
7. Backend authorization, matchmaking, activity progression, scores, achievements and persistent state remain server-owned. Presentation logic may format, summarize and adapt verified state; it must not reproduce business calculations.

### 2.1 Angular Expressive boundary

Angular Material 22 supplies the M3 theme, accessible controls and public variant mixins. Use one root Material type scale (400/500/700). Shape aliases resolve to the Material scale plus 20px, 32px and 48px Expressive corners. Use Material elevation levels where a real overlap needs shadow. Use Text or Tonal when a boundary is unnecessary; Outlined always has a visible stroke. The floating one-label navigation, daily-prompt wash and room controls retain SadaFM's layout and semantics, not a claim of native Compose parity.

Expression tier is **Excellent**: emphasis is reserved for joining a room, the speaking state, and the one primary action per surface. Angular Material 22.3.2 has no native shape morphing, split buttons, expressive button groups, loading indicator, spring motion, FAB menu, navigation bar/rail, emphasized type scale, or button size scale. SadaFM covers the narrow emphasis it needs with token-based equivalents (primary press shape morph, segmented/chip family, sampled spring tokens, emphasized type classes, shared shape-morphing `app-loading-indicator` for short waits) and does not add a third-party Expressive layer that styles Material internals. Split buttons and FAB menus stay unbuilt until a product surface needs them. Tailwind utilities resolve to `--mat-sys-*` tokens via `@theme inline` in `src/styles/tailwind.css`; compact visual control heights keep 48px touch targets through hit-area expansion in shared and feature controls (reaction chips, pinned pills, engagement clusters).

### 2.2 Google guidance this follows

- **Energy only when actively useful.** Google's AI-era identity uses energy to signal listening, reasoning and readiness, and keeps it out of the way in utility surfaces so content stays king; in voice, cues gather presence while a person speaks and recede when the answer is ready ([design.google, Designing Google for the AI Era](https://design.google/library/google-ai-era-visual-identity)). SadaFM applies that literally: the speaking ring and name emphasis gather on the active voice and recede after, joining and the primary action carry the emphasis, and no generic AI gradient or glass is added.
- **Emphasized type for selection, actions and headlines**, same size/line-height as baseline, one weight step heavier ([m3.material.io, Typography](https://m3.material.io/styles/typography/type-scale-tokens)). Primary filled buttons use label-large emphasized (700); page headlines use headline-small emphasized weight (500); "Live now" and the speaking name use emphasized labels. Material components do not use emphasized styles by default, so adoption is explicit per surface.
- **Loading indicator replaces indeterminate circular progress for waits under five seconds**; Web Expressive is unavailable, so SadaFM's shared indicator morphs shape with spring tokens and announces via `role=status` ([m3.material.io, Loading indicator](https://m3.material.io/components/loading-indicator)). Longer waits keep progress bars.
- **Motion physics:** expressive scheme for hero/key interactions, spatial springs overshoot for position/shape, effects springs never overshoot for color/opacity; web uses the published spring-to-curve conversion ([m3.material.io, Motion](https://m3.material.io/styles/motion/overview/specs)).
- **Color roles pair and layer as intended** for contrast across standard/medium/high user-controlled contrast ([m3.material.io, Color roles](https://m3.material.io/styles/color/roles)); aqua stays selected/spoken-language, coral social-only, green live/success-only.
- **Buttons morph shape when pressed/selected** in Expressive ([m3.material.io, Buttons](https://m3.material.io/components/buttons)); Angular Material 22.3.2 exposes `showProgress`/`progressIndicator` on buttons but no split button, button group, FAB menu or loading indicator ([material.angular.dev, Button](https://v22.material.angular.dev/components/button)), so those stay unbuilt until a surface needs them.

### 2.3 Google app references: borrow the behavior, not the skin

These are interaction references, not components to copy. Start with SadaFM's existing Angular Material components, CDK behavior, and Ocean & Coral tokens. Google products help answer *what should happen*; they do not decide what SadaFM looks like.

| Reference | Apply it in the responsive web redesign |
| --- | --- |
| [Gmail: search and inbox hierarchy](https://blog.google/products-and-platforms/products/gmail/gmail-design-update/) | Keep search and supported filters easy to find in Rooms, People and Chats. Make each row easy to scan: identity or topic first, then only the metadata that helps someone choose. Keep one entry point for New chat. |
| [Google Messages: voice messages](https://support.google.com/messages/answer/6080324?hl=en) | Keep record, review and send distinct. Stop opens review, never sends. Show elapsed time and use actual audio for the waveform when available. Keep Play, Send and Discard keyboard-accessible; a swipe may reveal an action but must not commit it on release. |
| [YouTube: Miniplayer continuity](https://support.google.com/youtube/answer/9162927) | Keep the live voice session active while people browse. Use one compact return bar with the room name, confirmed mic state and separate Return, Mic and Leave targets. Keep it clear of the mobile keyboard and composer. Borrow the interaction, not video or a floating player window. |

Start with Rooms and the persistent room bar, then Chats and the directory. Compare real layouts on mobile Safari, Android Chrome and desktop with the same state, rather than matching app screenshots pixel for pixel. Include keyboard-only use, focus restoration, RTL and reduced motion; check that browsing, opening a profile and returning to a room never reconnects or unmutes the participant. Keep daily blue and reserve stronger cues for a real state change.

## 3. Brand and color

Use the **Ocean & Coral** identity in the Angular Material theme at `src/styles/_theme.scss`. The Angular Material theme is the source of truth; the manifest, browser chrome, offline page and floating mini-player mirror only the roles they need. Preserve the logo artwork and proportions; use the actual asset rather than reconstructing it in CSS.

### 3.1 Material 3 color roles

The primary, secondary, tertiary and surface anchor roles below are the approved SadaFM palette. Remaining roles are completed centrally with accessible Material 3 pairings. `light-dark()` follows the app's existing `color-scheme` preference.

| Role                                         | Light                             | Dark                              | Intended use                                           |
| -------------------------------------------- | --------------------------------- | --------------------------------- | ------------------------------------------------------ |
| Background / on-background                   | `#F6F8FC` / `#18242E`             | `#101820` / `#E1EBF4`             | App canvas and its text                                |
| Surface / on-surface                         | `#F6F8FC` / `#18242E`             | `#101820` / `#E1EBF4`             | Content and overlay surfaces                           |
| Surface dim                                  | `#DCE6EE`                         | `#101820`                         | Lowest lit surface / darkest dark surface              |
| Surface bright                               | `#FFFFFF`                         | `#3B4650`                         | Brightest surface in each scheme                       |
| Surface container lowest                     | `#FFFFFF`                         | `#0B131A`                         | Raised content on dark or light canvas                 |
| Surface container low                        | `#F0F4F9`                         | `#16202A`                         | Subtle grouped content                                 |
| Surface container                            | `#EAF0F6`                         | `#1B2630`                         | Grouped panels and input surroundings                  |
| Surface container high                       | `#DCE7EF`                         | `#2A3843`                         | Emphasized nested surface                              |
| Surface container highest / surface variant  | `#D3E1EB` / `#DCE7EF`             | `#35444F` / `#35444F`             | Strongest neutral container / variant                  |
| On-surface variant                           | `#435766`                         | `#B9CBD9`                         | Supporting text and secondary icons                    |
| Outline / outline variant                    | `#70818E` / `#B8C9D5`             | `#8D9EAC` / `#425563`             | Functional boundaries / quiet dividers                 |
| Primary / on-primary                         | `#005E79` / `#FFFFFF`             | `#7AD9F1` / `#003547`             | Communication, navigation, microphone                  |
| Primary container / on-primary-container     | `#B8ECFC` / `#003547`             | `#144C60` / `#B8ECFC`             | Selected state (`--selected-bg`/`--selected-ink`), spoken-language information and tonal actions        |
| Primary fixed / fixed dim                    | `#B8ECFC` / `#7AD9F1`             | Same                              | Fixed primary role pair across schemes                 |
| On-primary-fixed / fixed variant             | `#003547` / `#144C60`             | Same                              | Text on fixed primary roles                            |
| Secondary / on-secondary                     | `#A23E5B` / `#FFFFFF`             | `#F6A5B1` / `#591E33`             | Social emphasis and conversation starters              |
| Secondary container / on-secondary-container | `#FFDBE4` / `#5E2338`             | `#77334A` / `#FFDBE4`             | Coral social accents and tonal social activities only — never selected state |
| Secondary fixed / fixed dim                  | `#FFDBE4` / `#F6A5B1`             | Same                              | Fixed secondary role pair across schemes               |
| On-secondary-fixed / fixed variant           | `#5E2338` / `#77334A`             | Same                              | Text on fixed secondary roles                          |
| Tertiary / on-tertiary                       | `#544C9A` / `#FFFFFF`             | `#B4B9FA` / `#28265F`             | Creative activities and learning-language accents      |
| Tertiary container / on-tertiary-container   | `#E4E2FF` / `#28265F`             | `#3D3978` / `#E4E2FF`             | Learning-language information and tonal activity state |
| Tertiary fixed / fixed dim                   | `#E4E2FF` / `#B4B9FA`             | Same                              | Fixed tertiary role pair across schemes                |
| On-tertiary-fixed / fixed variant            | `#28265F` / `#3D3978`             | Same                              | Text on fixed tertiary roles                           |
| Error / on-error                             | `#BA1A1A` / `#FFFFFF`             | `#FFB4AB` / `#690005`             | Errors and destructive states                          |
| Error container / on-error-container         | `#FFDAD6` / `#410002`             | `#93000A` / `#FFDAD6`             | Error messages and destructive tonal surfaces          |
| Inverse surface / inverse on-surface         | `#2A3843` / `#EDF4F9`             | `#E1EBF4` / `#253340`             | Inverse transient surfaces                             |
| Inverse primary                              | `#7AD9F1`                         | `#005E79`                         | Inverse emphasis                                       |
| Surface tint / scrim / shadow                | `#005E79` / `#000000` / `#000000` | `#7AD9F1` / `#000000` / `#000000` | Elevation tint and overlays                            |

**Hue-shift families.** Following Google Design’s approach of pairing a core hue with one hand-picked brighter neighbor, SadaFM uses three tonal families across its Material roles: Ocean `#005E79` → Sky `#7AD9F1`, Coral `#A23E5B` → Rose `#F6A5B1`, and Lavender `#544C9A` → Periwinkle `#B4B9FA`. System controls, text, and surfaces use solid contrast-checked role pairs. Decorative washes use the brighter endpoints on select surfaces: discovery and landing art, language chips, practice and speaker cards in Start a room, language exchange cards in both profiles, selected onboarding and Settings illustrations, conversation starters and invite icons, alert type badges, and game illustrations. In People recommendations, group the verified spoken and learning reasons in their respective Ocean and Lavender accents; Explore rows remain neutral. After profile creation, show a Coral icon next to one welcome action in Rooms, only for that navigation. The mini-player uses Ocean on the waveform tile, not on the mic, leave action, or connection state. Ordinary buttons, inline labels, conversation bubbles, and status indicators stay solid or neutral. Forced colors disables brand washes without hiding their labels or icons. A daily conversation starter keeps its blue → sky gradient when the language changes. A featured live room uses orange → apricot; connecting uses Ocean. This does not replace the positive/live status color elsewhere.

Positive/live status values are exact and central in `src/styles/_tokens.scss` (`--positive*`, `light-dark()` light / dark): `--positive` `#176B43` / `#75D99F`, `--on-positive` `#FFFFFF` / `#073A24`, `--positive-container` `#D5F3E2` / `#163D2D`, `--on-positive-container` `#124A31` / `#BCEBCA`, `--positive-ink` `#176B43` / `#75D99F`. Selected state uses the Sky-tinted primary container: `--selected-bg` = primary-container (`#B8ECFC` light / `#144C60` dark), `--selected-ink` = on-primary-container (`#003547` light / `#B8ECFC` dark). Coral secondary-container is reserved for social accents (social emphasis, conversation starters, tonal social activities), never for selected state or tonal primary actions.

`mat.theme` uses the installed Angular Material public Sass API; `mat.theme-overrides` supplies the exact brand and neutral roles. Do not add a second theme engine or feature-local palettes. The green positive/live indicator is a separate status semantic (`--positive*`), because live, connected and speaking states must remain recognizable and must not inherit the lavender learning color.

### 3.2 Color usage

- Ocean primary: communication, navigation and microphone controls. Selected states (segmented controls, filter chips, sidebar, mobile tab bar) and tonal actions are aqua: primary-container / on-primary-container via `--selected-bg` / `--selected-ink`.
- Aqua primary containers: selected state, tonal actions and spoken/native-language information. Lavender tertiary containers: learning-language information and creative activities. Coral secondary roles: social accents only — social emphasis and conversation starters. Profile setup’s Female option is the only selection exception; Male and all shared controls retain aqua.
- Use the solid slate `surface` for the page and chat canvas, and `surface-container` for standard cards and shared navigation. Keep subtle nested groups on `surface-container-low` and ordinary chat bubbles in neutral container roles. Color and motion stay in the discovery banner and the accents listed above, not the app canvas.
- Positive/live/connected/speaking: use the separate green status tokens with explicit text, icon or accessible state. Do not reuse red for normal microphone mute if it implies danger.
- Errors/destructive operations: use Material error roles, with plain-language explanation and recovery.
- Activity launchers use neutral card surfaces and the same aqua selection as the rest of the app. The activity badge, active card and result accents retain the activity identity. Keep the activity name or icon visible, not color alone.
- Use a neutral higher surface and readable metadata for an ordinary mute or leave. Reserve error roles for failures and destructive operations such as ending a room for everyone. Alerts use a neutral unread surface, text emphasis and unread indicator; use the small type badge for activity, language, social or live color.
- In mobile layouts, use the same color roles as desktop. Prefer the smallest surface that conveys meaning: a badge or button over a colored row, a low container over a bordered card.
- Verify contrast for actual rendered combinations, including disabled/focus states, light/dark overlays and text over imagery. WCAG AA: 4.5:1 for normal text, 3:1 for large text, and 3:1 for relevant non-text UI boundaries/state indicators (subject to applicable WCAG exceptions).

Use `outline` for meaningful component boundaries, not `outline-variant`. On the strongest neutral container, use `on-surface-variant` for an essential boundary: the standard light outline is not intended for that pairing. Keep a visible keyboard focus cue, preserve browser forced colors, and verify labels and icons against their actual surfaces. A disabled, translucent or image-backed state needs its own check. Overlays inherit the root color scheme; use Material's public menu, dialog, sheet, tooltip and snackbar APIs, not an overlay-specific palette.

#### Conversation energy

Google's AI-era identity work treats energy as a signal for useful, active interaction, while keeping utility content clear. SadaFM applies that principle to conversation, without copying Google's palette or implying that ordinary interface behavior is AI.

- Keep Ocean, Coral and Lavender tied to their existing semantic roles. Use one dominant role at a time; do not turn the product into a multicolor gradient system.
- Use a brief shape or motion change only when it clarifies a user action or a real conversation state. A press can briefly change the button shape; its icon, label and hit area stay in place. Keep titles, participant details and controls legible.
- Keep status meaning explicit in text or icon as well as color. Use Ocean primary for room availability and connected audio; reserve green for confirmed success and genuinely live rooms. Alerts use neutral unread surfaces and muted live cues, with event-type color kept to the small type badge.
- Pair each brand role with one chosen neighboring hue: Ocean → Sky, Coral → Rose, Lavender → Periwinkle. The shared washes are background-only; keep the original on-container foreground. Use Ocean for discovery, Coral for social context, and Lavender for practice and games. The daily banner stays blue and a featured live room stays orange, so the two states are easy to distinguish.
- Let distinctive shapes and icons preserve meaning when color is unavailable. Motion is a short cue, never a looping substitute for status.

The shared `--motion-energy` alias is reserved for brief, user-triggered spatial emphasis. The discovery banner demonstrates it with a restrained shape response to hover or keyboard focus.

### 3.3 Activity color extensions

The single source for activity roles is `src/styles/_activity-colors.scss`. Hot Seat uses the Coral secondary roles, Quiz the Lavender tertiary roles, and Word Clue the Aqua primary roles. The extensions below are activity-only; each column lists accent / on-accent / container / on-container.

| Activity | Light | Dark |
| --- | --- | --- |
| Two Truths (rose) | `#934264` / `#FFFFFF` / `#FFDAE8` / `#42192D` | `#F8B3D0` / `#51223A` / `#68304A` / `#FFDAE8` |
| Story Chain (periwinkle) | `#485BA3` / `#FFFFFF` / `#DEE4FF` / `#17285F` | `#BAC6FF` / `#222F65` / `#344682` / `#DEE4FF` |
| Poll (amber) | `#795400` / `#FFFFFF` / `#FFE1A5` / `#3A2A00` | `#FBC566` / `#432C00` / `#5B4000` / `#FFE1A5` |

Keep new activity colors out of generic selection, notification rows, language labels and system status. Test activity icons and text in both themes before adding another accent.

## 4. Typography, spacing and shape

Google Sans Flex (opsz/wdth/wght/ROND variable axes) and Noto Sans Arabic load from the Google Fonts CDN in `src/index.html` with `display=swap` and preconnect; Sans Flex has no Arabic subset, so Noto Sans Arabic sits second in the stack. Dense metadata uses `--type-size-metadata` (13px) and conversation text `--type-size-conversation` (15px); weights stay on 400/500/600/700. Keep Material typography tokens. Keep editorial display type on public and welcome screens. The signed-in app uses 400 (regular), 500 (medium), 600 (semibold), and 700 only for brand or exceptional emphasis. The app scope includes its overlays and leaves onboarding typography unchanged.

| Signed-in role | Mobile size / line height | Weight |
| --- | --- | --- |
| Shared page heading | 24px / 1.25 | 600 |
| Discovery banner headline | 22px / 1.25 | 600 |
| Section heading | 20px / 1.3 | 600 |
| Dialog title | 20px / 1.3 | 500 |
| Room title | 18px / 1.35 | 500 |
| Profile heading | 18px / 1.3 | 600 |
| Settings title | 16px | 500 |
| Alert title | 14–15px / 1.4 | 500 (600 unread) |
| Body and inputs | 16px minimum for inputs / 1.5 | 400 |
| Supporting text | 14px / 1.45 | 400 |
| Controls and navigation | 14px / 1.4 | 500 |
| Conversation text and timestamps | 14–15px / 1.5; 12–13px metadata | 400 |

Sizes are expressed with relative units, not as zoom limits. Keep the input-size floor and interactive targets independent of typography, and allow Arabic and mixed-script content to grow rather than clipping it.

Use semantic headings in logical order. Do not shrink essential text to fit. Avoid uppercase paragraphs, unnecessary bold and fixed heights that clip long names or translated text.

**Spacing:** 4px base, common steps 4/8/12/16/20/24/32/40/48 (`--sp-40: 40px`, `--sp-48: 48px` for the last two). Mobile content gutters 12–16px; desktop 24–32px as space permits. Start with 4–8px inside related groups, 12px card padding where needed, and 16–24px between mobile sections. Use compact 36–40px visual treatments only where the actual 48px interaction target and focus visibility are preserved. Do not shrink every button globally. Prefer logical spacing and existing tokens.

**Shape:** small 8px (`--shape-s`), medium 12px (`--shape-m`), large 16–20px (`--shape-l`), extra large 28px (`--shape-xl` / `--r-xl` / `--r-l-max`, aligned from a non-M3 24px step; card corners stay large-increased 20px), full for avatars and appropriate pill controls. Use contrasting shapes intentionally. Do not apply a single radius to every component. Keep elevation restrained; use surface contrast before heavy shadows and borders.

**Icons:** use existing Material icon family and consistent optical size (typically 20–24px). Use filled/outlined selection variants only if consistent. Icon-only controls require accessible names and tooltips when helpful. Do not decorate every label with an icon.

## 5. Component policy

| Need          | Prefer                                                               | Avoid                               |
| ------------- | -------------------------------------------------------------------- | ----------------------------------- |
| Actions       | Material filled, tonal, outlined, text and icon buttons as supported | Custom button system                |
| Inputs        | Material form field/input, select, autocomplete                      | Custom controls without necessity   |
| Filters       | Material chips or appropriate selection controls                     | A custom tab/chip hybrid            |
| Navigation    | Existing responsive shell; Material sidenav/list/tabs as appropriate | New router or navigation engine     |
| Overlays      | MatDialog, MatBottomSheet, MatMenu                                   | Hand-built portals, stacked dialogs |
| Feedback      | MatSnackBar, progress bar/spinner, inline errors                     | Toast for every successful tap      |
| Lists         | Native semantic lists, Material lists where suitable                 | Nested card per metadata row        |
| Tooltips      | MatTooltip for supplementary help                                    | Tooltip-only essential information  |
| Avatars/stage | Shared `UserAvatar` (below); versioned image caching                 | Per-surface avatar markup           |

Use one primary action per logical surface. Separate destructive actions from frequent controls. For icon toggles expose actual state through an accessible label and `aria-pressed` or suitable native semantics. Use buttons for actions and anchors for navigation. Never nest interactive controls inside another interactive control.

## 6. Layout, responsiveness and navigation

- The Angular responsive web app is the priority: design first for 320–430 CSS px and expand the same components to tablets and desktop. Use CSS container queries when the available component width matters more than the viewport. Responsive starting bands are 320–359, 360–479, 480–599, 600–839, 840–1199 and 1200+ CSS px; these are guidance, not new hard-coded breakpoints.
- Verify 320, 360, 375, 390, 430, 600, 768, 1024 and 1440 CSS px. Widths are a baseline, not a replacement for iPhone Safari and Android Chrome tests with browser chrome, keyboard, rotation, zoom, standalone/PWA mode, large text and mixed-direction content.
- Desktop shell: retain the existing collapsible navigation sidebar; constrain readable content rather than stretching one card over an empty viewport. Adaptive grids only when content benefits from them.
- Mobile shell: preserve existing navigation destinations and active-room access. Do not add a destination for an unimplemented feature. Use full-screen focused room/chat routes or suitable sheets rather than squeezed desktop panels.
- Use dynamic viewport units with appropriate fallback, safe-area insets, logical CSS, and flex/grid children with `min-width: 0` / `min-height: 0` where needed. Test keyboard opening and closing; sticky composers must not cover input, content or errors.
- The application shell owns mobile navigation and minimized-player clearance. Feature pages must not add a second bottom spacer.
- Below the desktop breakpoint, the main menu uses one tonal capsule with waveform, people, bell and profile icons. Only the selected destination reveals its label in the compact layout. At narrow widths or enlarged text, move the selected label below its icon without shrinking 48px targets. Unselected destinations retain accessible names. Keep Create Room separate at the trailing edge and preserve its active-room guard. The mobile Create Room button is the sole navigation control with two Ocean-to-Sky color pools that share the Rooms banner’s brief introductory drift. The fill changes shape on press without moving the icon or shrinking the touch target. While the setup sheet loads, the button announces busy and uses a static pending icon. Reduced motion keeps the gradient and shape still; forced colors removes the gradient. Use the existing route semantics, unread count and photo avatar when available. Disable selection motion when reduced motion is requested.
- Prefer one primary scrolling region. Keep the live-room composer and microphone dock outside the scrolling message list. In short rooms, let the stage yield height first; the stage can scroll independently when its content cannot fit. Preserve scroll position and audio continuity. Do not replace a focus, reflow or overflow fix with document-level clipping.
- Use the shared People list row, page header and empty state rather than feature copies. The Alerts filter group stays equal-width by default, with a two-row fallback when the actual drawer or page width is too narrow for readable labels.
- Dialogs: use Material dialogs for consequential decisions, a bottom sheet for activities and suitable touch-first quick selections, and a page for complex forms. Use content-driven dimensions, avoid stacking overlays, and restore focus to the trigger.
- Minimized room: visible title/status, restore action, permitted microphone action and explicit leave. Remains accessible on relevant routes. Distinguish minimize, leave and host close-room actions.

## 7. Feature design patterns

### 7.1 Landing and onboarding

After authentication, new users complete one form in three compact steps: **About you** (display name, required gender, optional photo, country and short bio), **Your languages** (required native language, optional learning languages and proficiency), and **Make it yours** (skippable goals and interests). Onboarding uses two columns of learning-goal cards: the icon and label stay visible, and selected cards add a checkmark and an Aqua background. Availability is set after account creation in Edit profile. Show a short text step indicator and focus the new heading on step changes. **Skip for now** saves without conversation preferences; **Finish setup** saves the chosen options. Preserve the draft across navigation and failed saves. Profile country and language pickers use bottom-docked sheets on phones and dialogs on desktop. Keep search visible above their scrollable results and return focus to the trigger. Reuse the existing profile pickers and backend catalogues; the User Service generates the username, validates completeness, and uses matching preferences for partner discovery. Don't infer gender, country or language. Go directly to Rooms on success; an optional photo failure does not undo successful setup. The current step uses solid Ocean, earlier steps use a softer Ocean tint, and upcoming steps stay neutral; keep the visible step count.

Maintain the existing voice-first promise: **Learn a language by talking. Listen in first, and talk when you're ready.** One prominent Browse rooms action; Start a room is secondary. Avoid duplicate competing calls to action and large dead areas on small screens. Preserve About/Privacy access. Authentication gates must reflect actual backend access; do not promise anonymous joining if authentication is required. Ask only required profile fields first, reuse verified data, generate a username where supported, preserve progress, and request microphone/notification permissions when relevant.

Profile setup and editing allow at most two learning languages. The existing overall profile language limit still applies. At the learning limit, explain how to replace a language rather than dropping one for the user. The room form selects one practice language and one speaker language for that room; it does not add languages to the host's profile.

### 7.2 Rooms discovery

Show live state, room title, language, host/speaker avatars and verified participant information. The card's appropriate main area is a clear join/open target; secondary actions are separate. Use compact tonal surfaces, not images or repeated full-width join buttons. Prioritize active room and learning languages when supported. Separate search from recommendation mode; do not filter only one loaded page and imply complete search. Use supported pagination, room-feed SSE, contextual empty states, and preserve filter/scroll state. Only show factual recommendation reasons. Room creation: simple defaults from profile/room context, advanced options on demand, validate before submitting.

Reuse one compact daily discovery banner. With no suitable live rooms, show a curated prompt based on saved interests, goals and the selected learning language's proficiency. Rotate learning languages by local day unless the user picked a room filter. Prefer the User Service's curated daily content bundled in the existing own-profile response. Keep a bundled fallback for older services, stale content and missing language packs. Label fallback copy when its language differs from the room language. Use lightweight Material icon art and one action that opens the existing room form with editable defaults, never one that silently creates a room. Hide the banner when room availability is unknown or when the shared return-to-room control is already visible. Use the existing realtime room feed and follow state. Feature a room only when its title, host identity and language are known. The banner shows those details once and keeps a join action plus the room options. Omit that exact room card while the banner is visible without changing language discovery or the live count. Promote live rooms when their priority rises, replace a suggestion when it becomes ineligible, and keep an eligible live choice through attendance changes and other same-priority openings.


#### Start a room

Keep room creation single-step. Use the same Angular Material sheet on mobile and dialog on desktop. Make the full practice and speaker language cards interactive, using Lavender for the practice card and Ocean for the speaker card; colors stay with the roles when swapped. Show the language code above its full name and a short pairing summary below the cards. Reuse the searchable catalog and prioritize confirmed profile language choices when available. Settings are collapsed by default and progressively expose topic and all 2–12 host-inclusive stage seats. Provide +/- controls, presets and direct selection. Keep the primary action reachable while content scrolls, retain the draft on errors, and honor reduced motion.

### 7.3 Voice rooms

Desktop: room identity header, stage/audience/activity area, chat panel, persistent control area. On compact screens, keep Invite and More in the header and move audio settings into More. Audio recovery and pending moderation requests have a separate row so the room identity stays readable. Open Audio settings as a docked sheet on phones and a dialog on desktop, restoring focus to its launcher. Mobile: focused room layout with compact header, adaptive stage, audience immediately after the stage, collapsible engagement and accessible sticky composer/controls. Display up to three fully loaded listeners in a compact, wrapping strip with one count/disclosure; keep the scroll/list and pagination affordances for larger audiences. With comments collapsed, group Show comments directly above the dock without a second divider. Render actual stage occupancy, target up to eight visible speakers on typical phones subject to configuration; adapt avatar size rather than filling empty seats. Provide full participant list and pagination where supported. Display host/moderator/speaker/listener, active speaking and mute states clearly; do not communicate only via colored rings. Role/context determines available actions. Listeners see participation actions; speakers see mic controls. Stage invite acceptance starts muted when required. Hot Seat permissions remain server-owned. Host-only close, transfer, moderation and solo-room keepalive should be contextual. Reconnect transparently, reconcile snapshots and show accurate connection state. Do not promise browser background audio when unsupported.

On mobile, use one Ocean tonal capsule below chat with the participation action at the start and a pale, inset composer. GIF and room reactions stay inside the composer. On narrow screens a wrapped draft puts them on a second row within the inset field, freeing the full writing line. The textarea grows up to three lines, then scrolls internally; the accessory row returns inline once the draft is cleared. Idle mic and Games are unfilled icons on the rail; a live mic gets the solid Ocean action fill and a distinct icon. The final 48px slot shows Games when available and the draft is empty, and switches to a filled Send while composing. Use shared shape and motion tokens for press and readiness feedback; the layout and state cues stay intact without animation. Leave stays outside the capsule; the comments toggle remains above it. Use icon-only participation controls at narrow widths with meaningful accessible names and distinct state icons. Desktop retains its separate control and chat areas. On mobile, the dock tracks the keyboard without an independent slide. Keep the user’s comments open/closed choice while typing, and leave any active game reachable in the independently scrolling stage area. A send clears only the acknowledged draft. Keep the input focused during Send and never jump a reader away from older comments.

### 7.4 Room comments and reactions

Keep text readable, avatars compact and author/timestamp secondary. Show contextual reply, correction, reaction, pin and moderation actions only when supported. Respect verified comment limit (500 characters) and mention limit (10). Support GIFs, TEXT/CORRECTION and server-provided state. Preserve draft on rejection; disable duplicate/empty submissions; show errors near composer. Scroll to latest only when appropriate; show new-message indicator while reading history. Avoid unsolicited auto-scroll. Reaction bursts are brief and nonblocking; respect reduced motion. Do not invent durable room-chat history beyond the API contract.

### 7.5 Engagements

Most expressive area: distinct icons, purposeful tonal colors, readable prompts and clear current turn. Native sheet/menu launcher with contextual quick-start and room-language defaults when verified. Show ready-made packs where supported; custom content is optional unless required by the mode. Provide clear selection, progress, answer reveal and recovery states. Quiz, Word Clue/chains, Hot Seat, Two Truths, Story Chain and polls use server lifecycle, revisions, timestamps and permissions. Never reveal hidden answers or compute winners locally. Quick Quiz reveals the correct answer and a wrong personal choice with compact check/cross badges, semantic success/error colors and no per-answer vote percentages. Leave other options neutral, keep the explanation when it teaches something, and expose the result to screen readers. Keep the answer tap and reveal cues very quiet; never use sound as the only feedback. Standings use a full-width, bottom-docked sheet on phones and a dialog on desktop. Keep the title, tabs and actions visible while the scores scroll. Micro-Mic is a participation mode, not a game. Standings should celebrate meaningful participation without overwhelming the room.

### 7.6 People / Find partners

People uses a stationary, labelled mode capsule and a shared search field with the responsive filter trigger. Use one mobile Material bottom sheet or compact desktop dialog for spoken and learning choices; edits are a draft until Apply, and Cancel does not change results. Applied filters can be removed directly and remain in the discovery URL. Language filters apply to browsable results, not the independent global name search. Use Ocean for spoken and Lavender for learning, consistently in the filter sheet, applied filters, recommendation reasons, profile language glyphs and room creation. Keep control selections solid and reserve washes for informational accents. Keep detailed match explanations in the profile where supported, rather than repeating them on discovery rows. Settings uses consecutive groups of linked Material rows, with small gaps, coloured icons and full-row targets; appearance choices use tonal cards and actual boolean preferences use switches.

The page should communicate “Here are people you can learn with,” not a technical results table. Compact heading, search, supported filters, responsive cards or list. Put the avatar and display name first, then one confirmed spoken/learning pairing and one primary action. A confirmed follow is quiet status text while Message is the action, when available. Keep single results compact on desktop. Leave extra languages and profile details for the profile. Do not surface fit scores in discovery rows. Never fabricate percentages or treat them as personality ratings. Distinguish reciprocal and one-directional matches. Reuse backend matching and relationship state, preserve search/filter/scroll when opening profiles. Handle incomplete languages, missing avatar, no results and API failures.

### 7.7 Quick profile and full profile

Quick profile is a preview, not a duplicate page. Identity (avatar/name/handle/country if present), social counts, primary relationship action, compact reciprocal language section, optional bio and full-profile link. Live-alert preference uses a labeled accessible compact toggle/button when applicable; less frequent actions in a menu. Avoid redundant “You follow them” and “Following.” On mobile use a single-column dialog/sheet where appropriate; desktop compact content-driven dialog. Full profile adds language matrix, bio, achievements and connections; hide absent optional fields or provide useful owner editing affordance. Do not expose private profile fields. Keep active room audio unaffected.

### 7.8 Connections

Followers, Following, Connections, general people search and room-invite results use the shared compact segmented `UserListItem` row (`src/app/shared/ui/user-list-item/`): connected tonal containers (`surface-container-low`) with 3px gaps, 20px expressive outer corners and 8px inner corners, 44px avatar (40px on narrow rows), 16px display name, 13px handle/language/country metadata, 10px vertical and 12px horizontal padding, 44px visual action height with the Material 48px touch target, low-emphasis tonal Following and filled primary Follow/Follow back. Language is a compact inline label on narrow rows and a content-sized spoken-container capsule on wide rows — never an oversized language block or a separate row. On mobile the identity is a three-line block (name / @username / language · country). Rows are semantic list items; identity, relationship action and contextual menu are separate, non-nested controls, and the identity action announces username, spoken language and country. Long names, usernames and multiple languages truncate with a title; missing country/avatar fall back cleanly; layout uses logical properties and container queries for RTL, dark theme and larger text. The compact partner card remains separate for matchmaking. People discovery uses a single language pairing in the shared row instead of its standard handle/country metadata; quick/full profiles remain separate. Followers/following lists use shared relationship state and clear Follow / Following / Follow back semantics. Mutual following is not automatically a confirmed partnership. Block/unblock, live-alert settings and profile actions respect permissions. Use pagination, stable row keys, empty states and contextual recovery. Avoid stacked overlays and duplicated actions.

**Avatar:** one shared component, `app-user-avatar` (`src/app/shared/ui/user-avatar/`), used on every surface — user rows, people cards, notifications (rows, groups, follower stack), room cards, stage tiles, audience, chat comments, mentions, invites, hands queue, successor/leaderboard/story/studio dialogs, sidebar, mobile tab bar, in-room banner, profile header/onboarding and host quick profile. Minimal API: `src`, `name`, `size`, `alt` (plus `fallbackText`, `initialCount`, `chipClass`/`seed` for deterministic chip colour, and `loading`). Sizes are tokens: xs 24, sm 32, md 40, lg 48, xl 64, 2xl 96, 3xl 120px (`--avatar-size-*`); omit `size` only where a surface keeps an exact bespoke size (44px user-list row, 42px leaderboard podium, stage `calc()` sizes, profile `clamp()`). Photo error falls back to initials and a new `src` retries; initials are Unicode/Arabic-safe (first letter grapheme, skipping emoji/punctuation). Decorative by default (`alt=""`, surrounding control labelled); pass `alt` only when the photo itself carries meaning. Indicators (live dot, mic, notification type badge, crown, camera) compose outside the avatar as siblings or projected `avatarBadge` content — never inside the photo, never colour-only. Lists use `loading="lazy"`; the avatar is never interactive itself. The Document PiP mini-player is the one exception: it renders in a separate document without Angular, reusing the same chip classes and avatar tone tokens.

**Shared social components:** `app-follow-button` (`src/app/shared/ui/follow-button/`) is the one Follow / Following / Follow back action — filled primary with `person_add` for Follow and Follow back, low-emphasis tonal with `check` for Following, `compact` 44px in rows and `regular` touch height on profile surfaces, named aria labels and `aria-pressed`/`aria-busy`; menu-trigger or static Following states stay local. `app-empty-state` (`src/app/shared/ui/empty-state/`) is the one empty/error block — icon tile, title, message and projected action, `role=status` for empty and `role=alert` for the error variant; loading skeletons and inline stale/refresh banners stay separate. `app-language-chip` / `app-language-summary` (`src/app/shared/ui/language-chip/`, `language-summary/`) render spoken (primary-container capsule) and learning (tertiary-container capsule) languages and the Speaks ⇄ Learning exchange; inline variant on narrow rows, capsule on wide rows, missing codes render nothing rather than a fabricated language. `app-user-identity` (`src/app/shared/ui/user-identity/`) is avatar + name + @handle + meta slot (row/compact/stacked), noninteractive — consumers wrap it in their link/button and label it; badges compose via the avatar-badge slot.

**Shared page, dialog and control components:** `app-dialog-header` (`src/app/shared/ui/dialog-header/`) is the one dialog title row — required `title` rendered as a real `mat-dialog-title` (so `aria-labelledby` keeps working), optional `subtitle`, `titleId` where a surface or spec already names the heading, `focusInitial` where the title is the initial focus target, and an optional close button (`showClose`, `closeLabel`) that emits `closed` first so a consumer handler (bottom-sheet refs, cleanup, a result payload) wins before the header closes the dialog itself; bottom-sheet consumers must handle `closed`. Extra actions project into `[dialogHeaderActions]`; `padded` is false inside a container that already pads. Bespoke headers stay local: the engagement studio sheet (handle, activity icon, context badge, tabs) and the stage invite (avatar with mic badge) are not title/subtitle/close rows. `app-search-field` (`src/app/shared/ui/search-field/`) is the one search input — controlled (`value` in, `valueChange` out for typing and clearing, `submitted` on Enter instead of submitting a surrounding form), optional floating `label`, `placeholder`, `ariaLabel`, clear button while non-empty (`clearable`), `focus()` for dialog/menu open, and sizing classes on the host; form fields that are not search (room title, topic, notes) stay plain Material form fields. `app-page-header` (`src/app/shared/ui/page-header/`) is the one page header and `app-section-header` (`src/app/shared/ui/section-header/`) its section-scale form (same structure and slots, heading level 2 by default, forwarded so they never drift) — `title`, optional `subtitle` or `[headerSubtitle]` content, `headingLevel`, optional back button (`showBack`, `backLabel`/`backAriaLabel`, `back` output), `[headerLeading]` / `[headerTitleMeta]` inline slots and `[headerActions]` at the trailing edge; bespoke sizing goes through the `--page-header-*` CSS variables on the host, not new inputs. `app-count-badge` (`src/app/shared/ui/count-badge/`) is the one count/status pill — `count` capped at `99+` and hidden at zero, `label`, `tone`, `dot`, `status` presets (`live` / `ended` / `unread`), `pill` / `inline` / `dot` variants and `sm` / `md` / `lg` sizes; it is never interactive, is `aria-hidden` inside a control that already names the count, and otherwise takes `ariaLabel` (required for a meaningful dot-only badge). `app-filter-chip-row` (`src/app/shared/ui/filter-chip-row/`) is the one single-select filter row — `options` (`value`, `label`, optional `icon` and `count`), `value`, `ariaLabel`, `valueChange`, rendered as a horizontally scrollable Material chip listbox with the reset/all option first (re-tapping the selected chip emits it); multi-select chip groups and display-only chip sets stay local. `app-segmented-control` (`src/app/shared/ui/segmented-control/`) is the one segmented button group — `options` (`value`, `label`, optional `icon`, `count`, `disabled`, `id`), `value`, `ariaLabel`/`ariaLabelledBy`, `disabled`, `fullWidth`, `valueChange` — and it shares the `--segmented-*` tokens (`--button-height` 48px height — the same regular button height on every page and breakpoint, pill radius, surface-container track, aqua primary-container selected via `--selected-bg`/`--selected-ink`, the same selected pair as the sidebar and mobile tab bar, 0.875rem/500 label, `· N` tabular count, 8px chip gap) with `app-filter-chip-row`, so People/Connections/Achievements/Preferences segmented controls and Rooms/Alerts/Notebook/People filter chips are one control family; scrollable many-option filters use the chip row, large choice cards (theme, gender) stay local, with the profile setup color exception above. `app-button` (`src/app/shared/ui/app-button/`) is the one action button — `variant` (`primary` filled, `tonal`, `outlined`, `text`, `destructive` filled in the error tokens), `size` (`compact` `--button-height-compact` 44px row height, `regular` `--button-height` 48px, matching raw Material buttons, segmented options and filter chips with no desktop density shrink), projected label, optional Material `icon` (`iconPosition` start/end), `busy`/`loading` (disabled, `aria-busy`, spinner swaps the icon while the consumer keeps the busy copy), `disabled`, `lowEmphasis` for the neutral tonal treatment, `fullWidth`, and `buttonId` / `buttonClass` / `ariaLabel` / `ariaPressed` so existing ids, classes and specs keep landing on the native button; anchor actions (`routerLink`), icon-only buttons, menu triggers, chips and toggles stay on their own Material primitives.

### 7.9 Private messaging (when verified backend exists)

Calm list/detail experience on desktop, full-screen conversation on mobile. Inbox search, requests, unread and muted state, clear composer, message replies/reactions and room sharing where supported. Preserve drafts independently per conversation, respect blocking/requests and privacy, avoid fabricated delivery/read receipts. Separate private messaging from room comments. Translation/correction/vocabulary saving should be contextual and optional if implemented. No fake production messaging or controls for unavailable contracts. Keep inbox and message surfaces neutral: use Coral → Rose on request and room-invite icons, Lavender → Periwinkle on correction icons, and a solid Lavender highlight on changed text. Pin and communication controls use Ocean; archive and mute stay neutral.

### 7.10 Notifications and settings

Alerts use connected date groups, with neutral read rows, tonal unread rows, a small status dot and explicit screen-reader status. Room activity uses Ocean → Sky, comments use Lavender → Periwinkle, and invites and follows use Coral → Rose. These accents stay on event icons and do not change with grouping or a missing avatar. The labelled segmented filter bar shares the authoritative unread count with navigation. Expand room-start and comment digests to show compact item details, and expand recent follower digests to act on each follower separately; disclosure itself never marks alerts as read. Invitations remain independent. Only show Join for available room references, keep unknown availability distinct, and offer Browse rooms for a confirmed ended room. Remove alert is not an invitation decline. Mark read differs from delete. Avoid duplicate push/toast/sound feedback; synchronize unread state. Keep filters aligned with supported API semantics. Settings use grouped native controls, concise labels, accessible switches and clear distinction between device and account preferences. Keep Coral on the room invitation icon, neutral tones for “No one” and option rows, and a visible check for selection. Confirm irreversible deletion/reset. Do not show unsupported switches.

### 7.11 Learning notebook, scheduled rooms, progress and circles (proposed)

If implemented, use contextual Save actions, private saved items, compact vocabulary list/review, accurate timezone-aware event cards, and understandable personal progress. Do not claim proficiency from time spent in rooms. Circles should remain lightweight, not an administrative server/channel system. Use existing design tokens and components; these concepts do not authorize new backend endpoints or feature scope by themselves.

## 8. Interaction, motion and feedback

- Prefer immediate, truthful feedback. Show pending state only for the affected action; keep the rest of the page usable.
- Preserve prior content during refresh; distinguish loading, empty, offline, error, permission denied, stale and reconnecting states. Empty states explain the next action without blame.
- Retry safe reads when appropriate; never blindly retry non-idempotent mutations. Preserve input and use actual server responses for success/rollback.
- Avoid confirmations for ordinary reversible actions when undo is supported and safe; confirm irreversible or sensitive operations. Do not silently auto-follow, publish, share, unmute or join.
- Use CSS/Material motion for meaningful state transitions, from the central motion tokens only: `--motion-fast` 120ms, `--motion-effects` 180ms, `--motion-standard` 220ms, `--motion-spatial` 300ms (aliases `--motion-duration-*`), `--motion-standard-easing` `cubic-bezier(0.2, 0, 0, 1)` and `--motion-spring-easing` `cubic-bezier(0.34, 1.28, 0.64, 1)` (aliases `--motion-easing-*`). Use `--motion-energy` only for brief, user-triggered emphasis; all durations collapse to 0ms under `prefers-reduced-motion`. Prefer the fast/default/slow spatial and effects tokens. Spatial curves can overshoot for shape and position; effects curves never overshoot for opacity or color. CSS settling windows approximate the Expressive springs; older duration tokens remain for compatibility. Discovery and Create Room play one brief introductory color drift, then rest. Preserve the home page motion toggle, reduced motion and forced-color behavior. No looping state feedback.
- Make high-value state changes perceptible with a small persistent shape or icon as well as color. The in-room audio-connected state uses an Ocean primary sensors icon and a clear label; it does not need a green dot. Keep confirmed success and live-room cues green. Never loop a status pulse.
- Use concise, localized, human copy. Prefer “Couldn’t join the room. Try again.” over internal error codes. Show helpful details without leaking implementation or private data.

## 9. Accessibility and localization

**Target:** applicable [WCAG 2.2 A and AA criteria](https://www.w3.org/TR/WCAG22/) across the responsive Angular app, its essential sign-in and onboarding routes, and installed web app flows where supported. Use the [W3C Quick Reference](https://www.w3.org/WAI/WCAG22/quickref/) for techniques and the [ARIA Authoring Practices Guide](https://www.w3.org/WAI/ARIA/apg/) for widget interaction. Neither automated scans nor this specification establish conformance.

### 9.1 Perception, touch and reflow

- Maintain 4.5:1 for ordinary text and 3:1 for qualifying large text and applicable essential UI boundaries and states. Use paired Ocean & Coral tokens in light and dark, with visible keyboard focus that works in forced colors. Do not rely on color or motion for selected, speaking, muted, unread, restricted, correct, or error states.
- Prefer 48 × 48 CSS px mobile hit areas and 44 × 44 desktop where practical. These are SadaFM targets; WCAG 2.2 AA target size is 24 × 24 CSS px, subject to exceptions. Ensure targets do not overlap; provide alternatives to dragging, swiping, hover and long-press.
- Support 320 CSS px equivalent reflow, 200% text enlargement, user text-spacing overrides, browser zoom, portrait and landscape, long labels and mixed-direction text. Allow content to wrap and grow. Do not disable zoom or mask overflow bugs. Preserve useful static indicators with reduced motion. Respect forced colors and exposed system contrast preferences.
- Use safe-area insets and native layout/viewport units. Check the composer, mic and bottom navigation with the keyboard open and browser toolbars expanded. Use VisualViewport only for demonstrated gaps. Do not treat emulation as physical-device evidence.

### 9.2 Structure, controls and focus

- Use a single main landmark, logical headings, semantic lists and forms, named navigation, and a working skip link. Use actual anchors for navigation and buttons for actions. Give icon buttons contextual names, make names contain the visible labels, and hide decorative icons/avatars when identity is already present.
- Prefer [Angular and CDK](https://angular.dev/best-practices/a11y) and [Angular Material](https://material.angular.dev/) public APIs for keyboard behavior, overlays and announcements. Test Tab, Shift+Tab, Enter, Space, Escape, and arrows/Home/End where the widget supports them. Use a stable accessible label plus pressed state for toggle buttons; use a changing action label without pressed state for a control that names its next action.
- On route changes, update the title and focus the new content without overriding a fragment target or open overlay. Dialogs, sheets and menus place and restore focus. If a user action removes a focused item, focus a meaningful surviving target. Do not steal focus on passive realtime updates. Ensure sticky or fixed elements do not obscure focused controls.
- Use persistent form labels, field errors associated with inputs, appropriate autocomplete/inputmode and a focusable error target. Preserve input after failures. Test Auth0 screens separately: password managers, paste, accessible authentication and recovery. Do not change the provider or auth flow to satisfy a visual preference.

Searchable picker results have one Tab stop. In browse mode enter on the current choice when present; when searching enter on the first result. Use Arrow keys, Home and End within results and return focus to the opener on close.

### 9.3 Voice rooms and activities

- Keep join, audio recovery, mute, hand raise, leave, room return, participant actions and role restrictions operable with touch, keyboard and screen readers. Include an alternative to horizontal listener browsing and a reachable chat composer. Preserve server-authoritative roles and audio continuity through navigation, overlays and keyboard use.
- Announce confirmed connection changes, invitations, moderation outcomes and relevant activity transitions once through a stable live region. Keep routine updates polite and urgent failures assertive where warranted. Do not announce each audio level, reaction, participant movement or timer tick. A readable timer is not a live region. Keep quiz results and active turns clear without relying on color.
- Maintain accessible text participation, with speaker and role context and non-audio feedback; chat is not an equivalent to spoken conversation. WCAG 1.2.9 covers live audio-only alternatives at AAA; live synchronized media has separate AA captions criteria. Captioning and speech-to-text require a separate consent, retention, multilingual quality, reliability and cost review. Do not add recording or transcription as part of frontend accessibility work.
- Check applicable timing rules for each activity against the real-time exceptions; do not alter authoritative timing or scoring without a product decision.

### 9.4 Language and verification

The web interface currently ships in English. Support French and Arabic interface strings, accessible names, errors, dates, announcements and pluralization when the app has a translation setup. Use logical CSS, correct document/overlay direction, language metadata where known, and `dir="auto"` or `bdi` for mixed user content. Localized activity packs are not a translated interface. Follow [UX_WRITING.md](UX_WRITING.md).

| Coverage | What to verify |
| --- | --- |
| Automated and keyboard | Existing Angular CI, unit regressions and browser/axe checks for auth and onboarding, discovery, rooms, participant/menu and activity states, People, profiles, alerts and settings. Inspect actual accessible names and focus, not just scans. |
| Responsive | 320, 360, 375, 390, 430, 768, 1024 and 1440 CSS px; short and landscape viewports, 200% text, zoom/reflow, RTL and long content, light/dark, forced colors, reduced motion and keyboard open. |
| Desktop assistive tech | Windows Chrome/Firefox with NVDA, Edge with Narrator or JAWS; macOS Safari with VoiceOver; Linux Orca where supported. |
| Physical mobile devices | iPhone/iPad Safari with VoiceOver and rotor; Android Chrome with TalkBack and touch exploration. Check external keyboards, platform zoom/text settings, switch/voice input where available, safe areas, rotation, browser chrome, virtual keyboard and installed PWA mode. |
| Live end to end | With authorized test accounts, verify room join, speaking, comment, moderation, activity results and reconnect; independently confirm audio continuity. |

Use [Playwright guidance](https://playwright.dev/docs/accessibility-testing) for repeatable browser checks, [MDN accessibility](https://developer.mozilla.org/en-US/docs/Web/Accessibility) for platform behavior, [Safari guidance](https://developer.apple.com/documentation/webkit/optimizing-your-website-for-safari) and [Android TalkBack guidance](https://support.google.com/accessibility/android/answer/2633135) for physical-device checks, and [Material Design](https://m3.material.io/) for component patterns. Record the environment and exact coverage. List physical-device, provider, backend and product/privacy gaps separately. Do not mark a feature accessible solely because lint or an automated scan passes.

## 10. Theme implementation guidance

A single theme entry point should apply the existing Material system theme, light/dark configuration, shared component overrides and small domain-specific tokens. If the code needs modularization, use cohesive modules (palette, component overrides, layout tokens), not a new theme framework. Example structure only: `styles/theme/` with an entry point and related Sass modules; use actual repository paths.

Use the installed version's documented public APIs (`mat.theme`, component `*-overrides` mixins and supported system tokens where available). Consult each component's Styling documentation. Avoid `::ng-deep`, private `.mat-mdc-*`/MDC selectors, `!important` cascades and raw color overrides inside feature styles. Do not assume a token or Sass mixin exists without checking the installed version. Ensure overlays inherit theme and direction. Keep system/user appearance behavior consistent. Do not change global density to solve a local layout problem.

Use feature-specific components only when they represent real product concepts (RoomCard, SpeakerStage, PartnerCard, QuickProfile, ActivityLauncher, MessageComposer). Do not wrap every Material button/input/list item in a new abstraction. Reuse existing components before extracting more. Keep styling changes scoped and avoid unrelated refactors.

## 11. Design review and acceptance gate

For each changed feature, verify actual browser rendering and behavior, not just compilation or a static mockup:

- [ ] Ocean & Coral semantic colors exact vs §3.1 in light and dark; raw hex only in `_theme.scss`/`_tokens.scss`, none in feature styles.
- [ ] Typography, spacing, shape and motion come from the central tokens in §4/§8; no local one-off values.
- [ ] Existing theme and components reused; no unnecessary dependencies or duplicate tokens.
- [ ] One clear primary action; no redundant labels, decorative status, competing actions or unsupported controls. Any motion or sound reinforces feedback that is already accessible without it.
- [ ] User journey minimizes steps while preserving consent and authorization.
- [ ] Mobile/tablet/desktop, 320px reflow, long labels and browser zoom work.
- [ ] Light and dark themes; contrast and visible focus checked.
- [ ] Shipped locales, RTL/mixed-direction content and long translations checked; untranslated routes are not counted as supported locales.
- [ ] Accessible names match visible labels; semantics, keyboard order, overlay focus restoration and unobscured focus checked.
- [ ] At 200% text, meaningful content wraps; forced colors, reduced motion and touch targets work.
- [ ] Relevant desktop screen reader and physical iOS VoiceOver / Android TalkBack checks run, or explicitly marked unverified.
- [ ] Room, mic and activity states have non-color cues; important announcements are deduplicated and timers do not announce every tick.
- [ ] Loading, empty, errors, pending, retry and stale/reconnecting states tested as relevant.
- [ ] Active voice session, scroll position and drafts preserved where intended.
- [ ] Backend-derived states and permissions remain accurate; no fake data in production.
- [ ] Relevant tests/builds executed; screenshots captured for meaningful visual changes when possible.
- [ ] No regressions in unrelated features; unresolved issues and unexecuted tests recorded honestly.
- [ ] Mobile button, segmented-control and filter-chip heights are the full 48px `--touch-min` (no overlapping hit-area expansion); snackbar actions are 48px ([m3.material.io, Buttons](https://m3.material.io/components/buttons), [Chips](https://m3.material.io/components/chips), [Segmented buttons](https://m3.material.io/components/segmented-buttons), [Snackbar](https://m3.material.io/components/snackbar)).
- [ ] Forced-colors focus is a `Highlight` outline (not box-shadow) on global controls, search fields, user rows and the mini-player; selected rows/tabs keep a non-color outline cue ([m3.material.io, Accessibility](https://m3.material.io/foundations/accessibility)).
- [ ] Press scale applies only to expressive opt-in controls (primary action, follow, create-room); ordinary links and rows do not shrink ([design.google, Expressive design research](https://design.google/library/expressive-material-design-google-research), [m3.material.io, Motion](https://m3.material.io/styles/motion/overview/how-it-works)).
- [ ] Toggle buttons use a stable accessible label plus `aria-pressed` (follow, theme); the theme action never renders as a selected destination, and rail badges (chats and alerts) stay visible in the collapsed sidebar.
- [ ] Composer text is at least 16px on touch layouts and mention lists expose combobox semantics (`role`, `aria-expanded`, `aria-controls`, `aria-activedescendant`) only while a list is attached.
- [ ] Dialog titles use the root `--type-dialog-title*` tokens and sheets use `--sheet-shape` (docked) / `--sheet-corner-floating` (floating); snackbar shape is `--snackbar-shape` ([m3.material.io, Dialogs](https://m3.material.io/components/dialogs), [Bottom sheets](https://m3.material.io/components/bottom-sheets)).
- [ ] Mobile tab bar geometry is stable across selection with always-visible 14px labels; brand links are 48px targets and chevrons/tooltips mirror in RTL ([m3.material.io, Navigation bar](https://m3.material.io/components/navigation-bar), [design.google, Designing Google for the AI Era](https://design.google/library/google-ai-era-visual-identity)).
- [ ] On mobile Rooms discovery, intentional downward scroll tucks the navigation capsule but keeps Create room in place. Scrolling back up or using the keyboard restores it. Short lists and active room sessions retain the full controls.
- [ ] Room cards show up to three available participant identities alongside the host and a single count. For you can show one server-confirmed shared interest in plain text. No extra badges or profile requests.
- [ ] No `--ai-gradient` or generic AI gradient on avatars/identity; avatar tones use the paired `--avatar-tone-*` roles and the mini-player host stays neutral.

Suggested interaction targets: one tap to open an eligible room or restore an active session, mute or raise a hand; one or two steps to start a supported default activity; no needless re-entry of known information. These are design targets, not measured outcomes. Validate with actual user behavior and existing analytics without collecting conversation content.

## 12. Instructions for Codex and contributors

Read this file and repository instructions before any UI task. Read `UX_WRITING.md` before changing application-generated copy. Inspect current source, theme tokens, relevant feature contracts and actual screenshots. Reuse first; implement the smallest complete change. Verify the installed Angular Material APIs rather than copying speculative examples. Prefer actual functional improvements over another layer of documentation. Keep UX, accessibility and performance changes tied to evidence. If a desired action requires an unsupported endpoint or payload, record the blocker instead of faking success. Update this document only for intentional, reviewed design-system decisions. Do not silently change the palette, introduce a UI framework or redesign unrelated features. Do not push or deploy without authorization.

## 13. References

- [Material Design 3](https://m3.material.io/)
- [Google Design — Expressive design research](https://design.google/library/expressive-material-design-google-research)
- [Google Design — Google in the AI Era](https://design.google/library/google-ai-era-visual-identity)
- [Material Design 3 — Motion](https://m3.material.io/styles/motion/overview/how-it-works)
- [Material Design 3 — Buttons](https://m3.material.io/components/buttons)
- [Material Design 3 — Chips](https://m3.material.io/components/chips)
- [Material Design 3 — Segmented buttons](https://m3.material.io/components/segmented-buttons)
- [Material Design 3 — Snackbar](https://m3.material.io/components/snackbar)
- [Material Design 3 — Dialogs](https://m3.material.io/components/dialogs)
- [Material Design 3 — Bottom sheets](https://m3.material.io/components/bottom-sheets)
- [Material Design 3 — Navigation bar](https://m3.material.io/components/navigation-bar)
- [Material Design 3 — Accessibility](https://m3.material.io/foundations/accessibility)
- [Google Design — Material 3 Expressive](https://design.google/library/expressive-material-design-google-research)
- [Angular Material — Theming](https://material.angular.dev/guide/theming)
- [Angular Material — Theming your components](https://material.angular.dev/guide/theming-your-components)
- [Angular Material component documentation](https://material.angular.dev/components/categories)
- [Angular — Accessibility](https://angular.dev/best-practices/a11y)
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

These references guide implementation; SadaFM-specific values, feature layouts and interaction targets above are project conventions or proposals, not universal Material requirements.
