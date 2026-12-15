import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { EngagementMode } from '../../../../../shared/models/voice-room.model';
import { EngagementIcon } from '../../engagement-icon/engagement-icon';

export interface StudioGameOption {
  readonly mode: EngagementMode | 'POLL';
  readonly title: string;
  readonly tagline: string;
}

export const STUDIO_GAME_OPTIONS: readonly StudioGameOption[] = [
  { mode: 'QUIZ_ROUND', title: 'Quick quiz', tagline: 'Test your knowledge' },
  { mode: 'POLL', title: 'Poll', tagline: 'Ask the room' },
  { mode: 'HOT_SEAT', title: 'Hot seat', tagline: 'Take turns speaking' },
  { mode: 'WORD_CHALLENGE', title: 'Word clue', tagline: 'Guess the word' },
  { mode: 'FINISH_SENTENCE', title: 'Story chain', tagline: 'Build a story together' },
  { mode: 'TWO_TRUTHS', title: 'Two truths & a lie', tagline: 'Get to know each other' },
];

@Component({
  selector: 'app-engagement-studio-game-picker',
  imports: [EngagementIcon, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="studio-game-catalog" aria-label="Choose an activity">
      @for (game of games; track game.mode) {
        <li>
          <button
            type="button"
            class="studio-game-catalog-row"
            [attr.data-mode]="game.mode"
            (click)="modeSelect.emit(game.mode)"
          >
            <app-engagement-icon [kind]="game.mode" size="md" />
            <span class="studio-mode-copy">
              <strong>{{ game.title }}</strong>
              <small>{{ game.tagline }}</small>
            </span>
            <mat-icon class="catalog-chevron" aria-hidden="true">chevron_right</mat-icon>
          </button>
        </li>
      }
    </ul>
  `,
})
export class EngagementStudioGamePicker {
  readonly games = STUDIO_GAME_OPTIONS;
  readonly modeSelect = output<EngagementMode | 'POLL'>();
}
