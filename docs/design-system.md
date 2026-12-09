# SadaFM design system

## Direction

SadaFM uses Angular Material as its component foundation and a warm, social adaptation of Material 3. This migration brings in selected Material 3 Expressive principles: clearer color emphasis, a varied but related shape scale, stronger type hierarchy, and responsive motion. It does not claim that Angular Material implements the full Expressive component catalog.

The app remains an Angular web application. Existing route behavior, audio and room state, API calls, authentication, and permissions are outside the visual migration.

## Foundations

### Color

`src/styles/_theme.scss` defines Angular Material's light/dark theme through `mat.theme()` and `mat.theme-overrides()`. The ten approved SadaFM colors below are assigned directly to their Material system roles. Complementary foreground and container roles complete the palette. Material fixed roles are explicitly mapped so generated fallback colors do not leak into controls.

| System role | Light | Dark |
| --- | --- | --- |
| Background | `#f8f7f4` | `#131314` |
| Surface | `#ffffff` | `#0f0f0f` |
| Surface container low | `#f5f4f0` | `#1b1b1b` |
| Surface container | `#f0eee9` | `#1e1f20` |
| On surface | `#1f1f1f` | `#e6e6e6` |
| On surface variant | `#444746` | `#c4c7c5` |
| Primary | `#0b57d0` | `#a8c7fa` |
| Primary container | `#d3e3fd` | `#0842a0` |
| Secondary | `#004a77` | `#c2e7ff` |
| Tertiary | `#0a7d3f` | `#6dd58c` |

Complementary roles complete the exact supplied palette:

| System role | Light | Dark |
| --- | --- | --- |
| On primary | `#ffffff` | `#062e6f` |
| On primary container | `#041e49` | `#d3e3fd` |
| On secondary | `#ffffff` | `#00344f` |
| Secondary container | `#c2e7ff` | `#004a77` |
| On secondary container | `#001d35` | `#c2e7ff` |
| On tertiary | `#ffffff` | `#003919` |
| Tertiary container | `#c4eed0` | `#085c2d` |
| On tertiary container | `#002110` | `#c4eed0` |
| Error | `#ba1a1a` | `#ffb4ab` |
| On error | `#ffffff` | `#690005` |
| Error container | `#ffdad6` | `#93000a` |
| On error container | `#410002` | `#ffdad6` |
| Outline | `#747775` | `#8e918f` |
| Outline variant | `#c4c7c5` | `#444746` |
| Surface container lowest | `#ffffff` | `#0a0a0a` |
| Surface container high | `#e9e7e2` | `#28292a` |
| Surface container highest | `#e2e0db` | `#333435` |
| Inverse surface | `#303030` | `#e6e6e6` |
| Inverse on surface | `#f5f4f0` | `#303030` |
| Inverse primary | `#a8c7fa` | `#0b57d0` |
| Scrim | `#000000` | `#000000` |

These roles are defined alongside the ten core colors in `_theme.scss`.

Use Material system roles in component styles:

| Purpose                      | Light and dark role                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Main action and selection    | `--mat-sys-primary`, `--mat-sys-on-primary`, `--mat-sys-primary-container`, `--mat-sys-on-primary-container` |
| Supporting emphasis          | `--mat-sys-secondary` and its container roles                                                                |
| Positive and speaking states | `--mat-sys-tertiary` and its container roles                                                                 |
| Errors                       | `--mat-sys-error` and its container roles                                                                    |
| Page and grouped surfaces    | `--mat-sys-background`, `--mat-sys-surface`, `--mat-sys-surface-container-*`                                 |
| Boundaries and focus         | `--mat-sys-outline`, `--mat-sys-outline-variant`, `--focus-ring`                                             |

Use the primary, secondary, and tertiary roles for app emphasis. Word Clue accents, countdowns, recovery notices, and first place in standings use the secondary roles; success and live-speaking states use tertiary. Keep the error roles for destructive actions and error feedback.

Pair tonal fills with their matching foreground roles. Use `--mat-sys-outline` for required control boundaries and `--mat-sys-outline-variant` only for low-emphasis dividers and decorative boundaries. The supplied outline-variant colors are intentionally subtle and do not reach 3:1 against the canvas. Selected and focused controls use the primary role or a visible system `Highlight` outline in forced-colors mode.

