import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import {
  type MatSlideToggle,
  type MatSlideToggleChange,
  MatSlideToggleModule,
} from '@angular/material/slide-toggle';
import { MatTimepickerModule } from '@angular/material/timepicker';
import { IonCheckbox, IonDatetime, IonDatetimeButton, IonModal, IonToggle } from '@ionic/angular';
import { isNative } from '../../../../core/native/platform';
import type {
  PreferencesPatch,
  UserPreferences,
} from '../../../../core/preferences/preferences.store';
import {
  ENGAGEMENT_PREFERENCE_CATEGORIES,
  type EngagementPreferenceCategoryId,
} from '../../../../core/preferences/engagement-preference-categories';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import type { PushCapability } from '../../../notifications/models/notification.model';
import {
  type AllowRoomInvitesPolicy,
  computeQuietWindowInfo,
  countEnabledNotificationTypes,
  DEFAULT_QUIET_END,
  DEFAULT_QUIET_START,
  describeInvitePolicy,
  formatTimeOfDay,
  formatTimezoneCity,
  matchQuietPreset,
  type NotificationToggleKey,
  parseTimeOfDay,
  QUIET_HOURS_PRESETS,
  type QuietHoursPreset,
} from './profile-preferences.utils';

interface NotificationPreferenceOption {
  readonly key: NotificationToggleKey;
  readonly title: string;
  readonly description: string;
}

interface InvitePolicyOption {
  readonly value: AllowRoomInvitesPolicy;
  readonly label: string;
}

const NOTIFICATION_OPTIONS: readonly NotificationPreferenceOption[] = [
  {
    key: 'hostWentLive',
    title: 'When hosts go live',
    description: 'Alerts when people you follow open a room',
  },
  {
    key: 'roomDirectInvite',
    title: 'Room invites',
    description: 'Direct invites to speak or listen',
  },
  {
    key: 'commentMentions',
    title: 'Mentions & replies',
    description: 'When someone tags or replies to you',
  },
  {
    key: 'newFollower',
    title: 'New followers',
    description: 'When someone starts following you',
  },
  {
    key: 'stageHandRaiseSound',
    title: 'Hand-raise chime',
    description: 'A clear two-note chime when someone wants the mic',
  },
  {
    key: 'stageHandRaiseVibration',
    title: 'Hand-raise vibration',
    description: 'A short pulse where your device supports vibration',
  },
] as const;

const INVITE_POLICY_OPTIONS: readonly InvitePolicyOption[] = [
  { value: 'EVERYONE', label: 'Everyone' },
  { value: 'FOLLOWING', label: 'Following' },
  { value: 'NOBODY', label: 'Nobody' },
] as const;

@Component({
  selector: 'app-profile-preferences',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatDividerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSlideToggleModule,
    MatTimepickerModule,
    IonCheckbox,
    IonDatetime,
    IonDatetimeButton,
    IonModal,
    IonToggle,
    SkeletonLoader,
  ],
  providers: [provideNativeDateAdapter()],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile-preferences.html',
  styleUrl: './profile-preferences.scss',
})
export class ProfilePreferences {
  readonly preferences = input<UserPreferences>();
  readonly preferencesOnline = input(true);
  readonly preferencesError = input(false);
  readonly pushCapability = input<PushCapability>('unsupported');
  readonly pushEnabled = input(false);
  readonly pushBusy = input(false);
  readonly preferencesChange = output<PreferencesPatch>();
  readonly useIonicControls = isNative();
  readonly preferencesRetry = output<void>();
  readonly pushToggle = output<boolean>();

  private readonly browserPushToggleRef = viewChild<MatSlideToggle>('browserPushSwitch');

  readonly notificationOptions = NOTIFICATION_OPTIONS;
  readonly engagementCategories = ENGAGEMENT_PREFERENCE_CATEGORIES;
  readonly invitePolicyOptions = INVITE_POLICY_OPTIONS;
  readonly quietPresets = QUIET_HOURS_PRESETS;
  readonly deviceTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  private readonly savedStart = computed(() =>
    this.preferences()?.notifications.quietHours?.start?.slice(0, 5),
  );
  private readonly savedEnd = computed(() =>
    this.preferences()?.notifications.quietHours?.end?.slice(0, 5),
  );

