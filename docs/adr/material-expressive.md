# ADR: Material 3 Expressive direction for SadaFM web

- Status: Accepted, migration in progress
- Date: 2026-12-09

## Context

SadaFM is an Angular 22 responsive web app built on Angular Material and CDK. The product needs a warmer, more recognizable design language across social discovery, live audio rooms, and engagement activities while preserving existing behavior and accessibility.

Google's current Material 3 Expressive guidance covers richer color, shape, typography, and motion. The Angular Material theme API supports Material system roles and component overrides, but it does not provide a complete Expressive web component catalog or motion engine. Material's typography guidance marks Expressive typography unavailable on the web.

## Decision

- Keep Angular Material and CDK as the component foundation.
- Define color roles with the Angular Material public `mat.theme()` and `mat.theme-overrides()` APIs.
- Preserve the approved SadaFM palette exactly: warm neutral surfaces, blue primary, deep-blue secondary, and green tertiary roles.
- Assign the approved and complementary light/dark colors directly to Material system roles, including fixed roles, so no generated fallback accent leaks into components.
- Customize supported Material components with their public override mixins.
- Use a small set of CSS tokens for app layout, shape, typography, and motion; use native system fonts to avoid external font loading.
- Use CSS for restrained press/selection feedback and honor reduced-motion preferences.
- Keep app-specific room and social composition in existing feature components; do not alter room state, audio, permissions, API contracts, or routing behavior.
- Do not add Ionic, Capacitor, an animation engine, another component library, or private MDC selectors.

## Consequences

The application uses a common theme across route layouts, grouped results, form surfaces, and room actions. CSS composition adds the responsive sidebar and mobile navigation, grouped rows, and the room control dock. The web keeps native Angular Material progress bars. Physics based springs and wavy progress remain outside the current component implementation.

## Verification

The clean baseline initial bundle was 1.34 MB (340.40 kB over the warning threshold). The route pass reported 1.34 MB (338.36 kB over the threshold). The component pass reports 1.34 MB (335.25 kB over the threshold), with an estimated 282.24 kB initial transfer. Component style budget warnings remain. Type checking and lint pass. With the local Firebase web push configuration enabled, Vitest reports the same 115 unhandled `messaging/unsupported-browser` errors seen on baseline. All 508 tests across 103 files pass when the Firebase web push settings are temporarily cleared for the browserless test run. The normal local configuration was restored after the run. One full-suite run hit the lazy room creation dialog test’s wait timeout. The focused room creation run and the subsequent full suite passed.

The engagement pass uses the same four tonal color families across the studio, live activity cards, the chat preview, and standings. The production build reports a 1.33 MB initial bundle with 282.07 kB estimated transfer. All 508 tests passed with Firebase web push disabled for the browserless run.

The component pass adopts Material menu items for the raise-hand queue, Material radios for host transfer, and Material segmented controls for invite preferences and badge filters. Invite preferences follow the Material radio group keyboard behavior. The crop preview scales pointer movement with its rendered canvas size. The profile preview and skeleton loader own their component styles.

The current approved palette has been recalculated at source level: its listed primary, secondary, tertiary, and container foreground pairs range from 5.23:1 to 13.46:1. The supplied outline-variant colors are below 3:1 against the canvas, so the system reserves them for low-emphasis dividers and uses the outline role or primary for required boundaries. Auth0 Universal Login follows the hosted theme. Browser screenshots, viewport checks at 360, 393, 768, 1024, and 1440 pixels, rendered contrast, keyboard behavior, mixed direction text, and screen reader checks remain pending.

## References

- [Material 3](https://m3.material.io/)
- [Material 3 motion](https://m3.material.io/styles/motion)
- [Material 3 typography](https://m3.material.io/styles/typography/overview/)
- [Angular Material theming](https://material.angular.dev/guide/theming)
- [Material Color Utilities](https://github.com/material-foundation/material-color-utilities)
