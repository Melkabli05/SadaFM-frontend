import { signal } from '@angular/core';
import type { HotSeatGamePack, HotSeatPackItem } from '../data-access/game-packs';
import type { DifficultyFilter } from '../models/engagement-suggestion.model';
import { createEngagementGamePackView } from './engagement-game-pack-view.utils';

function item(id: string, difficulty: HotSeatPackItem['difficulty']): HotSeatPackItem {
  return { id, difficulty, prompt: `Prompt ${id}` };
}

function pack(items: readonly HotSeatPackItem[]): HotSeatGamePack {
  return {
    id: 'coffee',
    seriesId: 'coffee',
    mode: 'HOT_SEAT',
    languageCode: 'en',
    title: 'Coffee',
    description: '',
    categoryId: 'daily_life',
    categoryLabel: 'Daily Life',
    keywords: [],
    items,
  };
}

describe('engagement-game-pack-view.utils', () => {
  it('derives counts, groups, and items from the same difficulty filter', () => {
    const selectedPack = signal<HotSeatGamePack | null>(
      pack([item('easy-1', 'easy'), item('medium-1', 'medium'), item('hard-1', 'hard')]),
    );
    const selectedDifficulty = signal<DifficultyFilter>('all');
    const view = createEngagementGamePackView(selectedPack, selectedDifficulty);

    expect(view.difficultyCounts()).toEqual({ easy: 1, medium: 1, hard: 1 });
    expect(view.groups().map(({ difficulty, items }) => [difficulty, items.length])).toEqual([
      ['easy', 1],
      ['medium', 1],
      ['hard', 1],
    ]);
    expect(view.filteredItems()).toHaveLength(3);

    selectedDifficulty.set('hard');
    expect(view.groups().map(({ difficulty }) => difficulty)).toEqual(['hard']);
    expect(view.filteredItems().map(({ id }) => id)).toEqual(['hard-1']);
    expect(view.difficultyCounts()).toEqual({ easy: 1, medium: 1, hard: 1 });
  });

  it('keeps an empty selection empty and refreshes when a pack is selected', () => {
    const selectedPack = signal<HotSeatGamePack | null>(null);
    const view = createEngagementGamePackView(selectedPack, signal<DifficultyFilter>('all'));

    expect(view.difficultyCounts()).toBeNull();
    expect(view.groups()).toEqual([]);
    expect(view.filteredItems()).toEqual([]);

    selectedPack.set(pack([item('easy-1', 'easy')]));
    expect(view.difficultyCounts()).toEqual({ easy: 1, medium: 0, hard: 0 });
    expect(view.filteredItems().map(({ id }) => id)).toEqual(['easy-1']);
  });
});
