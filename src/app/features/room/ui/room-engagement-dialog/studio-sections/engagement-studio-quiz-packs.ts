import { Component, computed, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { PrebuiltQuizPack, QuizPackLanguageCode } from '../../../data-access/quiz-packs';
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
  imports: [EngagementIcon, MatIconModule],
  template: `
    @if (selectedPack(); as pack) {
      <div
        class="studio-mode-card studio-quiz-pack-card is-selected studio-current-pack-card"
        [attr.data-pack]="pack.id"
        [attr.dir]="pack.languageCode === 'ar' ? 'rtl' : 'ltr'"
        role="status"
      >
        <span class="studio-quiz-pack-head">
          <app-engagement-icon [kind]="iconKind(pack)" size="md" />
        </span>
        <span class="studio-mode-copy">
          <span class="studio-mode-title-row">
            <strong [attr.lang]="pack.languageCode" dir="auto">{{ pack.title }}</strong>
          </span>
          <small class="studio-pack-count" dir="ltr">{{ pack.items.length }} questions</small>
        </span>
        <mat-icon class="studio-mode-check" aria-hidden="true">check</mat-icon>
        <span class="sr-only" lang="en" dir="ltr">Selected pack</span>
      </div>
    }

    @if (packs().length > 1) {
      <details class="studio-optional-disclosure studio-pack-browser">
        <summary class="studio-optional-summary">
          <span class="studio-optional-title">Browse packs</span>
          <span class="studio-optional-meta">{{ packs().length }} available</span>
          <mat-icon class="studio-disclosure-icon" aria-hidden="true">expand_more</mat-icon>
        </summary>
        <div class="studio-optional-body">
          <div
            class="studio-mode-grid studio-quiz-pack-grid"
            role="group"
            aria-label="Ready-made quizzes"
          >
            @for (pack of packs(); track pack.id) {
              @let isSelected = selectedPackId() === pack.id;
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
                    @if (isSelected) {
                      <mat-icon class="studio-mode-check" aria-hidden="true">check</mat-icon>
                    }
                    @if (suggestedPackId() === pack.id) {
                      <span class="studio-rec-tag">Suggested</span>
                    }
                  </span>
                  <small class="studio-quiz-pack-meta">
                    <span [attr.lang]="pack.languageCode" dir="auto">{{ pack.description }}</span>
                    <span class="studio-pack-count" dir="ltr">
                      {{ pack.items.length }} questions
                      @if (pack.languageCode !== selectedLanguage()) {
                        · {{ pack.languageCode.toUpperCase() }}
                      }
                    </span>
                  </small>
                </span>
              </button>
            }
          </div>
        </div>
      </details>
    }
  `,
})
export class EngagementStudioQuizPacks {
  readonly packs = input.required<readonly PrebuiltQuizPack[]>();
  readonly selectedLanguage = input.required<QuizPackLanguageCode>();
  readonly selectedPackId = input.required<string | null>();
  readonly suggestedPackId = input<string | null>(null);
  readonly packSelect = output<string>();
  readonly selectedPack = computed(
    () => this.packs().find((pack) => pack.id === this.selectedPackId()) ?? null,
  );

  iconKind(pack: PrebuiltQuizPack): EngagementIconKind | string {
    return PACK_ICON_KINDS[pack.seriesId] ?? pack.categoryId;
  }
}
