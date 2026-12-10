import { Component, input, output } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import type { PrebuiltQuizPack, QuizPackLanguageCode } from '../../../data-access/quiz-packs';
import { QUIZ_PACK_LANGUAGES } from '../../../utils/engagement-studio-content.utils';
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
  imports: [EngagementIcon, MatButtonToggleModule, MatIconModule],
  template: `
    @if (selectedOnly()) {
      @if (selectedPack(); as pack) {
        <button
          type="button"
          class="studio-mode-card studio-selected-pack"
          (click)="browseRequested.emit()"
        >
          <app-engagement-icon [kind]="iconKind(pack)" size="md" />
          <span class="studio-mode-copy">
            <strong [attr.lang]="pack.languageCode" dir="auto">{{ pack.title }}</strong>
            <small>{{ pack.items.length }} questions · {{ pack.languageCode.toUpperCase() }}</small>
          </span>
          <span class="studio-selected-pack-action">Change</span>
        </button>
      }
    } @else {
      <div class="studio-quiz-pack-browser">
        <div class="studio-quiz-language-control">
          <span class="studio-field-label" id="quizPackBrowserLanguageLabel">Language</span>
          <mat-button-toggle-group
            [value]="selectedLanguage()"
            (change)="languageChange.emit($event.value)"
            aria-labelledby="quizPackBrowserLanguageLabel"
            hideSingleSelectionIndicator
          >
            @for (language of languages; track language.code) {
              <mat-button-toggle [value]="language.code" [attr.aria-label]="language.label">
                {{ language.shortLabel }}
              </mat-button-toggle>
            }
          </mat-button-toggle-group>
        </div>
        <div
          class="studio-mode-grid studio-quiz-pack-grid"
          [attr.dir]="selectedLanguage() === 'ar' ? 'rtl' : 'ltr'"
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
                  <span class="studio-pack-count" dir="ltr">{{ pack.items.length }} questions</span>
                </small>
              </span>
            </button>
          }
        </div>
      </div>
    }
  `,
})
export class EngagementStudioQuizPacks {
  readonly packs = input.required<readonly PrebuiltQuizPack[]>();
  readonly selectedLanguage = input.required<QuizPackLanguageCode>();
  readonly selectedPackId = input.required<string | null>();
  readonly suggestedPackId = input<string | null>(null);
  readonly selectedOnly = input(false);
  readonly packSelect = output<string>();
  readonly languageChange = output<QuizPackLanguageCode>();
  readonly browseRequested = output<void>();

  readonly languages = QUIZ_PACK_LANGUAGES;

  selectedPack(): PrebuiltQuizPack | null {
    return this.packs().find((pack) => pack.id === this.selectedPackId()) ?? null;
  }

  iconKind(pack: PrebuiltQuizPack): EngagementIconKind | string {
    return PACK_ICON_KINDS[pack.seriesId] ?? pack.categoryId;
  }
}
