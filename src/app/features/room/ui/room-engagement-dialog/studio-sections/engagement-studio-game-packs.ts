import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import type { AnyGamePack } from '../../../data-access/game-packs';
import type { QuizPackLanguageCode } from '../../../data-access/quiz-packs';
import { SearchField } from '../../../../../shared/ui/search-field/search-field';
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
  imports: [EngagementIcon, MatButtonToggleModule, MatIconModule, SearchField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="studio-game-packs-block" [class.studio-pack-catalog]="!selectedOnly()">
      @if (!selectedOnly()) {
        <div class="studio-quick-bar">
          <span class="studio-step-label">{{ heading() }}</span>
          <div class="studio-quiz-language-control studio-quiz-language-control--connected">
            <span class="studio-field-label" [attr.id]="languageLabelId()">Language</span>
            <mat-button-toggle-group
              class="studio-pack-lang-toggle studio-connected-toggle studio-connected-toggle--three"
              [value]="selectedLanguage()"
              (change)="languageChange.emit($event.value)"
              [attr.aria-labelledby]="languageLabelId()"
              hideSingleSelectionIndicator
            >
              @for (language of languages; track language.code) {
                <mat-button-toggle
                  [value]="language.code"
                  [attr.data-pack-lang]="language.code"
                  [aria-label]="language.label"
                >
                  <span class="studio-option-label">{{ language.shortLabel }}</span>
                </mat-button-toggle>
              }
            </mat-button-toggle-group>
          </div>
        </div>
      }

      @if (selectedOnly()) {
        @if (selectedPack(); as pack) {
          <button
            type="button"
            class="studio-mode-card studio-selected-pack"
            [attr.data-game-pack]="pack.id"
            (click)="browseRequested.emit()"
          >
            <app-engagement-icon [kind]="pack.categoryId" size="md" />
            <span class="studio-mode-copy">
              <strong [attr.lang]="pack.languageCode" dir="auto">{{ pack.title }}</strong>
              <small
                >{{ pack.items.length }} {{ itemUnit() }} ·
                {{ pack.languageCode.toUpperCase() }}</small
              >
            </span>
            <mat-icon class="studio-selected-pack-action" aria-hidden="true"
              >chevron_right</mat-icon
            >
          </button>
        }
      } @else {
        <app-search-field
          label="Search packs"
          [inputId]="languageLabelId() + '-search'"
          [maxLength]="60"
          [value]="query()"
          (valueChange)="query.set($event)"
        />
        <div
          class="studio-mode-grid studio-quiz-pack-grid"
          [attr.dir]="selectedLanguage() === 'ar' ? 'rtl' : 'ltr'"
          role="group"
          [attr.aria-label]="heading()"
        >
          @for (pack of visiblePacks(); track pack.id) {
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
          } @empty {
            <p class="studio-hint-note" role="status">No packs match.</p>
          }
        </div>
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
  readonly selectedOnly = input(false);

  readonly languageChange = output<QuizPackLanguageCode>();
  readonly packSelect = output<string>();
  readonly browseRequested = output<void>();

  readonly languages = GAME_PACK_LANGUAGES;
  readonly query = signal('');
  readonly visiblePacks = computed(() => {
    const query = this.query().trim().toLocaleLowerCase();
    return query
      ? this.packs().filter((pack) =>
          [pack.title, pack.description].some((text) => text.toLocaleLowerCase().includes(query)),
        )
      : this.packs();
  });

  selectedPack(): AnyGamePack | null {
    return this.packs().find((pack) => pack.id === this.selectedPackId()) ?? null;
  }
}
