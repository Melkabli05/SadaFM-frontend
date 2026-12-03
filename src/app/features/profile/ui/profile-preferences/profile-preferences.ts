import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTimepickerModule } from '@angular/material/timepicker';
import type {
  PreferencesPatch,
  UserPreferences,
} from '../../../../core/preferences/preferences.store';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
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
    MatDividerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSlideToggleModule,
    MatTimepickerModule,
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
  readonly preferencesChange = output<PreferencesPatch>();
  readonly preferencesRetry = output<void>();

  readonly notificationOptions = NOTIFICATION_OPTIONS;
  readonly invitePolicyOptions = INVITE_POLICY_OPTIONS;
  readonly quietPresets = QUIET_HOURS_PRESETS;
  readonly deviceTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  private readonly savedStart = computed(() =>
    this.preferences()?.notifications.quietHours?.start?.slice(0, 5),
  );
  private readonly savedEnd = computed(() =>
    this.preferences()?.notifications.quietHours?.end?.slice(0, 5),
  );

  readonly startTime = linkedSignal(() =>
    parseTimeOfDay(this.savedStart() ?? DEFAULT_QUIET_START),
  );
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
    computeQuietWindowInfo(
      this.startValue(),
      this.endValue(),
      new Date(),
      this.resolvedTimezone(),
    ),
  );

  readonly activeQuietPreset = computed(() =>
    matchQuietPreset(this.startValue(), this.endValue()),
  );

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
