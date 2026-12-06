import type {
  DifficultyFilter,
  EngagementDifficulty,
} from '../../models/engagement-suggestion.model';
import {
  countByDifficulty,
  filterItemsByDifficulty,
  groupItemsByDifficulty,
  type DifficultyBucket,
  type WordChainItem,
} from '../../utils/engagement-categories';
import type { QuizPackLanguageCode } from '../quiz-packs/quiz-pack.model';
import type {
  AnyGamePack,
  GamePackItemBase,
  WordClueGamePack,
} from './game-pack.model';

export function selectGamePacks<TPack extends AnyGamePack>(
  packs: readonly TPack[],
  languageCode: QuizPackLanguageCode,
): readonly TPack[] {
  return packs.filter((pack) => pack.languageCode === languageCode);
}

export function suggestGamePackIdForRoom<TPack extends AnyGamePack>(
  packs: readonly TPack[],
  languageCode: QuizPackLanguageCode,
  roomTitle: string,
  roomTopic: string,
  practiseLang: string,
): string | null {
  const localized = selectGamePacks(packs, languageCode);
  if (localized.length === 0) return null;
  const haystack = `${roomTitle} ${roomTopic} ${practiseLang}`.toLowerCase();
  for (const pack of localized) {
    if (pack.keywords.some((kw) => haystack.includes(kw))) {
      return pack.id;
    }
  }
  return null;
}

export function filterGamePackItems<TItem extends GamePackItemBase>(
  items: readonly TItem[],
  difficultyFilter: DifficultyFilter,
): readonly TItem[] {
  return filterItemsByDifficulty(items, difficultyFilter);
}

export function countGamePackItemsByDifficulty<TItem extends GamePackItemBase>(
  items: readonly TItem[],
): Readonly<Record<EngagementDifficulty, number>> {
  return countByDifficulty(items);
}

export function groupGamePackItemsByDifficulty<TItem extends GamePackItemBase>(
  items: readonly TItem[],
  difficultyFilter: DifficultyFilter = 'all',
): readonly DifficultyBucket<TItem>[] {
  return groupItemsByDifficulty(filterItemsByDifficulty(items, difficultyFilter));
}

export function wordChainItemsFromGamePack(
  pack: WordClueGamePack | null,
  difficultyFilter: DifficultyFilter,
): readonly WordChainItem[] {
  if (!pack) return [];
  return filterItemsByDifficulty(pack.items, difficultyFilter).map((item) => ({
    id: item.id,
    prompt: item.clue,
    answerText: item.answerText,
    categoryId: pack.categoryId,
    categoryLabel: item.categoryLabel ?? pack.categoryLabel,
    difficulty: item.difficulty,
  }));
}
