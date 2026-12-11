import { Component, computed, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_BOTTOM_SHEET_DATA,
  MatBottomSheet,
  MatBottomSheetRef,
} from '@angular/material/bottom-sheet';
import { MAT_DIALOG_DATA, type MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { countryNameFor } from '../../../core/utils/language-codes';
import type { HostProfileDialogData } from '../../models/profile-preview.model';
import { EngagementAchievementsService } from '../../services/engagement-achievements.service';
import { ProfileDetailsView } from '../../../features/profile/ui/profile-details-view/profile-details-view';
import { AvatarArt } from '../avatar-art/avatar-art';
import { MatchReasons } from '../match-reasons/match-reasons';
import { profilePreviewLanguages, relationshipLabel } from '../../utils/profile-preview.utils';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';

export function openHostProfileDialog(
  dialog: MatDialog,
  data: HostProfileDialogData,
  onViewOwnProfile: () => void,
  bottomSheet?: MatBottomSheet,
): void {
  const isCompactViewport =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(max-width: 39.99rem)').matches ?? window.innerWidth < 640);
  if (data.target.kind !== 'member' && bottomSheet && isCompactViewport) {
    const ref = bottomSheet.open<HostProfileDialog, HostProfileDialogData, string>(
      HostProfileDialog,
      {
        data,
        panelClass: 'host-profile-bottom-sheet',
      },
    );
    ref.afterDismissed().subscribe((action) => {
      if (data.isYou && action === 'view-profile') onViewOwnProfile();
    });
    return;
  }
  const ref = dialog.open<HostProfileDialog, HostProfileDialogData, string>(HostProfileDialog, {
    width: 'min(760px, calc(100vw - 48px))',
    maxWidth: 'calc(100vw - 32px)',
    maxHeight: 'calc(100dvh - 48px)',
    panelClass: ['SadaFM-dialog', 'host-profile-dialog-panel'],
    data,
  });
  ref.afterClosed().subscribe((action) => {
    if (data.isYou && action === 'view-profile') {
      onViewOwnProfile();
    }
  });
}

@Component({
  selector: 'app-host-profile-dialog',
  imports: [MatButtonModule, MatIconModule, AvatarArt, MatchReasons, ProfileDetailsView],
  templateUrl: './host-profile-dialog.html',
  styleUrl: './host-profile-dialog.scss',
})
export class HostProfileDialog {
  readonly data =
    inject<HostProfileDialogData | null>(MAT_BOTTOM_SHEET_DATA, { optional: true }) ??
    inject<HostProfileDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<HostProfileDialog, string>, { optional: true });
  private readonly bottomSheetRef = inject(MatBottomSheetRef<HostProfileDialog, string>, {
    optional: true,
  });
  private readonly relationships = inject(SocialRelationshipStore);
  private readonly achievements = inject(EngagementAchievementsService, { optional: true });

  readonly following = computed(() =>
    this.relationships.followedByMe(this.data.profile.id, this.data.stats.followedByMe),
  );
  readonly followerCount = computed(() =>
    Math.max(
      0,
      this.data.stats.followerCount +
        Number(this.following()) -
        Number(this.data.stats.followedByMe),
    ),
  );
  readonly followBusy = computed(() => this.relationships.busyIds().has(this.data.profile.id));
  readonly alertsBusy = signal(false);
  readonly earnedBadgesCount = computed<number | null>(() =>
    this.data.isYou && this.achievements?.progress()
      ? (this.achievements.progress()?.summary.unlockedCount ?? null)
      : null,
  );
  readonly hasVisibleStats = computed(
    () =>
      this.followerCount() > 0 ||
      this.data.stats.followingCount > 0 ||
      this.earnedBadgesCount() !== null,
  );
  readonly liveAlertsMuted = resource({
    params: () =>
      !this.data.isYou && this.following() ? this.data.loadLiveAlertsMuted : undefined,
    loader: ({ params }) => params(),
  });

  readonly previewData = computed(() => {
    const { target, profile, isYou } = this.data;
    const status =
      target.kind === 'member'
        ? ''
        : [
            target.kind === 'host' ? 'Host' : target.kind === 'speaker' ? 'Speaker' : 'Listener',
            target.kind === 'listener' ? 'In audience' : target.muted ? 'Muted' : 'On mic',
            ...(isYou ? ['You'] : []),
          ].join(' · ');
    return {
      status,
      name: profile.displayName,
      username: profile.username,
      location: countryNameFor(profile.countryCode),
      bio: profile.bio?.trim() ?? '',
      avatarUrl: profile.avatarUrl ?? null,
      initial: profile.displayName.charAt(0).toUpperCase(),
      langs: profilePreviewLanguages(profile),
      relationship: isYou ? '' : relationshipLabel(this.following(), this.data.stats.followsMe),
    };
  });

  close(action?: string): void {
    this.bottomSheetRef?.dismiss(action);
    this.dialogRef?.close(action);
  }

  async onToggleLiveAlerts(): Promise<void> {
    const update = this.data.onLiveAlertsMutedChange;
    if (
      !update ||
      !this.following() ||
      this.followBusy() ||
      this.alertsBusy() ||
      !this.liveAlertsMuted.hasValue()
    )
      return;
    const previous = this.liveAlertsMuted.value();
    this.alertsBusy.set(true);
    this.liveAlertsMuted.set(!previous);
    try {
      if (!(await update(!previous))) this.liveAlertsMuted.set(previous);
    } finally {
      this.alertsBusy.set(false);
    }
  }

  async onToggleFollow(): Promise<void> {
    const toggle = this.data.onToggleFollow;
    if (!toggle || this.followBusy() || this.alertsBusy()) return;
    const next = !this.following();
    await toggle(next);
  }
}
