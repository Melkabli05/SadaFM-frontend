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
import { MatCheckboxModule } from '@angular/material/checkbox';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTimepickerModule } from '@angular/material/timepicker';
import type {
  MessagingContactPolicy,
  PreferencesPatch,
  UserPreferences,
} from '../../../../core/preferences/preferences.store';
import {
  ENGAGEMENT_PREFERENCE_CATEGORIES,
  type EngagementPreferenceCategoryId,
} from '../../../../core/preferences/engagement-preference-categories';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { SectionHeader } from '../../../../shared/ui/section-header/section-header';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import type { PushCapability } from '../../../notifications/models/notification.model';
import {
  type AllowRoomInvitesPolicy,
  computeQuietWindowInfo,
  DEFAULT_QUIET_END,
  DEFAULT_QUIET_START,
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
  readonly icon: string;
  readonly tone: 'aqua' | 'coral' | 'lavender';
}

interface InvitePolicyOption {
  readonly value: AllowRoomInvitesPolicy;
  readonly label: string;
  readonly description: string;
  readonly icon: string;
}

const MESSAGING_NOTIFICATION_OPTIONS = [
  {
    key: 'privateMessages',
    title: 'New messages',
    description: 'Private conversations',
    icon: 'chat_bubble_outline',
    tone: 'aqua',
  },
  {
    key: 'messageRequests',
    title: 'Message requests',
    description: 'People who want to chat',
    icon: 'mail_outline',
    tone: 'coral',
  },
  {
    key: 'messagePreviews',
    title: 'Show message previews',
    description: 'Include sender and message information in push alerts',
    icon: 'visibility',
    tone: 'lavender',
  },
  {
    key: 'messageSounds',
    title: 'Message sounds',
    description: 'When using SadaFM',
    icon: 'volume_up',
    tone: 'aqua',
  },
] as const satisfies readonly NotificationPreferenceOption[];

const NOTIFICATION_OPTIONS: readonly NotificationPreferenceOption[] = [
  {
    key: 'hostWentLive',
    icon: 'graphic_eq',
    tone: 'aqua',
    title: 'When hosts go live',
    description: 'Alerts when people you follow open a room',
  },
  {
    key: 'roomDirectInvite',
    icon: 'headphones',
    tone: 'coral',
    title: 'Room invites',
    description: 'Direct invites to speak or listen',
  },
  {
    key: 'commentMentions',
    icon: 'alternate_email',
    tone: 'lavender',
    title: 'Mentions',
    description: 'When someone tags you in a room',
  },
  {
    key: 'commentReply',
    icon: 'reply',
    tone: 'aqua',
    title: 'Replies',
    description: 'When someone replies to your comment',
  },
  {
    key: 'newFollower',
    icon: 'person_add',
    tone: 'coral',
    title: 'New followers',
    description: 'When someone starts following you',
  },
  {
    key: 'stageHandRaiseSound',
    icon: 'volume_up',
    tone: 'aqua',
    title: 'Hand-raise chime',
    description: 'A clear two-note chime when someone wants the mic',
  },
  {
    key: 'stageHandRaiseVibration',
    icon: 'vibration',
    tone: 'lavender',
    title: 'Hand-raise vibration',
    description: 'A short pulse where your device supports vibration',
  },
] as const;

const INVITE_POLICY_OPTIONS: readonly InvitePolicyOption[] = [
  {
    value: 'EVERYONE',
    label: 'Everyone',
    description: 'Anyone on SadaFM can invite you.',
    icon: 'public',
  },
  {
    value: 'FOLLOWING',
    label: 'People you follow',
    description: 'Only people you follow can invite you.',
    icon: 'people_outline',
  },
  {
    value: 'NOBODY',
    label: 'No one',
    description: 'You won’t receive room invites.',
    icon: 'do_not_disturb_on',
  },
] as const;

const MESSAGE_POLICY_OPTIONS: readonly {
  value: MessagingContactPolicy;
  label: string;
  description: string;
  icon: string;
}[] = [
  {
    value: 'OFF',
    label: 'No one',
    description: 'Future preference: no incoming messages.',
    icon: 'lock_outline',
  },
  {
    value: 'MUTUALS',
    label: 'Mutual followers',
    description: 'Future preference: people who follow each other.',
    icon: 'people_outline',
  },
  {
    value: 'ALLOW_REQUESTS',
    label: 'Everyone',
    description: 'New contacts can send a request first.',
    icon: 'forum',
  },
];

