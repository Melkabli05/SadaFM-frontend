import { Component, input, output } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import type {
  DifficultyFilter,
  EngagementDifficulty,
} from '../../../models/engagement-suggestion.model';

interface DifficultyOption {
  readonly value: DifficultyFilter;
  readonly label: string;
}

const DIFFICULTY_OPTIONS: readonly DifficultyOption[] = [
  { value: 'all', label: 'All' },
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];

@Component({
  selector: 'app-engagement-studio-difficulty-bar',
  imports: [MatButtonToggleModule],
  styleUrl: './engagement-studio-difficulty-bar.scss',
  template: `
    <div class="studio-difficulty-bar">
      <span class="studio-field-label" [attr.id]="labelId()">Difficulty</span>
      <mat-button-toggle-group
        class="studio-difficulty-toggle"
        [value]="selected()"
        (change)="difficultyChange.emit($event.value)"
        [attr.aria-labelledby]="labelId()"
        hideSingleSelectionIndicator
      >
        @for (option of options; track option.value) {
          @let itemCount = countFor(option.value);
          <mat-button-toggle
            [value]="option.value"
            [attr.data-difficulty-filter]="option.value"
            [disabled]="option.value !== 'all' && itemCount === 0"
          >
            <span class="studio-difficulty-btn-inner">
              @if (option.value !== 'all') {
                <span
                  class="studio-difficulty-dot"
                  [attr.data-difficulty]="option.value"
                  aria-hidden="true"
                ></span>
              }
              <span>{{ option.label }}</span>
              @if (itemCount !== null) {
                <span class="studio-difficulty-count">{{ itemCount }}</span>
              }
            </span>
          </mat-button-toggle>
        }
      </mat-button-toggle-group>
    </div>
  `,
})
export class EngagementStudioDifficultyBar {
  readonly selected = input.required<DifficultyFilter>();
  readonly counts = input<Readonly<Record<EngagementDifficulty, number>> | null>(null);
  readonly labelId = input('studioDifficultyLabel');
  readonly difficultyChange = output<DifficultyFilter>();

  readonly options = DIFFICULTY_OPTIONS;

  countFor(filter: DifficultyFilter): number | null {
    const counts = this.counts();
    if (!counts) return null;
    if (filter === 'all') {
      return counts.easy + counts.medium + counts.hard;
    }
    return counts[filter];
  }
}
