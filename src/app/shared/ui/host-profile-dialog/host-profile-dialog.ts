import { Component, computed, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, type MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatIconModule } from '@angular/material/icon';
import { countryNameFor, languageNameFor } from '../../../core/utils/language-codes';
import type { HostProfileDialogData } from '../../models/profile-preview.model';
import { EngagementAchievementsService } from '../../services/engagement-achievements.service';
import { AvatarArt } from '../avatar-art/avatar-art';

export function openHostProfileDialog(
  dialog: MatDialog,
  data: HostProfileDialogData,
  onViewOwnProfile: () => void,
): void {
  const ref = dialog.open<HostProfileDialog, HostProfileDialogData, string>(HostProfileDialog, {
    width: '560px',
    maxWidth: 'calc(100vw - 24px)',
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
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatDividerModule,
    MatTooltipModule,
    AvatarArt,
  ],
  templateUrl: './host-profile-dialog.html',
  styleUrl: './host-profile-dialog.scss',
})
export class HostProfileDialog {
  readonly data = inject<HostProfileDialogData>(MAT_DIALOG_DATA);
  private readonly achievements = inject(EngagementAchievementsService, { optional: true });

  readonly following = signal(this.data.stats.followedByMe);
  readonly followerCount = signal(this.data.stats.followerCount);
  readonly followBusy = signal(false);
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
    const nativeCodes = [profile.nativeLanguage, ...profile.nativeLanguages];
    const seenLanguages = new Set<string>();
    const languages = nativeCodes
      .filter((code) => {
        const key = code.trim().toLowerCase();
        if (!key || seenLanguages.has(key)) return false;
        seenLanguages.add(key);
        return true;
      })
      .map((code) => ({ name: languageNameFor(code), descriptor: 'Native' }));
    for (const entry of profile.learningLanguages) {
      const key = entry.languageCode.trim().toLowerCase();
      if (!key || seenLanguages.has(key)) continue;
      seenLanguages.add(key);
      const level = entry.proficiencyLevel
        ? `${entry.proficiencyLevel.charAt(0)}${entry.proficiencyLevel.slice(1).toLowerCase()}`
        : '';
      languages.push({
        name: languageNameFor(entry.languageCode),
        descriptor: level ? `Learning · ${level}` : 'Learning',
      });
    }
    const status =
      target.kind === 'member'
        ? isYou
          ? 'Profile · You'
          : 'Member'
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
      langs: languages,
    };
  });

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
    this.followBusy.set(true);
    try {
      const ok = await toggle(next);
      if (ok) {
        this.following.set(next);
        this.followerCount.update((count) => Math.max(0, count + (next ? 1 : -1)));
      }
    } finally {
      this.followBusy.set(false);
    }
  }
}