  readonly startTime = linkedSignal(() => parseTimeOfDay(this.savedStart() ?? DEFAULT_QUIET_START));
  readonly endTime = linkedSignal(() => parseTimeOfDay(this.savedEnd() ?? DEFAULT_QUIET_END));
  readonly startValue = computed(() => formatTimeOfDay(this.startTime()));
  readonly endValue = computed(() => formatTimeOfDay(this.endTime()));

  readonly enabledAlertCount = computed(() => {
    const prefs = this.preferences();
    return prefs ? countEnabledNotificationTypes(prefs.notifications) : 0;
  });

  readonly resolvedTimezone = computed(
    () => this.preferences()?.notifications.quietHours?.timezone ?? this.deviceTimezone,
  );

  readonly timezoneCity = computed(() => formatTimezoneCity(this.resolvedTimezone()));

  readonly activeQuietInfo = computed(() => {
    const quiet = this.preferences()?.notifications.quietHours;
    if (!quiet) {
      return computeQuietWindowInfo('', '');
    }
    return computeQuietWindowInfo(
      quiet.start,
      quiet.end,
      new Date(),
      quiet.timezone ?? this.deviceTimezone,
    );
  });

  readonly draftQuietInfo = computed(() =>
    computeQuietWindowInfo(this.startValue(), this.endValue(), new Date(), this.resolvedTimezone()),
  );

  readonly activeQuietPreset = computed(() => matchQuietPreset(this.startValue(), this.endValue()));

  readonly quietHasPendingChanges = computed(() => {
    const savedStart = this.savedStart();
    const savedEnd = this.savedEnd();
    if (!savedStart || !savedEnd) return false;
    return this.startValue() !== savedStart || this.endValue() !== savedEnd;
  });

  readonly alertsSummaryText = computed(() => {
    const prefs = this.preferences();
    if (!prefs) return '';
    const count = this.enabledAlertCount();
    const total = this.notificationOptions.length;
    if (this.activeQuietInfo().activeNow && prefs.notifications.quietHours) {
      return `Quiet until ${prefs.notifications.quietHours.end.slice(0, 5)}`;
    }
    if (count === 0) return 'All alerts paused';
    return `${count} of ${total} active`;
  });

  readonly invitePolicyDescription = computed(() => {
    const policy = this.preferences()?.privacy.allowRoomInvites ?? 'EVERYONE';
    return describeInvitePolicy(policy);
  });

  readonly pushToggleDisabled = computed(() => {
    if (!this.preferencesOnline() || this.pushBusy()) {
      return true;
    }
    const cap = this.pushCapability();
    return cap === 'denied' || cap === 'unsupported' || cap === 'ios-browser-tab';
  });

  readonly pushStatusText = computed(() => {
    if (this.pushBusy()) {
      return this.pushEnabled()
        ? 'Turning off alerts on this browser…'
        : 'Turning on alerts on this browser…';
    }
    const cap = this.pushCapability();
    if (cap === 'denied') {
      return 'Blocked in browser settings — allow notifications for this site to turn alerts on.';
    }
    if (cap === 'ios-browser-tab') {
      return 'Add SadaFM to your Home Screen to receive push alerts on iOS.';
    }
    if (cap === 'unsupported') {
      return 'Browser push alerts are unavailable in this browser session.';
    }
    if (this.pushEnabled()) {
      return 'Active — receive alerts even when SadaFM is in the background.';
    }
    if (cap === 'granted') {
      return 'Paused on this browser — turn on to resume desktop and background alerts.';
    }
    return 'Receive instant alerts even when this tab is closed or in the background.';
  });

  constructor() {
    effect(() => {
      const enabled = this.pushEnabled();
      const busy = this.pushBusy();
      const toggle = this.browserPushToggleRef();
      if (toggle && !busy && toggle.checked !== enabled) {
        toggle.checked = enabled;
      }
    });
  }

  onBrowserPushToggle(event: MatSlideToggleChange): void {
    if (this.pushToggleDisabled()) {
      event.source.checked = this.pushEnabled();
      return;
    }
    this.pushToggle.emit(event.checked);
  }

  onIonicBrowserPushToggle(enabled: boolean): void {
    if (this.pushToggleDisabled()) return;
    this.pushToggle.emit(enabled);
  }

