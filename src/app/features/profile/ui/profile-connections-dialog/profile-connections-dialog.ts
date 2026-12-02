import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import type { ProfileConnectionList } from '../../models/profile.model';
import type { ProfileStore } from '../../store/profile.store';
import { displayLanguageName, profileInitials } from '../../utils/profile-format.utils';

export interface ProfileConnectionsDialogData {
  readonly store: ProfileStore;
  readonly mode: 'social' | 'blocks';
}

@Component({
  selector: 'app-profile-connections-dialog',
  imports: [
    NgTemplateOutlet,
    MatButtonModule,
    MatButtonToggleModule,
    MatDialogModule,
    MatIconModule,
  ],
  templateUrl: './profile-connections-dialog.html',
  styleUrl: './profile-connections-dialog.scss',
})
export class ProfileConnectionsDialog {
  private readonly data = inject<ProfileConnectionsDialogData>(MAT_DIALOG_DATA);

  readonly store = this.data.store;
  readonly mode = this.data.mode;

  readonly activeList = computed<ProfileConnectionList>(
    () => this.store.connectionList() ?? (this.mode === 'blocks' ? 'blocks' : 'followers'),
  );

  readonly dialogTitle = computed(() =>
    this.mode === 'blocks' ? 'Blocked accounts' : 'Connections',
  );

  onSegmentChange(value: unknown): void {
    if (value === 'followers' || value === 'following') {
      this.store.loadConnections(value);
    }
  }

  initialsFor(name: string): string {
    return profileInitials(name);
  }

  languageLabel(code: string): string {
    return code ? displayLanguageName(code) : '';
  }
}
