# ADR: Ionic scope for the Capacitor app

## Decision

Use Ionic Angular 9 as a native-only shell around the existing Angular application. Keep Angular Router's `RouterOutlet`; do not use `ion-router-outlet`, Ionic page caching, Ionic page transitions, or Ionic replacements for existing Material controls. The native build wraps the same routed app in `ion-app`, configures Ionic in Material mode, and loads Ionic core CSS plus a token bridge only in the native build.

Ionic Angular 9 supports Angular 18 through 22. Its standalone integration uses `provideIonicAngular` and standalone imports from `@ionic/angular` ([Ionic Angular support](https://ionicframework.com/docs/reference/support), [standalone build options](https://ionicframework.com/docs/angular/build-options)).

## Route spike and options

The current route tree uses Angular's `RouterOutlet` and lazy routes. The authenticated main layout is a routed parent, and the room route owns LiveKit/session cleanup. `MainLayout` leaves an active room during destruction. This makes page destruction timing observable behavior for room sessions.

| Concern | Option A: Angular outlet, Ionic shell only | Option B: Ionic router outlet |
| --- | --- | --- |
| Material styling | Keeps the current Material surface and layout; Ionic CSS is native-only | Adds Ionic page and transition behavior beside Material layout rules |
| Room lifecycle | Preserves current Angular creation/destruction behavior | Keeps prior pages hidden in the DOM; `ngOnDestroy` may not run on navigation |
| Back navigation | One small Capacitor back handler closes Material overlays, navigates history, then exits at the root | Ionic outlet handles its stack, but route reuse and room teardown need a migration |
| Bundle | Ionic core and Angular integration are native-build-only | Ionic navigation and route strategy would be added to the main app flow |
| Change size | Native root/config/styles plus a back handler | Outlet, route strategy, lifecycle handling, transitions, and regression work |

Option A meets the mobile-shell needs while preserving the room lifecycle contract. Ionic's outlet deliberately retains hidden pages and does not call `ngOnDestroy` until a page is popped, which can retain subscriptions and audio resources ([Ionic page lifecycle](https://ionicframework.com/docs/angular/lifecycle)).

## Component ownership

| Responsibility | Owner | Current/native behavior |
| --- | --- | --- |
| Buttons, inputs, selectors, forms, cards, chips, lists, tabs, menus, dialogs, sheets, snack bars | Angular Material and existing app components | No substitutions |
| Route activation and page lifetime | Angular Router | Existing `RouterOutlet` in both builds |
| Native application shell | Ionic | `ion-app` in the native entry only |
| Scrolling and page layout | Existing Angular layout and CSS | No `ion-content`, `ion-header`, or `ion-footer` added |
| Pull to refresh | Existing feature implementation | No Ionic refresher added |
| Native safe-area variables | Existing app safe-area CSS; Ionic aliases the same `env(safe-area-inset-*)` values | No second padding layer |
| Keyboard viewport behavior | Existing `visualViewport` handling plus Capacitor Keyboard's native resize mode | Needs device QA for room chat, grammar corrections, and search |
| Status bar and splash screen | Capacitor plugins | Status bar text follows the theme signal; splash hides after Angular's first render |
| Android hardware back | Capacitor App plugin through the native boundary | Closes Material dialog/sheet, navigates back, exits at the root |

## Theme and platform boundaries

The native build imports only Ionic `core.css` and `ionic-theme.scss`. The bridge maps Ionic surface, text, semantic color, font, and safe-area variables to existing Material system tokens and CSS environment values. It does not import Ionic typography, utility CSS, or the Ionic dark palette. The web build continues to use its existing stylesheets.

Capacitor plugins are dynamically imported only in `src/app/core/native/platform.ts`. The browser entry does not import the native runtime or Ionic shell.

## Device verification limits

The build machine has no Android SDK or Xcode. The selected Keyboard `native` resize mode follows Capacitor's default and leaves the app's current `visualViewport` handling in place; it has not been validated on device. Status-bar edge-to-edge behavior varies by OS version, so notch, keyboard, and status-bar insets still need real-device checks. See the manual QA list in `docs/native.md`.
