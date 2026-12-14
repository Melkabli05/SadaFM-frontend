import { Component, computed, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { EmptyState } from '../../../../shared/ui/empty-state/empty-state';
import { SectionHeader } from '../../../../shared/ui/section-header/section-header';
import {
  SegmentedControl,
  type SegmentedOption,
} from '../../../../shared/ui/segmented-control/segmented-control';
import { EngagementAchievementsService } from '../../../../shared/services/engagement-achievements.service';
import type {
  EngagementBadgeCategory,
  EngagementProgressBadge,
} from '../../../../shared/models/engagement-gamification.model';

export type AchievementFilter = 'all' | 'earned' | EngagementBadgeCategory;

const FILTER_OPTIONS: readonly SegmentedOption<AchievementFilter>[] = [
  { value: 'all', label: 'All', id: 'achievementFilter-all' },
  { value: 'earned', label: 'Earned', id: 'achievementFilter-earned' },
  { value: 'word_clues', label: 'Words', id: 'achievementFilter-word_clues' },
  { value: 'consistency', label: 'Room', id: 'achievementFilter-consistency' },
];

@Component({
  selector: 'app-profile-achievements',
  imports: [
    MatButtonModule,
    SegmentedControl,
    MatIconModule,
    RouterLink,
    EmptyState,
    SectionHeader,
  ],
  templateUrl: './profile-achievements.html',
  styleUrl: './profile-achievements.scss',
})
export class ProfileAchievements {
  private readonly achievements = inject(EngagementAchievementsService);

  readonly filterOptions = FILTER_OPTIONS;
  readonly activeFilter = signal<AchievementFilter>('all');
  readonly selectedBadge = signal<EngagementProgressBadge | null>(null);
  readonly gallery = input(false);

  readonly loading = this.achievements.loading;
  readonly hasError = this.achievements.hasError;
  readonly progress = this.achievements.progress;
  readonly summary = this.achievements.summary;
  readonly badges = this.achievements.badges;

  readonly earnedBadges = computed<readonly EngagementProgressBadge[]>(() =>
    this.badges().filter((item) => item.unlocked),
  );

  readonly orderedBadges = computed<readonly EngagementProgressBadge[]>(() =>
    [...this.badges()].sort(
      (first, second) =>
        Number(second.unlocked) - Number(first.unlocked) ||
        second.progressPercent - first.progressPercent,
    ),
  );

  readonly previewBadges = computed<readonly EngagementProgressBadge[]>(() => {
    return this.earnedBadges().slice(0, 3);
  });

  readonly visibleBadges = computed<readonly EngagementProgressBadge[]>(() => {
    if (!this.gallery()) return this.previewBadges();
    const filter = this.activeFilter();
    const list = this.orderedBadges();
    if (filter === 'all') return list;
    if (filter === 'earned') return list.filter((item) => item.unlocked);
    return list.filter((item) => item.category === filter);
  });

  setFilter(filter: AchievementFilter): void {
    this.activeFilter.set(filter);
    this.selectedBadge.set(null);
  }

  selectBadge(badge: EngagementProgressBadge): void {
    this.selectedBadge.update((selected) => (selected?.id === badge.id ? null : badge));
  }
}