@Component({
  selector: 'app-profile-preferences',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSlideToggleModule,
    MatTimepickerModule,
    SkeletonLoader,
    AppButton,
    SectionHeader,
  ],
  providers: [provideNativeDateAdapter()],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile-preferences.html',
  styleUrls: ['./profile-preferences.scss', './profile-preferences.privacy.scss'],
})
export class ProfilePreferences {
  readonly category = input<'notifications' | 'voice' | 'privacy' | 'activities'>('notifications');
  readonly preferences = input<UserPreferences>();
  readonly preferencesOnline = input(true);
  readonly preferencesError = input(false);
  readonly messagingPolicySaving = input(false);
  readonly readReceiptsAvailable = input(false);
  readonly readReceiptSaving = input(false);
  readonly readReceiptSharingConfirmed = input(false);
  readonly pushCapability = input<PushCapability>('unsupported');
  readonly pushEnabled = input(false);
  readonly pushBusy = input(false);
  readonly preferencesChange = output<PreferencesPatch>();
  readonly messagingPolicyChange = output<MessagingContactPolicy>();
  readonly preferencesRetry = output<void>();
  readonly pushToggle = output<boolean>();
  readonly blockedAccountsClicked = output<void>();

  readonly voiceOptions = NOTIFICATION_OPTIONS.filter(
    ({ key }) => key === 'stageHandRaiseSound' || key === 'stageHandRaiseVibration',
  );
  readonly messagingNotificationOptions = MESSAGING_NOTIFICATION_OPTIONS;
  private readonly alertKeys = [
    ...NOTIFICATION_OPTIONS.filter(
      ({ key }) => key !== 'stageHandRaiseSound' && key !== 'stageHandRaiseVibration',
    ).map(({ key }) => key),
    'privateMessages',
    'messageRequests',
  ] as const;
  readonly socialNotificationOptions = NOTIFICATION_OPTIONS.filter(
    ({ key }) => key !== 'stageHandRaiseSound' && key !== 'stageHandRaiseVibration',
  );
  readonly engagementCategories = ENGAGEMENT_PREFERENCE_CATEGORIES;
  readonly invitePolicyOptions = INVITE_POLICY_OPTIONS;
  readonly messagePolicyOptions = MESSAGE_POLICY_OPTIONS;
  readonly selectedInvitePolicy = computed(() =>
    this.invitePolicyOptions.find(
      ({ value }) => value === this.preferences()?.privacy.allowRoomInvites,
    ),
  );
  readonly selectedMessagePolicy = computed(() =>
    this.messagePolicyOptions.find(
      ({ value }) => value === this.preferences()?.privacy.messagingContactPolicy,
    ),
  );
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
    if (!prefs) return 0;
    return this.alertKeys.reduce((count, key) => count + Number(prefs.notifications[key]), 0);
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
    const total = this.alertKeys.length;
    if (this.activeQuietInfo().activeNow && prefs.notifications.quietHours) {
      return `Quiet until ${prefs.notifications.quietHours.end.slice(0, 5)}`;
    }
    if (count === 0) return 'No social alert preferences enabled';
    return `${count} of ${total} alert preferences enabled`;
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
      return 'Unsupported — this browser cannot receive background push alerts.';
    }
    if (this.pushEnabled()) {
      return 'Enabled on this browser. Alert preferences still control what you receive.';
    }
    if (cap === 'granted') {
      return 'Not enabled on this browser. Enable to receive background alerts.';
    }
    return 'Not enabled. Enable to receive alerts when SadaFM is in the background.';
  });

  readonly pushActionVisible = computed(
    () =>
      !this.pushBusy() &&
      (this.pushCapability() === 'promptable' || this.pushCapability() === 'granted'),
  );

  readonly pushActionLabel = computed(() => (this.pushEnabled() ? 'Turn off' : 'Enable'));

  onPushAction(): void {
    if (this.pushActionVisible()) this.pushToggle.emit(!this.pushEnabled());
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
        commentReply: enableAll,
        privateMessages: enableAll,
        messageRequests: enableAll,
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

  setMessagePolicy(messagingContactPolicy: MessagingContactPolicy): void {
    const current = this.preferences()?.privacy.messagingContactPolicy;
    if (
      !this.preferencesOnline() ||
      this.messagingPolicySaving() ||
      !current ||
      current === messagingContactPolicy
    )
      return;
    this.messagingPolicyChange.emit(messagingContactPolicy);
  }

  setInvitePolicy(allowRoomInvites: AllowRoomInvitesPolicy): void {
    if (!this.preferencesOnline()) return;
    this.preferencesChange.emit({ privacy: { allowRoomInvites } });
  }
}
