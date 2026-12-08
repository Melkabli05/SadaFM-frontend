import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { IonButton, IonIcon, IonItem, IonLabel, IonList, IonSegment, IonSegmentButton, IonToggle } from '@ionic/angular';
import { isNative } from '../../../../core/native/platform';
import type { ThemePreference } from '../../../../core/models/theme.model';

@Component({
  selector: 'app-profile-account',
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatDividerModule,
    MatIconModule,
    MatListModule,
    MatSlideToggleModule,
    IonButton,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonSegment,
    IonSegmentButton,
    IonToggle,
  ],
  templateUrl: './profile-account.html',
  styleUrl: './profile-account.scss',
})
export class ProfileAccount {
  readonly useIonicControls = isNative();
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

  onThemePreferenceChange(value: unknown): void {
    if (value === 'system' || value === 'light' || value === 'dark') {
      this.themePreferenceChange.emit(value);
    }
  }
}
