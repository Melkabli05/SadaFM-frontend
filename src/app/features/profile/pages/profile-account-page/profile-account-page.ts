import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { MatRippleModule } from '@angular/material/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { PreferencesStore } from '../../../../core/preferences/preferences.store';
import { PageHeader } from '../../../../shared/ui/page-header/page-header';
import { ToastNotifier } from '../../../../core/services/toast-notifier';
import { PushNotificationsService } from '../../../notifications/data-access/push-notifications.service';
import { ProfileStore } from '../../store/profile.store';
import { DeleteAccountDialog } from '../../ui/delete-account-dialog/delete-account-dialog';
import { ProfileAccount } from '../../ui/profile-account/profile-account';
import { ProfilePreferences } from '../../ui/profile-preferences/profile-preferences';

const SETTINGS_CATEGORIES = [
  { id: 'appearance', title: 'Appearance', summary: 'Light, Dark or System', icon: 'palette' },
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
    summary: 'Messages, room invites and blocked people',
    icon: 'shield',
  },
  {
    id: 'activities',
    title: 'Activities',
    summary: 'Personalized game suggestions',
    icon: 'sports_esports',
  },
  { id: 'account', title: 'Account', summary: 'Email, sign-out and deletion', icon: 'person' },
] as const;

const SETTINGS_GROUPS = [
  {
    title: 'Experience',
    items: [
      SETTINGS_CATEGORIES[0],
      SETTINGS_CATEGORIES[1],
      SETTINGS_CATEGORIES[2],
      SETTINGS_CATEGORIES[4],
    ],
  },
  { title: 'Your account', items: [SETTINGS_CATEGORIES[3], SETTINGS_CATEGORIES[5]] },
];

type SettingsCategory = (typeof SETTINGS_CATEGORIES)[number]['id'];
type AccountCategory = Extract<SettingsCategory, 'appearance' | 'voice' | 'account'>;
type PreferencesCategory = 'notifications' | 'voice' | 'privacy' | 'activities';

function parseSettingsCategory(value: string | null): SettingsCategory | null {
  return SETTINGS_CATEGORIES.find((category) => category.id === value)?.id ?? null;
}

@Component({
  selector: 'app-profile-account-page',
  imports: [
    MatRippleModule,
    MatIconModule,
    RouterLink,
    PageHeader,
    ProfileAccount,
    ProfilePreferences,
  ],
  styleUrl: './profile-account-page.scss',
  template: `
    <div class="view view-profile">
      <div class="profile-wrap">
        <div
          class="settings-page"
          [class.is-mobile-index]="mobileIndex()"
          [class.is-mobile-detail]="isMobile() && !mobileIndex()"
        >
          <app-page-header
            class="settings-page-head"
            title="Settings"
            [showBack]="true"
            backLabel="Profile"
            backId="accountBackLink"
            (back)="backToProfile()"
          />

          <div class="settings-layout">
            <nav class="settings-nav" aria-label="Settings categories">
              @for (group of groups; track group.title) {
                <div class="settings-group">
                  <p class="settings-group-label">{{ group.title }}</p>
                  <div class="segmented-list">
                    @for (item of group.items; track item.id) {
                      <a
                        matRipple
                        [routerLink]="['/profile', 'account', item.id]"
                        [attr.aria-current]="
                          !mobileIndex() && selectedCategory().id === item.id ? 'page' : null
                        "
                      >
                        <span [class]="'settings-icon category-' + item.id">
                          <mat-icon aria-hidden="true">{{ item.icon }}</mat-icon>
                        </span>
                        <span class="settings-copy">
                          <strong>{{ item.title }}</strong>
                          <span>{{ item.summary }}</span>
                        </span>
                        <mat-icon class="rtl-flip-icon" aria-hidden="true">chevron_right</mat-icon>
                      </a>
                    }
                  </div>
                </div>
              }
            </nav>

            <section
              class="settings-content"
              [hidden]="mobileIndex()"
              aria-labelledby="settingsCategoryTitle"
            >
              <app-page-header
                class="settings-category-head"
                [title]="selectedCategory().title"
                titleId="settingsCategoryTitle"
                [headingLevel]="2"
                [showBack]="true"
                [subtitle]="selectedCategory().summary"
                backAriaLabel="Back to Settings"
                (back)="backToSettings()"
              />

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
                  [messagingPolicySaving]="preferences.messagingPolicySaving()"
                  [readReceiptsAvailable]="preferences.readReceiptsAvailable()"
                  [readReceiptSaving]="preferences.readReceiptSaving()"
                  [readReceiptSharingConfirmed]="preferences.readReceiptSharingConfirmed()"
                  [pushCapability]="push.capability()"
                  [pushEnabled]="push.isSubscribed()"
                  [pushBusy]="push.subscribing()"
                  (preferencesChange)="preferences.update($event)"
                  (messagingPolicyChange)="preferences.setMessagingPolicy($event)"
                  (preferencesRetry)="preferences.reload()"
                  (pushToggle)="onPushToggle($event)"
                  (blockedAccountsClicked)="store.openConnectionsDialog('blocks')"
                />
              </div>
            </section>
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
  readonly groups = SETTINGS_GROUPS;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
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

  backToProfile(): void {
    void this.router.navigate(['/profile']);
  }

  backToSettings(): void {
    void this.router.navigate(['/profile', 'account']);
  }
}
