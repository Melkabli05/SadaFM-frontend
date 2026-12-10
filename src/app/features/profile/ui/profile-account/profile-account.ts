import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import type { ThemePreference } from '../../../../core/models/theme.model';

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
    MatButtonModule,
    MatButtonToggleModule,
    MatDividerModule,
    MatIconModule,
    MatListModule,
    MatSlideToggleModule,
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
}
