import { Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { PrebuiltQuizPack } from '../../../data-access/quiz-packs';

@Component({
  selector: 'app-engagement-studio-quiz-packs',
  imports: [MatIconModule],
  template: `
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
          data-mode="QUIZ_ROUND"
          [class.is-selected]="isSelected"
          [attr.aria-pressed]="isSelected"
          [attr.aria-label]="
            pack.title + ', ' + pack.items.length + ' questions. ' + pack.description
          "
          (click)="packSelect.emit(pack.id)"
        >
          <span class="studio-quiz-pack-icon" aria-hidden="true">
            <mat-icon>{{ pack.icon }}</mat-icon>
          </span>
          <span class="studio-mode-copy">
            <span class="studio-quiz-pack-title-row">
              <strong [attr.lang]="pack.languageCode" dir="auto">{{ pack.title }}</strong>
              <span class="studio-quiz-pack-language">{{ pack.languageCode.toUpperCase() }}</span>
              <span class="studio-quiz-pack-count">{{ pack.items.length }} questions</span>
            </span>
            <small [attr.lang]="pack.languageCode" dir="auto">{{ pack.description }}</small>
          </span>
        </button>
      }
    </div>
  `,
})
export class EngagementStudioQuizPacks {
  readonly packs = input.required<readonly PrebuiltQuizPack[]>();
  readonly selectedPackId = input.required<string | null>();
  readonly packSelect = output<string>();
}
