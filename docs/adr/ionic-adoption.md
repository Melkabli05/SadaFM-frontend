# ADR: Ionic adoption for the Capacitor app

## Decision

Use Ionic Angular 9 as the native app shell and navigation layer, with Capacitor 8. The native entry uses `ion-app` and `ion-router-outlet` with `IonicRouteStrategy`; the web/PWA entry keeps Angular's standard `RouterOutlet` and existing shell. Native route configuration replaces the shared main layout and wraps the rooms and notifications pages in Ionic scrolling and refresh controls. This keeps public URLs and API behavior the same while isolating Ionic page retention to the native build.

Ionic 9 standalone components are imported from `@ionic/angular`. Ionic is configured in Material mode and themed from the app's Material system tokens. Angular Material remains available for screens and controls outside this migration scope.

## Navigation and lifecycle

`IonicRouteStrategy` retains navigated native pages. The authenticated main layout is replaced only in `app.native.routes.ts`; feature route paths and guards are inherited from the web route table. Rooms and notifications have native-only wrapper routes, so web routing and layouts remain unchanged.

| Page/state         | Native lifecycle rule                                                                                                                                                                                                              |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rooms              | Wrapper forwards Ionic enter/leave to `RoomsPage`; the rotating hero timer stops while hidden. Pull-to-refresh completes from the existing room feed callback.                                                                     |
| Notifications      | Inbox active state follows Ionic enter/leave; pull-to-refresh awaits both existing resource reloads.                                                                                                                               |
| Room               | The root room facade/audio session remains alive. The page detaches `visualViewport` keyboard listeners and hides page-only effects when it leaves, then rebinds on entry. Device audio interruption behavior is still unverified. |
| Home               | Scene/greeting timers stop when the cached page leaves and resume on entry.                                                                                                                                                        |
| Other cached pages | No page-specific pause hook has been added yet; audit polling, timers, and listeners before expanding Ionic navigation to those screens.                                                                                           |

Route guards and route parameters remain Angular Router-owned. Ionic's outlet does not change the route URLs. The user-facing auth flow remains on the existing route tree with native callbacks handled by the Capacitor auth boundary.

## Ionic global configuration

| Setting              | Choice     | Reason                                                                            |
| -------------------- | ---------- | --------------------------------------------------------------------------------- |
| `mode`               | `md`       | Keeps Ionic components aligned with the SadaFM design system on both platforms.   |
| `animated`           | `true`     | Enables native route and overlay transitions; check motion preferences on device. |
| `rippleEffect`       | `false`    | Avoids adding a second interaction treatment over existing tokens.                |
| `swipeBackEnabled`   | `true`     | Enables expected native back-swipe navigation.                                    |
| `hardwareBackButton` | `true`     | Lets Ionic order overlay dismissal, navigation, and root exit.                    |
| `statusTap`          | `true`     | Preserves the platform convention of tapping the status bar to scroll to the top. |
| `scrollAssist`       | `true`     | Lets Ionic help keep native form controls visible above the keyboard.             |
| `inputBlurring`      | `false`    | Prevents navigation taps from unexpectedly dismissing an active input.            |
| `toastDuration`      | `2800`     | Keeps transient feedback brief; callers can override it for action toasts.        |
| `tabButtonLayout`    | `icon-top` | Preserves the existing mobile navigation hierarchy.                               |

## Component ownership and migration ledger

| Screen or area                                  | Material still used                                                                    | Ionic work in this phase                                                                                                                                 |
| ----------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App shell/navigation                            | Existing Sidebar and Material icons                                                    | `ion-split-pane`, `ion-menu`, `ion-tabs`, `ion-tab-bar`, and `ion-router-outlet` in native entry.                                                        |
| Rooms discovery                                 | Room cards, buttons, icons, recap dialog                                               | Native `ion-content` and `ion-refresher`; room feed remains the same store/API.                                                                          |
| Room session                                    | Existing room controls, menus, dialogs, game panels, and accessibility behavior        | Ionic route lifecycle and native page outlet; LiveKit session remains in its root store/facade. Room chat scrolling and room overlays remain to migrate. |
| Notifications                                   | Inbox rows, cards, buttons, filter controls, dividers, and tooltips                    | Native `ion-content`/`ion-refresher`; inbox resources and stream remain in NotificationsStore.                                                           |
| Home                                            | Existing cards, buttons, icons, and room-launch dialog                                 | Ionic page lifecycle pauses its timers.                                                                                                                  |
| People                                          | Existing cards, buttons, icons, profile dialogs                                        | No screen-level Ionic control replacement yet.                                                                                                           |
| Profile/onboarding                              | Material form fields, inputs, selectors, buttons, validation, and confirmation dialogs | No form replacement; preserve the tested Material forms pending a separate Signal Forms spike.                                                           |
| Public, settings, and remaining feature screens | Existing screen-specific Material controls and dialogs                                 | Not migrated in this scope.                                                                                                                              |
| Feedback                                        | Browser `MatSnackBar`                                                                  | Native-only `ion-toast` via a dynamic import; browser snackbar is unchanged.                                                                             |

### Material burn-down order

1. Room engagement, leaderboard, and room-end overlays; migrate as Ionic modals with explicit dismissal and focus checks.
2. Rooms and notification menus/confirmation overlays, then native paging/infinite-scroll where endpoint paging supports it.
3. Profile and onboarding forms only after a focused Signal Forms compatibility spike with Ionic inputs/selects/toggles.
4. People, home, public pages, and low-traffic dialogs in isolated screen commits.

The current scope ends after native shell, feedback, and list refresh behavior. Material remains installed and is intentionally still used where a screen has not been migrated; there is no mixed replacement of Material with Ionic within the same migrated interaction.

## Overlay and back handling

Native transient messages use `ToastController`; browser messages retain `MatSnackBar`. The native app uses Ionic `Platform.backButton` priorities: first dismiss an open Material dialog or sheet, then let Ionic's outlet handle navigation, then exit at the root. Menus are Ionic menus in the native shell. Feature dialogs and bottom sheets remain Material in this phase and are listed in the burn-down plan; full Ionic modal migration is not complete.

Ionic overlay implementations should use `ion-modal`/`ion-alert`/`ion-action-sheet` and their built-in focus, dismissal, and hardware-back behavior. Preserve unsaved-change guards with `canDismiss`; do not wrap an Ionic overlay around a Material dialog.

## Theme and web boundary

Only the native Angular configuration imports Ionic core/structure CSS and `ionic-theme.scss`; the web configuration retains its existing theme. Ionic surface, text, controls, menu, tab, and toast variables map to Material system tokens. The class-based dark palette is toggled by `ThemeService`; explicit app token aliases take precedence. Safe-area insets use Ionic's variables and the app's existing layout tokens; device verification is required to rule out duplicate padding.

The browser entry does not import the native runtime or native shell. Native-only routes, toast code, and Capacitor plugin calls are behind the native entry or dynamic imports. Keep web build-size comparison as a regression check.

## Forms decision

This phase does not replace Angular Material forms. The project has substantial Material form and validation behavior. A later focused spike must verify Angular Signal Forms with Ionic `ion-input`, `ion-textarea`, `ion-select`, and `ion-toggle` before migrating profile or onboarding controls. No third-party forms kit is approved.

## Unverified items

No Android SDK, Xcode, emulator, or physical device is available in this workspace. Native safe areas, route animation, menu behavior, swipe-back, keyboard scroll assistance, focus restoration, high contrast, and LiveKit audio through cached page navigation require device QA. The native UI has not been screenshot-compared on a device.
