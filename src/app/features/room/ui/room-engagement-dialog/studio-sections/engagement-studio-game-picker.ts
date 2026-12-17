import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { EngagementMode } from '../../../../../shared/models/voice-room.model';
import { AppButton } from '../../../../../shared/ui/app-button/app-button';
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
  imports: [AppButton, EngagementIcon, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .studio-mode-copy {
      display: grid;
      gap: 2px;
    }

    .recommendation-label {
      color: var(--mat-sys-on-surface-variant);
      font-size: var(--mat-sys-label-small-size);
      font-weight: 600;
    }

    .suggested-game {
      margin-block-end: var(--sp-xs);
      padding: 2px;
      border-radius: var(--r-l);
      background: var(--mat-sys-surface-container);
    }

    .suggested-game .studio-game-catalog-row {
      border-radius: var(--r-m);
      background: transparent;
    }

    .suggested-game .studio-game-catalog-row:hover {
      background: var(--mat-sys-surface-container-high);
    }

    .recommendation-action {
      margin: 0 var(--sp-s) var(--sp-xs);
    }
  `,
  template: `
    <ul class="studio-game-catalog" aria-label="Choose a game">
      @for (game of games(); track game.mode) {
        @let recommended = game.mode === recommendedMode();
        <li [class.suggested-game]="recommended">
          <button
            type="button"
            class="studio-game-catalog-row"
            [attr.data-mode]="game.mode"
            (click)="modeSelect.emit(game.mode)"
          >
            <app-engagement-icon [kind]="game.mode" size="sm" />
            <span class="studio-mode-copy">
              @if (recommended) {
                <span class="recommendation-label">Suggested for this room</span>
              }
              <strong>{{ game.title }}</strong>
              <small>{{ (recommended && recommendedDetail()) || game.tagline }}</small>
            </span>
            <mat-icon class="catalog-chevron" aria-hidden="true">chevron_right</mat-icon>
          </button>
          @if (recommended && canQuickStart()) {
            <app-button size="compact" class="recommendation-action"
              buttonId="quickStartSuggestedActivityBtn" icon="play_arrow"
              [ariaLabel]="'Quick start: ' + game.title"
              (clicked)="quickStart.emit()"
            >Quick start</app-button>
          }
        </li>
      }
    </ul>
  `,
})
export class EngagementStudioGamePicker {
  readonly recommendedMode = input<StudioGameOption['mode'] | null>(null);
  readonly recommendedDetail = input<string | null>(null);
  readonly canQuickStart = input(false);
  readonly quickStart = output<void>();

  readonly games = computed(() => {
    const recommendation = STUDIO_GAME_OPTIONS.find((game) => game.mode === this.recommendedMode());
    return recommendation
      ? [recommendation, ...STUDIO_GAME_OPTIONS.filter((game) => game !== recommendation)]
      : STUDIO_GAME_OPTIONS;
  });
  readonly modeSelect = output<EngagementMode | 'POLL'>();
}
