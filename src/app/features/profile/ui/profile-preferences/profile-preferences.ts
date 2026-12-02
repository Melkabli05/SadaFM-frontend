import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import type {
  PreferencesPatch,
  UserPreferences,
} from '../../../../core/preferences/preferences.store';
import {
  LANGUAGE_FILTER_CHIPS,
  parseRoomLangFilter,
} from '../../../rooms/constants/rooms.constants';

@Component({
  selector: 'app-profile-preferences',
  imports: [
    MatButtonModule,
    MatDividerModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
  ],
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
}
