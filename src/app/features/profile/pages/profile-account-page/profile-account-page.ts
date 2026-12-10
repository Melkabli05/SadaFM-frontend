import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { PreferencesStore } from '../../../../core/preferences/preferences.store';
import { ToastNotifier } from '../../../../core/services/toast-notifier';
import { PushNotificationsService } from '../../../notifications/data-access/push-notifications.service';
import { ProfileStore } from '../../store/profile.store';
import { DeleteAccountDialog } from '../../ui/delete-account-dialog/delete-account-dialog';
import { ProfileAccount } from '../../ui/profile-account/profile-account';
import { ProfilePreferences } from '../../ui/profile-preferences/profile-preferences';

const SETTINGS_CATEGORIES = [
  { id: 'appearance', title: 'Appearance', summary: 'Theme and display', icon: 'palette' },
  {
    id: 'notifications',
    title: 'Notifications',
    summary: 'Alerts and quiet hours',
    icon: 'notifications',
  },
  { id: 'voice', title: 'Voice rooms', summary: 'Room sounds, vibration and screen', icon: 'mic' },
  {
    id: 'privacy',
    title: 'Privacy & safety',
    summary: 'Visibility, invitations and blocked people',
    icon: 'shield',
  },
  {
    id: 'activities',
    title: 'Activities',
    summary: 'Personalized game suggestions',
    icon: 'sports_esports',
  },
  { id: 'account', title: 'Account', summary: 'Email and account management', icon: 'person' },
] as const;

type SettingsCategory = (typeof SETTINGS_CATEGORIES)[number]['id'];
type AccountCategory = Extract<SettingsCategory, 'appearance' | 'voice' | 'account'>;
type PreferencesCategory = 'notifications' | 'voice' | 'privacy' | 'activities';

function parseSettingsCategory(value: string | null): SettingsCategory | null {
  return SETTINGS_CATEGORIES.find((category) => category.id === value)?.id ?? null;
}

