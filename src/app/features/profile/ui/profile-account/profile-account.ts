import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import type {
  PreferencesPatch,
  UserPreferences,
} from '../../../../core/preferences/preferences.store';
import {
  LANGUAGE_FILTER_CHIPS,
  parseRoomLangFilter,
} from '../../../rooms/constants/rooms.constants';
import type { ThemePreference } from '../../../../core/models/theme.model';

@Component({
  selector: 'app-profile-account',
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatDividerModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatListModule,
    MatSlideToggleModule,
  ],
  templateUrl: './profile-account.html',
  styleUrl: './profile-account.scss',
})
export class ProfileAccount {
  readonly preferences = input<UserPreferences>();
  readonly preferencesOnline = input(true);
  readonly preferencesError = input(false);
  readonly preferencesChange = output<PreferencesPatch>();
  readonly preferencesRetry = output<void>();
  readonly roomLanguages = LANGUAGE_FILTER_CHIPS;
  readonly notificationOptions = [
    { key: 'hostWentLive', title: 'Hosts going live' },
    { key: 'roomDirectInvite', title: 'Room invitations' },
    { key: 'commentMentions', title: 'Comment mentions' },
    { key: 'newFollower', title: 'New followers' },
  ] as const;

  setNotificationPreference(
    key: (typeof this.notificationOptions)[number]['key'],
    enabled: boolean,
  ): void {
    this.preferencesChange.emit({ notifications: { [key]: enabled } });
  }

  roomLanguage(preferences: UserPreferences): string {
    return (
      preferences.roomLanguages.map(parseRoomLangFilter).find((language) => language !== 'all') ??
      'all'
    );
  }

  saveQuietHours(start: HTMLInputElement, end: HTMLInputElement, timezone: string): void {
    if (!start.reportValidity() || !end.reportValidity()) return;
    if (start.value === end.value) {
      end.setCustomValidity('Choose an end time different from the start time.');
      end.reportValidity();
      return;
    }
    this.preferencesChange.emit({
      notifications: { quietHours: { start: start.value, end: end.value, timezone } },
    });
  }

  readonly deviceTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  readonly authEmail = input<string | null>(null);
  readonly themePreference = input<ThemePreference>('system');
  readonly canInstall = input(false);
  readonly showIosInstallHint = input(false);
  readonly keepScreenOn = input(true);
  readonly wakeLockSupported = input(true);
  readonly deleting = input(false);

  readonly themePreferenceChange = output<ThemePreference>();
  readonly keepScreenOnChange = output<boolean>();
  readonly blockedAccountsClicked = output<void>();
  readonly installClicked = output<void>();
  readonly signOutClicked = output<void>();
  readonly deleteClicked = output<void>();
}
