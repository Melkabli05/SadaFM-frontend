import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { EngagementAchievementsService } from '../../../../shared/services/engagement-achievements.service';
import type {
  EngagementBadgeCategory,
  EvaluatedEngagementBadge,
} from '../../../../shared/utils/engagement-badges.utils';

export type AchievementFilter = 'all' | EngagementBadgeCategory;

const FILTER_OPTIONS: readonly { readonly id: AchievementFilter; readonly label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'word_clues', label: 'Words' },
  { id: 'consistency', label: 'Room' },
];

@Component({
  selector: 'app-profile-achievements',
  imports: [MatButtonToggleModule, MatIconModule],
  templateUrl: './profile-achievements.html',
  styleUrl: './profile-achievements.scss',
})
export class ProfileAchievements {
  private readonly achievements = inject(EngagementAchievementsService);

  readonly filterOptions = FILTER_OPTIONS;
  readonly activeFilter = signal<AchievementFilter>('all');

  readonly summary = this.achievements.summary;
  readonly badges = this.achievements.badges;

  readonly filteredBadges = computed<readonly EvaluatedEngagementBadge[]>(() => {
    const filter = this.activeFilter();
    const list = this.badges();
    return filter === 'all' ? list : list.filter((item) => item.definition.category === filter);
  });

  setFilter(filter: AchievementFilter): void {
    this.activeFilter.set(filter);
  }
}
