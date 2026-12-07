import { computed } from '@angular/core';
import type { Signal } from '@angular/core';
import type { GamePackItemBase } from '../data-access/game-packs';
import {
  countGamePackItemsByDifficulty,
  filterGamePackItems,
  groupGamePackItemsByDifficulty,
} from '../data-access/game-packs';
import type { DifficultyFilter, EngagementDifficulty } from '../models/engagement-suggestion.model';
import type { DifficultyBucket } from './engagement-categories';

export interface EngagementGamePackView<TItem extends GamePackItemBase> {
  readonly difficultyCounts: Signal<Readonly<Record<EngagementDifficulty, number>> | null>;
  readonly groups: Signal<readonly DifficultyBucket<TItem>[]>;
  readonly filteredItems: Signal<readonly TItem[]>;
}

export function createEngagementGamePackView<TItem extends GamePackItemBase>(
  selectedPack: Signal<{ readonly items: readonly TItem[] } | null>,
  selectedDifficulty: Signal<DifficultyFilter>,
): EngagementGamePackView<TItem> {
  const items = computed(() => selectedPack()?.items ?? []);

  return {
    difficultyCounts: computed(() =>
      selectedPack() ? countGamePackItemsByDifficulty(items()) : null,
    ),
    groups: computed(() => groupGamePackItemsByDifficulty(items(), selectedDifficulty())),
    filteredItems: computed(() => filterGamePackItems(items(), selectedDifficulty())),
  };
}
