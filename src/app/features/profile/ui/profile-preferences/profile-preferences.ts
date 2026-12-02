import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatTimepickerModule } from '@angular/material/timepicker';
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

@Component({
  selector: 'app-profile-preferences',
  imports: [
    FormsModule,
    MatExpansionModule,
    MatTimepickerModule,
    MatButtonModule,
    MatDividerModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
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
  readonly notificationOptions = [
    { key: 'hostWentLive', title: 'When hosts go live' },
    { key: 'roomDirectInvite', title: 'Room invites' },
    { key: 'commentMentions', title: 'Comment mentions' },
    { key: 'newFollower', title: 'New followers' },
  ] as const;

  setNotificationPreference(
    key: (typeof this.notificationOptions)[number]['key'],
    enabled: boolean,
  ): void {
    this.preferencesChange.emit({ notifications: { [key]: enabled } });
  }

  private readonly savedStart = computed(() => this.preferences()?.notifications.quietHours?.start);
  private readonly savedEnd = computed(() => this.preferences()?.notifications.quietHours?.end);
  readonly startTime = linkedSignal(() => this.timeOfDay(this.savedStart() ?? '22:00'));
  readonly endTime = linkedSignal(() => this.timeOfDay(this.savedEnd() ?? '07:00'));
  readonly startValue = computed(() => this.formatTime(this.startTime()));
  readonly endValue = computed(() => this.formatTime(this.endTime()));
  readonly deviceTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  saveQuietHours(timezone: string): void {
    const start = this.startValue();
    const end = this.endValue();
    if (!this.preferencesOnline() || !start || !end || start === end) return;
    this.preferencesChange.emit({ notifications: { quietHours: { start, end, timezone } } });
  }

  private formatTime(time: Date | null): string {
    if (!time || Number.isNaN(time.getTime())) return '';
    return [time.getHours(), time.getMinutes()]
      .map((part) => String(part).padStart(2, '0'))
      .join(':');
  }

  private timeOfDay(value: string): Date | null {
    if (!/^([01]\d|2[0-3]):[0-5]\d/.test(value)) return null;
    return new Date(2000, 0, 1, Number(value.slice(0, 2)), Number(value.slice(3, 5)));
  }
}
