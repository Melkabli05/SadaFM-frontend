import { signal } from '@angular/core';
import type { QuizPackLanguageCode } from '../data-access/quiz-packs';
import type { HotSeatGamePack } from '../data-access/game-packs';
import { createLocalizedGamePackSelection } from './localized-game-pack-selection.utils';

function pack(
  id: string,
  languageCode: QuizPackLanguageCode,
  keywords: readonly string[],
): HotSeatGamePack {
  return {
    id,
    seriesId: id,
    mode: 'HOT_SEAT',
    languageCode,
    title: id,
    description: '',
    categoryId: 'daily_life',
    categoryLabel: 'Daily Life',
    keywords,
    items: [],
  };
}

describe('localized-game-pack-selection.utils', () => {
  it('filters by room language, suggests by room context, and honors a user selection', () => {
    const languageCode = signal<QuizPackLanguageCode>('en');
    const selection = createLocalizedGamePackSelection(
      [
        pack('coffee-en', 'en', ['coffee']),
        pack('general-en', 'en', []),
        pack('coffee-fr', 'fr', ['coffee']),
      ],
      {
        languageCode,
        roomTitle: signal('Coffee talk'),
        roomTopic: signal(''),
        practiseLang: signal('English'),
      },
    );

    expect(selection.packs().map(({ id }) => id)).toEqual(['coffee-en', 'general-en']);
    expect(selection.suggestedPackId()).toBe('coffee-en');
    expect(selection.selectedPack()?.id).toBe('coffee-en');

    selection.setSelectedPackId('general-en');
    expect(selection.selectedPack()?.id).toBe('general-en');

    selection.setSelectedPackId(null);
    expect(selection.selectedPack()?.id).toBe('coffee-en');
  });

  it('updates the localized pack list and falls back when the suggestion is absent', () => {
    const languageCode = signal<QuizPackLanguageCode>('en');
    const selection = createLocalizedGamePackSelection(
      [pack('general-en', 'en', []), pack('general-fr', 'fr', [])],
      {
        languageCode,
        roomTitle: signal('Open conversation'),
        roomTopic: signal(''),
        practiseLang: signal(''),
      },
    );

    expect(selection.selectedPack()?.id).toBe('general-en');
    languageCode.set('fr');
    expect(selection.packs().map(({ id }) => id)).toEqual(['general-fr']);
    expect(selection.selectedPack()?.id).toBe('general-fr');
  });
});
