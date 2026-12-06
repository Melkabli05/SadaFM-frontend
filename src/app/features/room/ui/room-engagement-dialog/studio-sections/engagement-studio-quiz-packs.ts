import { Component, computed, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type {
  PrebuiltQuizPack,
  QuizPackDifficulty,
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

const QUIZ_DIFFICULTY_GROUPS = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
] as const satisfies readonly { readonly id: QuizPackDifficulty; readonly label: string }[];

type QuizDifficultyGroupId = (typeof QUIZ_DIFFICULTY_GROUPS)[number]['id'];

@Component({
  selector: 'app-engagement-studio-quiz-packs',
  imports: [EngagementIcon, MatIconModule],
  template: `
    <div
      class="studio-quiz-categories studio-quiz-difficulty-groups"
      role="group"
      aria-label="Ready-made quizzes by difficulty"
    >
      @for (group of difficultyGroups(); track group.id; let first = $first) {
        @let isExpanded = isDifficultyGroupExpanded(group.id, first);
        <section class="studio-quiz-category" [class.is-expanded]="isExpanded">
          <button
            type="button"
            class="studio-quiz-category-head"
            [attr.aria-expanded]="isExpanded"
            (click)="toggleDifficultyGroup(group.id)"
          >
            <span class="studio-quiz-category-title">{{ group.label }}</span>
            <span class="studio-quiz-category-count">
              {{ group.packs.length }} {{ group.packs.length === 1 ? 'pack' : 'packs' }}
            </span>
            <mat-icon class="studio-quiz-category-chevron" aria-hidden="true">
              expand_more
            </mat-icon>
          </button>
          @if (isExpanded) {
            <div class="studio-quiz-category-body">
              <div
                class="studio-mode-grid studio-quiz-pack-grid"
                role="group"
                [attr.aria-label]="group.label + ' quizzes'"
              >
                @for (pack of group.packs; track pack.id) {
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
                      <small
                        class="studio-quiz-pack-meta"
                        [attr.lang]="pack.languageCode"
                        dir="auto"
                      >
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
            </div>
          }
        </section>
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
  readonly difficultyGroups = computed(() =>
    QUIZ_DIFFICULTY_GROUPS.map((group) => ({
      ...group,
      packs: this.packs().filter((pack) => pack.difficulty === group.id),
    })).filter((group) => group.packs.length > 0),
  );
  private readonly expandedGroupIds = signal<ReadonlySet<QuizDifficultyGroupId> | null>(null);

  isDifficultyGroupExpanded(groupId: QuizDifficultyGroupId, first: boolean): boolean {
    const expandedGroupIds = this.expandedGroupIds();
    if (expandedGroupIds) return expandedGroupIds.has(groupId);
    const selectedDifficulty = this.packs().find(
      (pack) => pack.id === this.selectedPackId(),
    )?.difficulty;
    return selectedDifficulty ? selectedDifficulty === groupId : first;
  }

  toggleDifficultyGroup(groupId: QuizDifficultyGroupId): void {
    const current =
      this.expandedGroupIds() ??
      new Set(
        this.difficultyGroups()
          .filter((group, index) => this.isDifficultyGroupExpanded(group.id, index === 0))
          .map((group) => group.id),
      );
    const next = new Set(current);
    if (next.has(groupId)) next.delete(groupId);
    else next.add(groupId);
    this.expandedGroupIds.set(next);
  }

  iconKind(pack: PrebuiltQuizPack): EngagementIconKind | string {
    return PACK_ICON_KINDS[pack.seriesId] ?? pack.categoryId;
  }
}
