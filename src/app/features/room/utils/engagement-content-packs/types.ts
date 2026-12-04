import type {
  EngagementSuggestion,
  EngagementSuggestionMode,
} from '../../models/engagement-suggestion.model';
import type { EngagementCategoryDefinition, EngagementLocale } from './category-definitions';

export const ITEMS_PER_GAME_CATEGORY = 20;

export interface GameCategoryContentPack {
  readonly categoryId: EngagementCategoryDefinition['id'];
  readonly mode: EngagementSuggestionMode;
  suggestionsFor(locale: EngagementLocale): readonly EngagementSuggestion[];
}