Calculated source colors meet WCAG AA for the core text pairs below. This source-color check does not replace rendered contrast testing:

| Foreground and background pair | Light | Dark | Target |
| --- | ---: | ---: | ---: |
| Primary / on-primary | 6.39:1 | 7.50:1 | 4.5:1 |
| Primary container / on-primary-container | 12.57:1 | 7.04:1 | 4.5:1 |
| Secondary / on-secondary | 9.35:1 | 10.08:1 | 4.5:1 |
| Secondary container / on-secondary-container | 13.18:1 | 7.20:1 | 4.5:1 |
| Tertiary / on-tertiary | 5.23:1 | 7.22:1 | 4.5:1 |
| Tertiary container / on-tertiary-container | 13.46:1 | 6.39:1 | 4.5:1 |
| On-surface / surface | 16.48:1 | 15.36:1 | 4.5:1 |
| Outline / background | 4.23:1 | 5.83:1 | 3:1 |
| Outline variant / background | 1.59:1 | 1.98:1 | Decorative only |

Light-theme About and Privacy pages were rendered at a 393px mobile viewport after the stylesheet extraction; neither page has horizontal overflow. Dark-theme, RTL, focus-order, and system high-contrast browser checks remain pending. See [WCAG contrast minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum) and [non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast).

### Typography

The UI uses a platform system sans-serif stack with Arabic-aware fallbacks. No external font is downloaded and no unbundled variable font is assumed to exist. Material typography receives this stack through the public theme API. Styles should use Angular Material's generated type roles directly; app-specific fluid sizes and emphasized weights are kept only where the product uses them: `--type-hero`, `--type-page-title`, `--type-profile-name`, `--type-dialog-title`, `--type-title-emphasized`, and `--type-headline-emphasized`.

Keep text scalable and content-driven. Use logical alignment and allow mixed Arabic/Latin strings to retain their natural direction. Verify at 200% zoom and with Arabic content during visual review.

### Shape, space, and elevation

Shape aliases `--r-xs` through `--r-xl-inc` form a compact/medium/large family. `--r-full` is reserved for controls whose existing interaction or meaning calls for a capsule. Angular Material controls receive explicit public override tokens; larger surfaces use larger corners than compact actions.

Spacing aliases `--sp-*`, `--page-pad-*`, `--section-gap`, and `--card-pad` keep responsive rhythm consistent. Use tonal containers before adding shadows. `--elevation-1` and `--elevation-2` are limited to overlays and floating surfaces.

### Motion

`--motion-fast`, `--motion-standard`, `--motion-spatial`, `--motion-effects`, and the easing variables describe local CSS transitions. The spring curve is a lightweight CSS approximation for small spatial feedback, not a browser-native Material spring implementation. Use Angular Material's own transitions for its controls. Avoid animating layout-heavy room content. Global reduced-motion rules remove non-essential movement and smooth scrolling.

## Angular Material component inventory

The installed Angular Material APIs are used first. Shared component styling lives in `src/styles/_material-overrides.scss`, using public `*-overrides` mixins. A component-specific Material variant may use those same mixins inside its owning component stylesheet. Avoid targeting private MDC selectors or using `::ng-deep`.

## Stylesheet architecture

Centralize design decisions without centralizing every component's CSS. The global Sass entry point imports these responsibilities in order:

| File | Responsibility |
| --- | --- |
| `src/styles/_theme.scss` | Angular Material theme configuration, brand palettes, and light/dark system roles |
| `src/styles/_tokens.scss` | App-only semantic aliases, spacing, shape, motion, and accessibility-mode adjustments; keep only tokens with consumers |
| `src/styles/_base.scss` | Document reset, global typography defaults, focus visibility, skip link, and shared Material icon sizing |
| `src/styles/_material-overrides.scss` | Shared Angular Material theme tokens through supported Sass override mixins |
| `src/styles/_component-overrides.scss` | Shared product variants for Material components, including overlay variants that render outside component view encapsulation |
| `src/styles/_app.scss` | App shell, shared overlays, and cross-feature layout rules that currently span component boundaries |
| `src/styles/_home.scss`, `_leaderboard.scss` | Shared page-level composition not yet owned by one feature component |
| Feature/component `*.scss` | Styling for a single component and its own responsive and interaction states |
| Public page `*.scss` | Route-specific About and Privacy styles, with repeated structure composed from `features/public/_public-page-shared.scss` |