  ionicDateTimeValue(value: string): string {
    return value ? `2000-01-01T${value}:00` : '';
  }

  onIonicTimeChange(field: 'start' | 'end', value: unknown): void {
    if (typeof value !== 'string') return;
    const time = value.includes('T')
      ? value.slice(value.indexOf('T') + 1, value.indexOf('T') + 6)
      : value;
    const parsed = parseTimeOfDay(time);
    if (field === 'start') this.startTime.set(parsed);
    else this.endTime.set(parsed);
  }

  setEngagementPersonalization(enabled: boolean): void {
    this.preferencesChange.emit({ engagement: { personalizationEnabled: enabled } });
  }

  isEngagementCategorySelected(categoryId: EngagementPreferenceCategoryId): boolean {
    return this.preferences()?.engagement?.preferredCategories.includes(categoryId) ?? false;
  }

  setEngagementCategory(categoryId: EngagementPreferenceCategoryId, selected: boolean): void {
    const current = this.preferences()?.engagement;
    if (!current) return;
    const selectedIds = new Set(current.preferredCategories);
    if (selected) selectedIds.add(categoryId);
    else selectedIds.delete(categoryId);
    this.preferencesChange.emit({
      engagement: {
        preferredCategories: this.engagementCategories
          .filter(({ id }) => selectedIds.has(id))
          .map(({ id }) => id),
      },
    });
  }

  notificationDescription(option: NotificationPreferenceOption): string {
    if (
      option.key === 'roomDirectInvite' &&
      this.preferences()?.privacy.allowRoomInvites === 'NOBODY'
    ) {
      return 'Paused while room invites are turned off';
    }
    return option.description;
  }

  setNotificationPreference(key: NotificationToggleKey, enabled: boolean): void {
    this.preferencesChange.emit({ notifications: { [key]: enabled } });
  }

  toggleAllNotifications(): void {
    if (!this.preferencesOnline()) return;
    const enableAll = this.enabledAlertCount() === 0;
    this.preferencesChange.emit({
      notifications: {
        hostWentLive: enableAll,
        roomDirectInvite: enableAll,
        commentMentions: enableAll,
        newFollower: enableAll,
        stageHandRaiseSound: enableAll,
        stageHandRaiseVibration: enableAll,
      },
    });
  }

  toggleQuietHours(enabled: boolean, timezone: string): void {
    if (!this.preferencesOnline()) return;
    if (!enabled) {
      this.preferencesChange.emit({ notifications: { quietHours: null } });
      return;
    }
    const candidateStart = this.startValue();
    const candidateEnd = this.endValue();
    const validCustom = candidateStart && candidateEnd && candidateStart !== candidateEnd;
    const start = validCustom ? candidateStart : DEFAULT_QUIET_START;
    const end = validCustom ? candidateEnd : DEFAULT_QUIET_END;
    this.preferencesChange.emit({ notifications: { quietHours: { start, end, timezone } } });
  }

  applyQuietPreset(preset: QuietHoursPreset, timezone: string): void {
    if (!this.preferencesOnline()) return;
    this.startTime.set(parseTimeOfDay(preset.start));
    this.endTime.set(parseTimeOfDay(preset.end));
    this.preferencesChange.emit({
      notifications: { quietHours: { start: preset.start, end: preset.end, timezone } },
    });
  }

  saveQuietHours(timezone: string): void {
    const start = this.startValue();
    const end = this.endValue();
    if (!this.preferencesOnline() || !start || !end || start === end) return;
    this.preferencesChange.emit({ notifications: { quietHours: { start, end, timezone } } });
  }

  setInvitePolicy(allowRoomInvites: AllowRoomInvitesPolicy): void {
    if (!this.preferencesOnline()) return;
    this.preferencesChange.emit({ privacy: { allowRoomInvites } });
  }

  onInvitePolicyKeydown(event: KeyboardEvent, index: number): void {
    const count = this.invitePolicyOptions.length;
    let nextIndex = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % count;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + count) % count;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = count - 1;
    }
    if (nextIndex === -1) return;

    event.preventDefault();
    const option = this.invitePolicyOptions[nextIndex];
    if (!option) return;
    this.setInvitePolicy(option.value);

    const group = (event.currentTarget as HTMLElement | null)?.parentElement;
    const radios = group?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    radios?.[nextIndex]?.focus();
  }
}
