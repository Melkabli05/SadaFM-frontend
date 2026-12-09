import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { EngagementAchievementsService } from '../../../../shared/services/engagement-achievements.service';
import type {
  EngagementBadgeCategory,
  EngagementProgressBadge,
} from '../../../../shared/models/engagement-gamification.model';

export type AchievementFilter = 'all' | EngagementBadgeCategory;

const FILTER_OPTIONS: readonly { readonly id: AchievementFilter; readonly label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'word_clues', label: 'Words' },
  { id: 'consistency', label: 'Room' },
];

@Component({
  selector: 'app-profile-achievements',
  imports: [MatButtonModule, MatButtonToggleModule, MatIconModule],
  templateUrl: './profile-achievements.html',
  styleUrl: './profile-achievements.scss',
})
export class ProfileAchievements {
  private readonly achievements = inject(EngagementAchievementsService);

  readonly filterOptions = FILTER_OPTIONS;
  readonly activeFilter = signal<AchievementFilter>('all');
  readonly expanded = signal(false);

  readonly loading = this.achievements.loading;
  readonly hasError = this.achievements.hasError;
  readonly summary = this.achievements.summary;
  readonly badges = this.achievements.badges;

  readonly earnedBadges = computed<readonly EngagementProgressBadge[]>(() =>
    this.badges().filter((item) => item.unlocked),
  );

  readonly visibleBadges = computed<readonly EngagementProgressBadge[]>(() => {
    if (!this.expanded()) {
      return this.earnedBadges();
    }
    const filter = this.activeFilter();
    const list = this.badges();
    return filter === 'all' ? list : list.filter((item) => item.category === filter);
  });

  toggleExpanded(): void {
    this.expanded.update((open) => !open);
  }

  setFilter(filter: AchievementFilter): void {
    this.activeFilter.set(filter);
  }
}
