import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { IonButton, IonIcon, IonSearchbar, IonSegment, IonSegmentButton } from '@ionic/angular';
import { isNative } from '../../../../core/native/platform';
import type {
  ConnectionUserResponse,
  UserSummaryResponse,
} from '../../../../core/auth/auth.models';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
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
    IonSearchbar,
    IonSegment,
    IonSegmentButton,
    IonButton,
    IonIcon,
    SkeletonLoader,
  ],
  templateUrl: './profile-connections-dialog.html',
  styleUrl: './profile-connections-dialog.scss',
})
export class ProfileConnectionsDialog {
  private readonly data = inject<ProfileConnectionsDialogData>(MAT_DIALOG_DATA);

  readonly store = this.data.store;
  readonly mode = this.data.mode;
  readonly skeletonRows = [0, 1, 2, 3] as const;
  readonly useIonicControls = isNative();

  readonly filterQuery = signal('');
  readonly normalizedQuery = computed(() => this.filterQuery().trim().toLowerCase());

  readonly activeList = computed<ProfileConnectionList>(
    () => this.store.connectionList() ?? (this.mode === 'blocks' ? 'blocks' : 'followers'),
  );

  readonly dialogTitle = computed(() =>
    this.mode === 'blocks' ? 'Blocked accounts' : 'Connections',
  );

  readonly followersLabel = computed(() => {
    const count = this.store.socialStats?.()?.followerCount;
    return count !== undefined ? `Followers (${count})` : 'Followers';
  });

  readonly followingLabel = computed(() => {
    const count = this.store.socialStats?.()?.followingCount;
    return count !== undefined ? `Following (${count})` : 'Following';
  });

  readonly filteredConnections = computed<
    readonly (UserSummaryResponse | ConnectionUserResponse)[]
  >(() => {
    const items = this.store.connections();
    const query = this.normalizedQuery();
    if (!query) return items;
    return items.filter((account) => {
      const name = account.displayName.toLowerCase();
      const handle = account.username.toLowerCase();
      const lang = this.languageLabel(account.nativeLanguage).toLowerCase();
      return (
        name.includes(query) ||
        handle.includes(query) ||
        `@${handle}`.includes(query) ||
        lang.includes(query)
      );
    });
  });

  onSegmentChange(value: unknown): void {
    if ((value === 'followers' || value === 'following') && value !== this.activeList()) {
      this.filterQuery.set('');
      this.store.loadConnections(value);
    }
  }

  onSearchInput(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    this.filterQuery.set(input?.value ?? '');
  }

  onSearchValueChange(value: string | null | undefined): void {
    this.filterQuery.set(value ?? '');
  }

  clearSearch(): void {
    this.filterQuery.set('');
  }

  isSelf(account: UserSummaryResponse | ConnectionUserResponse): boolean {
    return account.id === this.store.me?.()?.id;
  }

  isFollowing(account: UserSummaryResponse | ConnectionUserResponse): boolean {
    return (
      this.store.isFollowingConnection?.(account, this.activeList()) ??
      this.activeList() === 'following'
    );
  }

  isFollowsMe(account: UserSummaryResponse | ConnectionUserResponse): boolean {
    if (this.store.isFollowsMeConnection) {
      return this.store.isFollowsMeConnection(account, this.activeList());
    }
    if ('followsMe' in account && typeof account.followsMe === 'boolean') {
      return account.followsMe;
    }
    return this.activeList() === 'followers';
  }

  isPartner(account: UserSummaryResponse | ConnectionUserResponse): boolean {
    if (this.store.isPartnerConnection) {
      return this.store.isPartnerConnection(account, this.activeList());
    }
    return this.isFollowing(account) && this.isFollowsMe(account);
  }

  isNewFollower(account: UserSummaryResponse | ConnectionUserResponse): boolean {
    return this.activeList() === 'followers' && (this.store.isNewFollower?.(account.id) ?? false);
  }

  isFollowBusy(userId: string): boolean {
    return this.store.followBusyIds?.().has(userId) ?? false;
  }

  onToggleFollow(account: UserSummaryResponse | ConnectionUserResponse): void {
    this.store.toggleConnectionFollow?.(account, !this.isFollowing(account));
  }

  onOpenProfile(account: UserSummaryResponse | ConnectionUserResponse): void {
    this.store.openConnectionProfile?.(account);
  }

  initialsFor(name: string): string {
    return profileInitials(name);
  }

  languageLabel(code: string): string {
    return code ? displayLanguageName(code) : '';
  }
}
