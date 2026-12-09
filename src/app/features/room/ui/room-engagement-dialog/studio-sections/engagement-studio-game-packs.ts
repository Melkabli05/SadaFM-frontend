import { Component, computed, input, output } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import type { AnyGamePack } from '../../../data-access/game-packs';
import type { QuizPackLanguageCode } from '../../../data-access/quiz-packs';
import { EngagementIcon } from '../../engagement-icon/engagement-icon';

const GAME_PACK_LANGUAGES: readonly {
  readonly code: QuizPackLanguageCode;
  readonly label: string;
  readonly shortLabel: string;
}[] = [
  { code: 'en', label: 'English', shortLabel: 'EN' },
  { code: 'fr', label: 'Français', shortLabel: 'FR' },
  { code: 'ar', label: 'العربية', shortLabel: 'AR' },
];

@Component({
  selector: 'app-engagement-studio-game-packs',
  imports: [EngagementIcon, MatButtonToggleModule, MatIconModule],
  template: `
    <div class="studio-game-packs-block">
      <div class="studio-quick-bar">
        <span class="studio-step-label">{{ heading() }}</span>
        <div class="studio-quiz-language-control">
          <span class="studio-field-label" [attr.id]="languageLabelId()">Language</span>
          <mat-button-toggle-group
            class="studio-pack-lang-toggle"
            [value]="selectedLanguage()"
            (change)="languageChange.emit($event.value)"
            [attr.aria-labelledby]="languageLabelId()"
            hideSingleSelectionIndicator
          >
            @for (language of languages; track language.code) {
              <mat-button-toggle
                [value]="language.code"
                [attr.data-pack-lang]="language.code"
                [attr.aria-label]="language.label"
              >
                {{ language.shortLabel }}
              </mat-button-toggle>
            }
          </mat-button-toggle-group>
        </div>
      </div>

      @if (selectedPack(); as pack) {
        <div
          class="studio-mode-card studio-quiz-pack-card is-selected studio-current-pack-card"
          [attr.data-game-pack]="pack.id"
          [attr.dir]="selectedLanguage() === 'ar' ? 'rtl' : 'ltr'"
          role="status"
        >
          <span class="studio-quiz-pack-head">
            <app-engagement-icon [kind]="pack.categoryId" size="md" />
          </span>
          <span class="studio-mode-copy">
            <span class="studio-mode-title-row">
              <strong [attr.lang]="pack.languageCode" dir="auto">{{ pack.title }}</strong>
            </span>
            <small class="studio-pack-count" dir="ltr">
              {{ pack.items.length }} {{ itemUnit() }}
            </small>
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
              [attr.dir]="selectedLanguage() === 'ar' ? 'rtl' : 'ltr'"
              role="group"
              [attr.aria-label]="heading()"
            >
              @for (pack of packs(); track pack.id) {
                @let isSelected = selectedPackId() === pack.id;
                <button
                  type="button"
                  class="studio-mode-card studio-game-pack-card studio-quiz-pack-card"
                  [attr.data-game-pack]="pack.id"
                  [class.is-selected]="isSelected"
                  [attr.aria-pressed]="isSelected"
                  [attr.aria-label]="
                    pack.title + ', ' + pack.items.length + ' items. ' + pack.description
                  "
                  (click)="packSelect.emit(pack.id)"
                >
                  <span class="studio-quiz-pack-head">
                    <app-engagement-icon [kind]="pack.categoryId" size="md" />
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
                        {{ pack.items.length }} {{ itemUnit() }}
                      </span>
                    </small>
                  </span>
                </button>
              }
            </div>
          </div>
        </details>
      }
    </div>
  `,
})
export class EngagementStudioGamePacks {
  readonly heading = input('Ready-made packs');
  readonly itemUnit = input('picks');
  readonly languageLabelId = input('studioGamePackLanguageLabel');
  readonly packs = input.required<readonly AnyGamePack[]>();
  readonly selectedLanguage = input.required<QuizPackLanguageCode>();
  readonly selectedPackId = input.required<string | null>();
  readonly suggestedPackId = input<string | null>(null);

  readonly languageChange = output<QuizPackLanguageCode>();
  readonly packSelect = output<string>();

  readonly languages = GAME_PACK_LANGUAGES;
  readonly selectedPack = computed(
    () => this.packs().find((pack) => pack.id === this.selectedPackId()) ?? null,
  );
}