`main.scss` is intentionally a short import manifest. It is not the design system itself. `_theme.scss` and `_tokens.scss` centralize configuration; `_material-overrides.scss` centralizes shared Material component tokens while `_component-overrides.scss` owns shared product variants. `_app.scss` remains a migration boundary for cross-feature UI, not a place to add new component-specific rules. When a stable component owns markup and responsive behavior, move its selectors and breakpoint rules into that component stylesheet. The in-room banner, rooms hero, rooms page grid, filters, skeletons, and recap banner, room cards, room page layout and toolbar, recap dialog, control dock, audience rail, stage, speaker tiles, stage reactions, discussion panel, pinned topic editor, comment item, reactions, corrections, engagement panel, engagement-dialog layout, preview, and search/options UI, quiz/two-truths choice UI, poll choices, hot-seat view, story card, and word card are scoped to their owning components; the queue and audio menu retain shared icon states, and About and Privacy route styles are lazy component styles. `_app.scss` remains large and still contains shared overlays and other legacy rules that need incremental ownership work. Do not treat this partial cleanup as eliminating that debt. Prefer this incremental ownership transfer over splitting `_app.scss` into several new global partials.

| Component family                                                      | Implementation                                                                                                                 |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Buttons, icon buttons, FABs                                           | Native Angular Material variants with token overrides; existing product classes provide layout and semantic variants           |
| Cards, chips, menus, dialogs, snackbars                               | Native Angular Material with surface, type, and shape overrides                                                                |
| Form fields, selects, tabs, toggles, checkboxes, radios, sliders      | Native Angular Material with public component overrides; validation and interaction behavior stay intact                       |
| Progress indicators, tooltips, toolbar, time picker                   | Native Angular Material with public token overrides where supported                                                            |
| Navigation shell, room stage, comment list, activity panel            | Existing product components built with Angular Material, CDK, and semantic HTML; application-specific structure remains custom |
| FAB menus, connected actions, flexible navigation, expressive loading | Use only where an existing flow benefits; compose with Material/CDK and CSS rather than adding a second UI library             |

Angular Material supplies accessible focus handling, keyboard behavior, and overlay mechanics for its components. Custom product UI must preserve semantic controls, visible focus, labels, and appropriate target sizes.

| App components | Material 3 Expressive treatment |
| -------------- | ------------------------------- |
| Shell, side rail, bottom bar, and global create action | Custom responsive navigation landmarks and selected indicators. Angular Material supplies icon buttons and the detached create action. |
| Discovery hero, room cards, language filters, and People results | Product layouts use shared tonal surfaces, type emphasis, and linked row shapes. Material supplies filters, menus, and primary actions. |
| Stage, speaker tiles, listeners, and room toolbar | Custom stage and audience layouts express live roles with color, shape, and labels. The audience rail keeps its scroll behavior and native button semantics. |
| Audio settings, raised hands, and invites | Material menu items carry device selection and queue actions. Pending status, full stage, and invite timers use distinct surfaces with matching text colors. |
| Comments, corrections, GIFs, mentions, and reactions | Existing composers and overlays share focus and color roles. Mention selection and corrections have dedicated tonal feedback. Existing media and reaction artwork is reused. |
| Games, round options, polls, packs, and standings | Material controls anchor existing game mechanics. Custom compositions supply the turn indicator, segmented story lines, puzzle tiles, and results layouts. |
| Room start, room edit, host transfer, moderation, and session notes | Native dialogs, form fields, radios, and buttons share theme tokens. Warnings use tonal notices and notes use a responsive summary grid. |
| Profiles, onboarding, accounts, preferences, and badges | Material form fields, toggles, and dialogs handle inputs and selection. Profile previews and earned badges use tonal groups. Avatar cropping remains a canvas with Material zoom controls. |
| Alerts, drawer, snackbars, banners, and loading | Existing surfaces use shared feedback colors, focus, and shape. Loading placeholders are component-scoped with motion-aware and high-contrast variants. |

