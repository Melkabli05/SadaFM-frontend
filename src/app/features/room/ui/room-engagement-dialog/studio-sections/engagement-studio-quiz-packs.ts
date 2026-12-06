import { Component, input, output } from '@angular/core';
import type {
  PrebuiltQuizPack,
  QuizPackLanguageCode,
} from '../../../data-access/quiz-packs';
import { EngagementIcon, type EngagementIconKind } from '../../engagement-icon/engagement-icon';

const PACK_ICON_KINDS: Readonly<Record<string, EngagementIconKind>> = {
  'capital-cities': 'PACK_CAPITALS',
  'flag-clues': 'PACK_FLAGS',
  landmarks: 'PACK_LANDMARKS',
  'everyday-english': 'PACK_ENGLISH',
  'food-around-world': 'PACK_FOOD',
  'everyday-science': 'PACK_SCIENCE',
};

@Component({
  selector: 'app-engagement-studio-quiz-packs',
  imports: [EngagementIcon],
  template: `
    <div
      class="studio-mode-grid studio-quiz-pack-grid"
      role="group"
      aria-label="Ready-made quizzes"
    >
      @for (pack of packs(); track pack.id) {
        @let isSelected = selectedPackId() === pack.id;
        @let isSuggested = suggestedPackId() === pack.id;
        <button
          type="button"
          class="studio-mode-card studio-quiz-pack-card"
          [attr.data-pack]="pack.id"
          [class.is-selected]="isSelected"
          [attr.aria-pressed]="isSelected"
          [attr.aria-label]="
            pack.title + ', ' + pack.items.length + ' questions. ' + pack.description
          "
          (click)="packSelect.emit(pack.id)"
        >
          <span class="studio-quiz-pack-head">
            <app-engagement-icon [kind]="iconKind(pack)" size="md" />
          </span>
          <span class="studio-mode-copy">
            <span class="studio-mode-title-row">
              <strong [attr.lang]="pack.languageCode" dir="auto">{{ pack.title }}</strong>
              @if (isSuggested) {
                <span class="studio-rec-tag">Suggested</span>
              }
            </span>
            <small class="studio-quiz-pack-meta" [attr.lang]="pack.languageCode" dir="auto">
              {{ pack.items.length }} Q
              @if (pack.languageCode !== selectedLanguage()) {
                · {{ pack.languageCode.toUpperCase() }}
              }
              · {{ pack.description }}
            </small>
          </span>
        </button>
      }
    </div>
  `,
})
export class EngagementStudioQuizPacks {
  readonly packs = input.required<readonly PrebuiltQuizPack[]>();
  readonly selectedLanguage = input.required<QuizPackLanguageCode>();
  readonly selectedPackId = input.required<string | null>();
  readonly suggestedPackId = input<string | null>(null);
  readonly packSelect = output<string>();

  iconKind(pack: PrebuiltQuizPack): EngagementIconKind | string {
    return PACK_ICON_KINDS[pack.seriesId] ?? pack.categoryId;
  }
}