@Component({
  selector: 'app-profile-account-page',
  imports: [MatButtonModule, MatIconModule, RouterLink, ProfileAccount, ProfilePreferences],
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .settings-page {
      display: grid;
      gap: var(--sp-m);
      inline-size: 100%;
      max-inline-size: 76rem;
      margin-inline: auto;
    }

    .settings-page-head {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: var(--sp-s);
    }

    .settings-page-head a,
    .settings-nav a,
    .settings-mobile-index a,
    .settings-category-head a {
      min-block-size: var(--touch-min);
    }

    .settings-page-head h1,
    .settings-category-head h2 {
      margin: 0;
    }

    .settings-layout {
      display: grid;
      grid-template-columns: minmax(13rem, 0.32fr) minmax(0, 1fr);
      align-items: start;
      gap: var(--sp-m);
      padding: var(--card-pad);
      border-radius: var(--r-xl-inc);
      background: var(--mat-sys-surface-container-low);
    }

    .settings-nav,
    .settings-mobile-index {
      display: grid;
      gap: var(--sp-xs);
      min-width: 0;
      padding: var(--sp-s);
      border-radius: var(--r-xl);
      background: var(--mat-sys-surface);
    }

    .settings-nav a,
    .settings-mobile-index a {
      display: grid;
      grid-template-columns: 2.5rem minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--sp-m);
      padding-inline: var(--sp-s);
      min-block-size: 4rem;
      border-radius: var(--r-l);
      background: var(--mat-sys-surface);
      color: var(--mat-sys-on-surface);
      text-decoration: none;
    }

    .settings-nav a:hover,
    .settings-mobile-index a:hover {
      background: var(--mat-sys-surface-container-low);
    }

    .settings-nav a[aria-current='page'] {
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
      font-weight: var(--mat-sys-title-small-weight);
    }

    .settings-icon {
      display: grid;
      place-items: center;
      inline-size: 2.5rem;
      block-size: 2.5rem;
      border-radius: var(--r-m);
      background: var(--mat-sys-surface);
      color: var(--mat-sys-on-surface-variant);
    }

    .settings-icon.category-appearance {
      background: var(--activity-truths-container);
      color: var(--activity-truths-on-container);
    }

    .settings-icon.category-notifications {
      background: var(--activity-hot-seat-container);
      color: var(--activity-hot-seat-on-container);
    }

    .settings-icon.category-voice {
      background: var(--activity-quiz-container);
      color: var(--activity-quiz-on-container);
    }

    .settings-icon.category-privacy {
      background: var(--activity-word-container);
      color: var(--activity-word-on-container);
    }

    .settings-icon.category-activities {
      background: var(--activity-poll-container);
      color: var(--activity-poll-on-container);
    }

    .settings-icon.category-account {
      background: var(--activity-story-container);
      color: var(--activity-story-on-container);
    }

    .settings-brand {
      display: none;
      margin: var(--sp-s) 0 0;
      color: var(--mat-sys-on-surface-variant);
      text-align: center;
    }

    .settings-copy {
      display: grid;
      gap: 2px;
      min-width: 0;
    }

    .settings-copy strong {
      font-size: var(--mat-sys-title-medium-size);
      line-height: var(--mat-sys-title-medium-line-height);
      font-weight: var(--mat-sys-title-small-weight);
    }

    .settings-copy span {
      color: var(--mat-sys-on-surface-variant);
      font-size: var(--mat-sys-body-medium-size);
      line-height: var(--mat-sys-body-medium-line-height);
    }

    .settings-nav a[aria-current='page'] .settings-copy span {
      color: var(--mat-sys-on-primary-container);
    }

    .settings-nav a:focus-visible,
    .settings-mobile-index a:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }

    :host-context([dir='rtl']) .settings-page-head a mat-icon,
    :host-context([dir='rtl']) .settings-nav a > mat-icon,
    :host-context([dir='rtl']) .settings-mobile-index a > mat-icon,
    :host-context([dir='rtl']) .settings-category-head a mat-icon {
      transform: scaleX(-1);
    }

    .settings-content {
      display: grid;
      gap: var(--sp-m);
      min-width: 0;
    }

    [hidden] {
      display: none !important;
    }

    .settings-category-head {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: var(--sp-m);
      min-height: var(--touch-min);
    }

    .settings-category-head a {
      display: none;
    }

    .settings-mobile-index {
      display: none;
    }

    @media (max-width: 55.99rem) {
      .settings-page.is-mobile-detail .settings-page-head {
        display: none;
      }

      .settings-layout {
        grid-template-columns: minmax(0, 1fr);
      }

      .settings-page.is-mobile-detail .settings-layout {
        gap: 0;
        padding: 0;
        border-radius: 0;
        background: transparent;
      }

      .settings-nav {
        display: none;
      }

      .settings-mobile-index {
        display: grid;
      }

      .settings-mobile-index a {
        grid-template-columns: 3.5rem minmax(0, 1fr) auto;
        gap: var(--sp-s);
        min-block-size: 4.5rem;
      }

      .settings-icon {
        inline-size: 3.5rem;
        block-size: 3.5rem;
      }

      .settings-brand {
        display: block;
      }

      .settings-category-head a {
        display: inline-flex;
      }

      .settings-page.is-mobile-detail .settings-mobile-index {
        display: none;
      }

      .settings-page.is-mobile-index .settings-content {
        display: none;
      }
    }
  `,
  template: `
    <div class="view view-profile">
      <div class="profile-wrap">
        <div
          class="settings-page"
          [class.is-mobile-index]="mobileIndex()"
          [class.is-mobile-detail]="isMobile() && !mobileIndex()"
        >
          <header class="settings-page-head">
            <a matButton="text" routerLink="/profile" id="accountBackLink">
              <mat-icon aria-hidden="true">arrow_back</mat-icon>
              <span>Profile</span>
            </a>
            <h1 class="page-heading">Settings</h1>
          </header>

          <div class="settings-layout">
            <nav class="settings-nav" aria-label="Settings categories">
              @for (item of categories; track item.id) {
                <a
                  [routerLink]="['/profile', 'account', item.id]"
                  [attr.aria-current]="selectedCategory().id === item.id ? 'page' : null"
                >
                  <span [class]="'settings-icon category-' + item.id"
                    ><mat-icon aria-hidden="true">{{ item.icon }}</mat-icon></span
                  >
                  <span class="settings-copy">
                    <strong>{{ item.title }}</strong>
                    <span>{{ item.summary }}</span>
                  </span>
                  <mat-icon aria-hidden="true">chevron_right</mat-icon>
                </a>
              }
            </nav>

            <nav class="settings-mobile-index" aria-label="Settings categories">
              @for (item of categories; track item.id) {
                <a [routerLink]="['/profile', 'account', item.id]">
                  <span [class]="'settings-icon category-' + item.id"
                    ><mat-icon aria-hidden="true">{{ item.icon }}</mat-icon></span
                  >
                  <span class="settings-copy">
                    <strong>{{ item.title }}</strong>
                    <span>{{ item.summary }}</span>
                  </span>
                  <mat-icon aria-hidden="true">chevron_right</mat-icon>
                </a>
              }
              <p class="settings-brand">SadaFM</p>
            </nav>

            <main
              class="settings-content"
              [hidden]="mobileIndex()"
              aria-labelledby="settingsCategoryTitle"
            >
              <header class="settings-category-head">
                <a
                  matButton="text"
                  routerLink="/profile/account"
                  aria-label="Back to settings categories"
                >
                  <mat-icon aria-hidden="true">arrow_back</mat-icon>
                  <span>Settings</span>
                </a>
                <h2 class="page-heading" id="settingsCategoryTitle">
                  {{ selectedCategory().title }}
                </h2>
              </header>

              <div [hidden]="accountCategory() === null">
                <app-profile-account
                  [category]="accountCategory() ?? 'account'"
                  [authEmail]="store.authEmail()"
                  [themePreference]="store.themePreference()"
                  [canInstall]="store.canInstall()"
                  [showIosInstallHint]="store.isIosInstallable()"
                  [keepScreenOn]="store.keepScreenOn()"
                  [wakeLockSupported]="store.wakeLockSupported"
                  [deleting]="store.deletingAccount()"
                  (themePreferenceChange)="store.setThemePreference($event)"
                  (keepScreenOnChange)="store.setKeepScreenOn($event)"
                  (installClicked)="store.promptInstall()"
                  (signOutClicked)="store.signOut()"
                  (deleteClicked)="openDeleteDialog()"
                />
              </div>

              <div [hidden]="preferencesCategory() === null">
                <app-profile-preferences
                  [category]="preferencesCategory() ?? 'notifications'"
                  [preferences]="preferences.preferences()"
                  [preferencesOnline]="preferences.online()"
                  [preferencesError]="!!preferences.error()"
                  [pushCapability]="push.capability()"
                  [pushEnabled]="push.isSubscribed()"
                  [pushBusy]="push.subscribing()"
                  (preferencesChange)="preferences.update($event)"
                  (preferencesRetry)="preferences.reload()"
                  (pushToggle)="onPushToggle($event)"
                  (blockedAccountsClicked)="store.openConnectionsDialog('blocks')"
                />
              </div>
            </main>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ProfileAccountPage {
  readonly preferences = inject(PreferencesStore);
  readonly store = inject(ProfileStore);
  readonly push = inject(PushNotificationsService);
  readonly categories = SETTINGS_CATEGORIES;
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastNotifier, { optional: true });
  private readonly dialog = inject(MatDialog);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly section = toSignal(
    this.route.paramMap.pipe(map((params) => parseSettingsCategory(params.get('section')))),
    { initialValue: parseSettingsCategory(this.route.snapshot.paramMap.get('section')) },
  );

  readonly isMobile = toSignal(
    this.breakpoints.observe(['(max-width: 55.99rem)']).pipe(map((state) => state.matches)),
    { initialValue: false },
  );

  readonly selectedCategory = computed(
    () => SETTINGS_CATEGORIES.find(({ id }) => id === this.section()) ?? SETTINGS_CATEGORIES[0],
  );
  readonly mobileIndex = computed(() => this.isMobile() && this.section() === null);
  readonly accountCategory = computed<AccountCategory | null>(() => {
    const category = this.selectedCategory().id;
    return category === 'appearance' || category === 'voice' || category === 'account'
      ? category
      : null;
  });
  readonly preferencesCategory = computed<PreferencesCategory | null>(() => {
    const category = this.selectedCategory().id;
    return category === 'notifications' ||
      category === 'voice' ||
      category === 'privacy' ||
      category === 'activities'
      ? category
      : null;
  });

  onPushToggle(enabled: boolean): void {
    if (enabled) {
      this.push.requestAndSubscribe((ok) => {
        if (ok) {
          this.toast?.show('Push alerts enabled on this browser.');
          return;
        }
        const capability = this.push.capability();
        if (capability === 'denied') {
          this.toast?.show('Notifications are blocked in your browser settings.');
        } else if (capability === 'unsupported') {
          this.toast?.show('Push notifications are not available on this browser.');
        } else {
          this.toast?.show("Couldn't turn on push alerts right now. Try again.");
        }
      });
      return;
    }

    void this.push.disablePush().then((ok) => {
      if (ok) {
        this.toast?.show('Push alerts paused on this browser.');
      } else {
        this.toast?.show("Couldn't pause push alerts right now.");
      }
    });
  }

  openDeleteDialog(): void {
    const ref = this.dialog.open<DeleteAccountDialog, void, boolean>(DeleteAccountDialog, {
      width: '440px',
      maxWidth: 'calc(100vw - 24px)',
    });

    ref.afterClosed().subscribe((confirmed) => {
      if (confirmed) this.store.deleteAccount();
    });
  }
}
