import { Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { EngagementMode } from '../../../../../shared/models/voice-room.model';
import { EngagementIcon } from '../../engagement-icon/engagement-icon';

export interface StudioGameOption {
  readonly mode: EngagementMode | 'POLL';
  readonly icon: string;
  readonly title: string;
  readonly tagline: string;
}

export const STUDIO_GAME_OPTIONS: readonly StudioGameOption[] = [
  {
    mode: 'HOT_SEAT',
    icon: 'local_fire_department',
    title: 'Hot seat',
    tagline: 'One prompt, pass the mic',
  },
  {
    mode: 'TWO_TRUTHS',
    icon: 'psychology',
    title: 'Two truths',
    tagline: '2 true, 1 bluff',
  },
  {
    mode: 'QUIZ_ROUND',
    icon: 'quiz',
    title: 'Quick quiz',
    tagline: 'Quick questions, play in a chain',
  },
  {
    mode: 'WORD_CHALLENGE',
    icon: 'lightbulb',
    title: 'Word clue',
    tagline: 'Guess from the clue',
  },
  {
    mode: 'FINISH_SENTENCE',
    icon: 'edit_note',
    title: 'Story chain',
    tagline: 'One line at a time',
  },
  {
    mode: 'POLL',
    icon: 'bar_chart',
    title: 'Poll',
    tagline: "Hear everyone's opinion",
  },
];

@Component({
  selector: 'app-engagement-studio-game-picker',
  imports: [EngagementIcon, MatIconModule],
  template: `
    <div class="studio-mode-grid" role="group" aria-label="Choose an activity">
      @for (game of games(); track game.mode) {
        @let isRecommended = recommendedMode() === game.mode;
        @let isSelected = selectedMode() === game.mode;
        <button
          type="button"
          class="studio-mode-card"
          [attr.data-mode]="game.mode"
          [class.is-selected]="isSelected"
          [attr.aria-pressed]="isSelected"
          (click)="modeSelect.emit(game.mode)"
        >
          <app-engagement-icon [kind]="game.mode" size="lg" [selected]="isSelected" />
          <span class="studio-mode-copy">
            <span class="studio-mode-title-row">
              <strong>{{ game.title }}</strong>
              @if (isSelected) {
                <mat-icon class="studio-mode-check" aria-hidden="true">check</mat-icon>
              } @else if (isRecommended) {
                <span class="studio-rec-tag">Suggested</span>
              }
            </span>
            <small>{{ game.tagline }}</small>
          </span>
        </button>
      }
    </div>
  `,
})
export class EngagementStudioGamePicker {
  readonly games = input.required<readonly StudioGameOption[]>();
  readonly selectedMode = input.required<EngagementMode | 'POLL'>();
  readonly recommendedMode = input.required<EngagementMode>();
  readonly modeSelect = output<EngagementMode | 'POLL'>();
}
