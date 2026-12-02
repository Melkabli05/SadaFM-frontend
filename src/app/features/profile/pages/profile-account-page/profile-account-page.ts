import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { PreferencesStore } from '../../../../core/preferences/preferences.store';
import { ProfileStore } from '../../store/profile.store';
import { DeleteAccountDialog } from '../../ui/delete-account-dialog/delete-account-dialog';
import { ProfileAccount } from '../../ui/profile-account/profile-account';
import { ProfilePreferences } from '../../ui/profile-preferences/profile-preferences';

@Component({
  selector: 'app-profile-account-page',
  imports: [MatButtonModule, MatIconModule, RouterLink, ProfileAccount, ProfilePreferences],
  styles: `
    :host {
      display: block;
      width: 100%;
      min-width: 0;
    }

    .pa-page-head {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--sp-xs);
      margin-block-end: var(--sp-l);
    }

    .pa-back-link {
      margin-inline-start: calc(var(--sp-m) * -1);
    }

    .pa-page-title {
      margin: 0;
      font-size: var(--type-page-title);
      line-height: 1.25;
      font-weight: 500;
      color: var(--mat-sys-on-surface);
    }
  `,
  template: `
    <div class="view view-profile">
      <div class="profile-wrap">
        <header class="pa-page-head">
          <a matButton="text" routerLink="/profile" id="accountBackLink" class="pa-back-link">
            <mat-icon aria-hidden="true">arrow_back</mat-icon>
            <span>Back to profile</span>
          </a>
          <h1 class="pa-page-title">Account settings</h1>
        </header>

        <app-profile-account
          [authEmail]="store.authEmail()"
          [themePreference]="store.themePreference()"
          [canInstall]="store.canInstall()"
          [showIosInstallHint]="store.isIosInstallable()"
          [keepScreenOn]="store.keepScreenOn()"
          [wakeLockSupported]="store.wakeLockSupported"
          [deleting]="store.deletingAccount()"
          (themePreferenceChange)="store.setThemePreference($event)"
          (keepScreenOnChange)="store.setKeepScreenOn($event)"
          (blockedAccountsClicked)="store.openConnectionsDialog('blocks')"
          (installClicked)="store.promptInstall()"
          (signOutClicked)="store.signOut()"
          (deleteClicked)="openDeleteDialog()"
        >
          <app-profile-preferences
            [preferences]="preferences.preferences()"
            [preferencesOnline]="preferences.online()"
            [preferencesError]="!!preferences.error()"
            (preferencesChange)="preferences.update($event)"
            (preferencesRetry)="preferences.reload()"
          />
        </app-profile-account>
      </div>
    </div>
  `,
})
export class ProfileAccountPage {
  readonly preferences = inject(PreferencesStore);
  readonly store = inject(ProfileStore);
  private readonly dialog = inject(MatDialog);

  openDeleteDialog(): void {
    const ref = this.dialog.open<DeleteAccountDialog, void, boolean>(DeleteAccountDialog, {
      width: '440px',
      maxWidth: 'calc(100vw - 24px)',
    });

    ref.afterClosed().subscribe((confirmed) => {
      if (confirmed) {
        this.store.deleteAccount();
      }
    });
  }
}
