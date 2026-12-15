import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import type { PrebuiltQuizPack, QuizPackLanguageCode } from '../../../data-access/quiz-packs';
import {
  FilterChipRow,
  type FilterChipOption,
} from '../../../../../shared/ui/filter-chip-row/filter-chip-row';
import { SearchField } from '../../../../../shared/ui/search-field/search-field';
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
  imports: [EngagementIcon, MatButtonToggleModule, MatIconModule, SearchField, FilterChipRow],
  changeDetection: ChangeDetectionStrategy.OnPush,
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
          <mat-icon class="studio-selected-pack-action" aria-hidden="true">chevron_right</mat-icon>
        </button>
      }
    } @else {
      <div class="studio-quiz-pack-browser studio-pack-catalog">
        <app-search-field
          label="Search question packs"
          placeholder="Search question packs"
          inputId="quizPackSearch"
          [maxLength]="60"
          [value]="query()"
          (valueChange)="query.set($event)"
        />
        <div class="studio-quiz-language-control studio-quiz-language-control--connected">
          <span class="studio-field-label" id="quizPackBrowserLanguageLabel">Language</span>
          <mat-button-toggle-group
            class="studio-connected-toggle studio-connected-toggle--three"
            [value]="selectedLanguage()"
            (change)="languageChange.emit($event.value)"
            aria-labelledby="quizPackBrowserLanguageLabel"
            hideSingleSelectionIndicator
          >
            @for (language of languages; track language.code) {
              <mat-button-toggle [value]="language.code" [aria-label]="language.label">
                <span class="studio-option-label">{{ language.shortLabel }}</span>
              </mat-button-toggle>
            }
          </mat-button-toggle-group>
        </div>
        @if (topicOptions().length > 2) {
          <app-filter-chip-row
            [options]="topicOptions()"
            [value]="activeTopic()"
            ariaLabel="Question pack topics"
            (valueChange)="topic.set($event)"
          />
        }
        <div
          class="studio-mode-grid studio-quiz-pack-grid"
          [attr.dir]="selectedLanguage() === 'ar' ? 'rtl' : 'ltr'"
          role="group"
          aria-label="Ready-made quizzes"
        >
          @for (pack of visiblePacks(); track pack.id) {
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
          } @empty {
            <p class="studio-hint-note" role="status">No question packs match.</p>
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
  readonly query = signal('');
  readonly topic = signal('');
  readonly topicOptions = computed<readonly FilterChipOption[]>(() => {
    const packs = this.packs();
    const byCategory = new Map<string, string>();
    for (const pack of packs) {
      if (!byCategory.has(pack.categoryId)) byCategory.set(pack.categoryId, pack.categoryLabel);
    }
    const suggested = packs.some((pack) => pack.id === this.suggestedPackId());
    return [
      { value: '', label: suggested ? 'For this room' : 'All topics' },
      ...Array.from(byCategory, ([value, label]) => ({ value, label })),
    ];
  });
  readonly activeTopic = computed(() => {
    const topic = this.topic();
    const options = this.topicOptions();
    return options.length > 2 && options.some(({ value }) => value === topic) ? topic : '';
  });
  readonly visiblePacks = computed(() => {
    const query = this.query().trim().toLocaleLowerCase();
    const topic = this.activeTopic();
    const matches = this.packs().filter(
      (pack) =>
        (!topic || pack.categoryId === topic) &&
        (!query ||
          [pack.title, pack.categoryLabel, pack.description].some((text) =>
            text.toLocaleLowerCase().includes(query),
          )),
    );
    const suggested = matches.find((pack) => pack.id === this.suggestedPackId());
    return suggested ? [suggested, ...matches.filter((pack) => pack !== suggested)] : matches;
  });

  selectedPack(): PrebuiltQuizPack | null {
    return this.packs().find((pack) => pack.id === this.selectedPackId()) ?? null;
  }

  iconKind(pack: PrebuiltQuizPack): EngagementIconKind | string {
    return PACK_ICON_KINDS[pack.seriesId] ?? pack.categoryId;
  }
}