## Route migration status

The following changes are in the code. Browser screenshots, responsive inspection, and assistive technology checks are pending.

| Route                                     | Updated UI                                                                                                               | Rendered review                                                                          |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `/`                                       | Editorial typography, filled primary action, and a compact tonal live room preview                                       | Check compact layouts, text scaling, and signed out recovery                             |
| `/rooms`                                  | High contrast hero, clear section heading, language filters, and visible empty and error states                          | Check filter overflow, large counts, and card density                                    |
| `/room/:id`                               | Tonal stage and audience rail, voice dock, composer, moderation menus, game studio, standings, and session notes | Check mobile keyboard, stage positions, listener rail, and long or bidirectional content |
| `/people`                                 | Unboxed search header, grouped result rows, and one profile target per row                                               | Check long names and handles at narrow widths                                            |
| `/notifications`                          | Grouped lists with tonal filters, empty states, and a Material progress bar in the drawer                                | Check unread badges, keyboard tab order, and drawer scrolling                            |
| `/profile`                                | Tonal profile header, preview and badges, grouped languages, responsive onboarding, and clearer save actions         | Check keyboard behavior, editing errors, and text scaling                                |
| `/profile/account`                        | Shared page heading, Material invite preferences, grouped settings, and a distinct delete account section                                             | Check preferences, confirmation, and disclosure at narrow widths                         |
| `/about`                                  | Short step cards with leading icons and clear primary action                                                             | Check card composition at compact and wide widths                                        |
| `/privacy`                                | Tonal jump index, section emphasis, and consistent reading layout                                                        | Check hash navigation, zoom, and long text                                               |
| `/rooms/:id`, `/room` and `/profile/edit` | Existing redirects lead to the updated destination layouts                                                               | Check redirect and room resume                                                           |
| Unknown route                             | Direct recovery action and skip link in the public shell                                                                 | Check 404 recovery and tab order                                                         |

The mobile navigation uses one labelled landmark for its four links, with a separate Material action button beside it. The room action dock uses a group so its independently tabbable controls follow normal keyboard behavior. People and Alerts share the outer corner treatment for grouped rows. The country and language picker uses the same tonal selected treatment while retaining its dialog focus behavior.

## Room engagement

The game studio uses Material toggles and form fields. Game and pack choices use pressed buttons with a check mark and a tonal surface. Pack descriptions retain their own language and text direction, and the English question count stays left-to-right.

Live cards give timing and round progress their own row. Quiz and Two Truths selections use a check mark, revealed answers are labelled, and Word Clue keeps its individual letter tiles. The game controls in chat use the same paired colors as the full card. Standings uses wrapping tabs, a secondary first-place treatment, and grouped ranks that keep player names readable.

The source contrast check covers the primary, secondary, tertiary, and error color pairs in light and dark. The lowest tested text-pair ratio is 5.23:1. Rendered contrast and mobile interaction checks remain pending.

## Rollback and baseline review

Use the local `pre-expressive` tag to open the original UI in a separate checkout while keeping your current changes:

```sh
git worktree add --detach ../sadafm-pre-expressive pre-expressive
```

## Official references

- [Material 3 design system](https://m3.material.io/)
- [Material 3 Expressive overview](https://m3.material.io/blog/building-with-m3-expressive)
- [Material 3 motion](https://m3.material.io/styles/motion)
- [Material 3 typography](https://m3.material.io/styles/typography/overview/)
- [Angular Material theming](https://material.angular.dev/guide/theming)
- [Angular Material component theming](https://material.angular.dev/guide/theming-your-components)
- [Material Color Utilities](https://github.com/material-foundation/material-color-utilities)
- [Angular accessibility guidance](https://angular.dev/best-practices/a11y)

Material's current typography guidance identifies Expressive typography as unavailable on the web. Material's current motion guidance describes the web as compatible with Compose spring specifications, while Angular Material does not supply a full Expressive motion system. SadaFM therefore uses accessible web typography and a restrained CSS approximation rather than presenting these adaptations as native framework support.
