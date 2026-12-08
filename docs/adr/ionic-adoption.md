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
| Rooms discovery                                 | Room cards, buttons, icons, recap dialog content                                       | Native `ion-content` and `ion-refresher`; dialogs open as Ionic modals; room feed remains the same store/API.                                            |
| Room session                                    | Existing room controls, game panels, and dialog content components                    | Native route uses `ion-content` with outer scrolling disabled so the room's existing chat scroll controller remains the sole scroll owner. Room and engagement actions use Ionic popovers; room create/edit and engagement setup fields use Ionic controls. LiveKit remains in its root store/facade. |
| Notifications                                   | Inbox rows, cards, buttons, filter controls, dividers, and tooltips                    | Native `ion-content`, `ion-refresher`, and cursor-backed `ion-infinite-scroll`; inbox resources and stream remain in NotificationsStore.               |
| Home                                            | Existing cards, buttons, and room-launch dialog content                                 | Ionic page lifecycle pauses its timers; dialogs open as Ionic modals.                                                                                    |
| People                                          | Existing cards, buttons, icons, and profile dialog content                              | Native people and connection search uses `ion-searchbar`; connection tabs use `ion-segment`; row action menus use Ionic popovers.                       |
| Profile/onboarding                              | Material validation and browser form controls                                         | Native onboarding and identity, bio, account, preference, gender, language, country, and avatar-crop controls use Ionic inputs, toggles, segments, datetime, selects, range, buttons, and the searchable Ionic picker; web keeps Material controls. |
| Public, settings, and remaining feature screens | Existing screen-specific Material controls and dialog content                           | Shared dialogs open as Ionic modals; adapted profile and room forms render Ionic controls on native. Other screens remain on their current controls.   |
| Feedback                                        | Browser `MatSnackBar`                                                                  | Native-only `ion-toast` via a dynamic import; browser snackbar is unchanged.                                                                             |

### Material burn-down order

1. Room engagement, leaderboard, room-end, profile, confirmation, and picker dialogs use Ionic modals with dismiss, focus, back, and reduced-motion handling.
2. Notifications use native cursor-backed infinite scroll. Native shell menus and room/people action menus use Ionic menus or popovers; web keeps Material menus.
3. Keep Angular Signal Forms validation and submission state; native Ionic input events update the same models while browser builds retain Material fields. Continue checking value, touched, error, and keyboard behavior on device.
4. Review the remaining feature-specific controls and dialogs one screen at a time.

The Phase 4 overlay, scrolling, notification paging, and action-menu work is implemented for shared dialogs, native notifications, room scroll ownership, and native room/people/engagement menus. Adapted room, profile, and engagement forms render Ionic controls in native builds while web keeps Material controls. Device verification is still required.

## Overlay and back handling

Transient messages use `ToastController` on native and `MatSnackBar` on web. Shared callers open dialogs through `AppDialogService`: web delegates to `MatDialog`, while native uses `ModalController` and an Ionic modal host. The host renders the existing dialog content component directly inside `ion-modal`; it does not open or nest a Material overlay. Adapted native fields use Ionic controls; remaining content retains its existing Material form controls and `mat-dialog-*` layout directives. `MAT_DIALOG_DATA` and the small `MatDialogRef.close()` contract are bridged so shared dialog behavior stays intact.

Native modals use Ionic's focus trap, Escape/backdrop dismissal, focus restoration, and Android back integration. Dialog labels/descriptions and reduced-motion settings are forwarded. `disableClose` blocks gesture/backdrop dismissal but permits an explicit dialog action to close. Mobile dialogs marked as sheets use Ionic breakpoints and a handle. The global Android back priority dismisses the active app modal before route navigation and root exit.

Feature action menus keep their Material triggers for browser builds. On native builds, the shared action-menu trigger presents Ionic popovers with grouped actions, disabled states, and destructive styling. The shell's primary navigation and notification drawer use Ionic menus.

The room's `RoomChatScrollController` owns the inner chat viewport, including unread-message state, thread-anchor compensation, media-load adjustment, and smooth scrolling as the keyboard changes available height. The native route wraps the room in an Ionic page container with outer scrolling disabled, avoiding a competing scroll owner. Device QA must verify chat composer visibility and scroll behavior.

## Theme and web boundary

Only the native Angular configuration imports Ionic core/structure CSS and `ionic-theme.scss`; the web configuration retains its existing theme. Ionic surface, text, controls, menu, tab, and toast variables map to Material system tokens. The class-based dark palette is toggled by `ThemeService`; explicit app token aliases take precedence. Safe-area insets use Ionic's variables and the app's existing layout tokens; device verification is required to rule out duplicate padding.

The browser entry does not import the native runtime or native shell. Native-only routes, toast code, and Capacitor plugin calls are behind the native entry or dynamic imports. Keep web build-size comparison as a regression check.

## Forms decision

Angular Signal Forms remain the source of validation and submission state. Native room setup/edit, onboarding identity/bio, account confirmation, and engagement poll/mic/game fields use Ionic input events to update the same models; language/country choices use Ionic selectors and the searchable picker. Preferences use Ionic toggles, checkboxes, segments, and time selection. Browser builds retain Material fields and validation. No third-party forms kit is approved.

## Unverified items

No Android SDK, Xcode, emulator, or physical device is available in this workspace. Native safe areas, route animation, menu behavior, swipe-back, keyboard scroll assistance, focus restoration, high contrast, and LiveKit audio through cached page navigation require device QA. The native UI has not been screenshot-compared on a device.
