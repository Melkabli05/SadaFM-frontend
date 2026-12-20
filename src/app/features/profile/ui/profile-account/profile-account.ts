import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatRippleModule } from '@angular/material/core';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import type { ThemePreference } from '../../../../core/models/theme.model';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { SectionHeader } from '../../../../shared/ui/section-header/section-header';

const THEME_OPTIONS: readonly {
  readonly value: ThemePreference;
  readonly label: string;
  readonly icon: string;
}[] = [
  { value: 'system', label: 'System', icon: 'brightness_auto' },
  { value: 'light', label: 'Light', icon: 'light_mode' },
  { value: 'dark', label: 'Dark', icon: 'dark_mode' },
];

@Component({
  selector: 'app-profile-account',
  imports: [
    AppButton,
    MatButtonModule,
    MatRippleModule,
    MatIconModule,
    MatSlideToggleModule,
    SectionHeader,
  ],
  templateUrl: './profile-account.html',
  styleUrl: './profile-account.scss',
})
export class ProfileAccount {
  readonly themeOptions = THEME_OPTIONS;
  readonly category = input<'appearance' | 'voice' | 'account'>('account');
  readonly authEmail = input<string | null>(null);
  readonly themePreference = input<ThemePreference>('system');
  readonly canInstall = input(false);
  readonly showIosInstallHint = input(false);
  readonly keepScreenOn = input(true);
  readonly wakeLockSupported = input(true);
  readonly deleting = input(false);

  readonly themePreferenceChange = output<ThemePreference>();
  readonly keepScreenOnChange = output<boolean>();
  readonly installClicked = output<void>();
  readonly signOutClicked = output<void>();
  readonly deleteClicked = output<void>();

  /** Radiogroup pattern: arrows move selection and focus together. */
  onThemeKeydown(event: KeyboardEvent, current: ThemePreference): void {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const index = THEME_OPTIONS.findIndex((option) => option.value === current);
    const rtl = (event.currentTarget as HTMLElement).closest('[dir="rtl"]') !== null;
    const forward = event.key === 'ArrowDown' || (event.key === 'ArrowRight') !== rtl;
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? THEME_OPTIONS.length - 1
          : (index + (forward ? 1 : -1) + THEME_OPTIONS.length) % THEME_OPTIONS.length;
    const next = THEME_OPTIONS[nextIndex];
    if (!next) return;
    this.themePreferenceChange.emit(next.value);
    const group = (event.currentTarget as HTMLElement).closest('[role="radiogroup"]');
    const radios = group?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    radios?.[nextIndex]?.focus({ preventScroll: true });
  }
}
