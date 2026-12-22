import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  Injector,
  input,
  type OnChanges,
  output,
  type SimpleChanges,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import type { RoomActivity } from '../../../../shared/models/voice-room.model';
import type { QuizRoundOutcome, TwoTruthsOutcome } from '../../utils/engagement-gamification.utils';
import { quizFlagIconClass } from '../../data-access/quiz-packs/geography/quiz-flag-assets';
import { textDirection } from '../../data-access/quiz-packs/quiz-pack-locale';

@Component({
  selector: 'app-engagement-choice-card',
  imports: [MatButtonModule, MatIconModule],
  styleUrl: './engagement-choice-card.scss',
  template: `
    @let active = activity();

    @if (active.type === 'QUIZ_ROUND' && active.prompt) {
      <h2 class="engage-prompt" [attr.dir]="textDirection(active.prompt)">{{ active.prompt }}</h2>
      @if (active.flagAssetId; as flagAssetId) {
        <div class="engage-flag-frame">
          <span [class]="flagIconClass(flagAssetId)" role="img" aria-label="Flag clue"></span>
        </div>
      }
      @if (active.options; as options) {
        <div
          class="truth-options segmented-list"
          tabindex="-1"
          [attr.dir]="textDirection(active.prompt)"
          [attr.role]="revealed() ? 'list' : 'group'"
          [attr.aria-label]="revealed() ? 'Answers and results' : 'Choose an answer'"
        >
          @for (option of options; track $index) {
            @let isPicked = myGuess() === $index;
            @let answer = active.answerIndex;
            @let isAnswer = answer === $index;
            @let isMiss =
              isPicked &&
              answer !== null &&
              answer !== undefined &&
              answer >= 0 &&
              answer < options.length &&
              !isAnswer;
            @if (!revealed()) {
              <button
                type="button"
                class="truth-option is-interactive"
                [attr.dir]="textDirection(active.prompt)"
                [class.is-selected]="isPicked"
                [attr.aria-pressed]="isPicked"
                [attr.aria-label]="'Answer ' + ($index + 1) + ': ' + option"
                (click)="selectOption.emit($index)"
              >
                <span class="truth-index">{{ $index + 1 }}</span>
                <span class="truth-text" dir="auto">{{ option }}</span>
                @if (isPicked) {
                  <mat-icon class="truth-picked-mark" aria-hidden="true">check</mat-icon>
                }
              </button>
            } @else {
              <div
                role="listitem"
                class="truth-option is-revealed"
                [attr.dir]="textDirection(active.prompt)"
                [class.quiz-is-correct]="isAnswer"
                [class.quiz-is-incorrect]="isMiss"
              >
                <span class="truth-index" aria-hidden="true">
                  @if (isAnswer || isMiss) {
                    <mat-icon class="quiz-result-icon">{{ isAnswer ? 'check' : 'close' }}</mat-icon>
                  } @else {
                    {{ $index + 1 }}
                  }
                </span>
                <span class="truth-text" dir="auto">{{ option }}</span>
                @if (isAnswer) {
                  <span class="sr-only">{{
                    isPicked ? 'Your answer, correct' : 'Correct answer'
                  }}</span>
                } @else if (isMiss) {
                  <span class="sr-only">Your answer, incorrect</span>
                }
              </div>
            }
          }
        </div>
        @if (revealed() && quizOutcome(); as outcome) {
          @let elapsed = formatElapsed(outcome.elapsedSec);
          <p class="quiz-feedback" role="status">
            @if (outcome.isCorrect) {
              Correct — nice work!
              @if (outcome.points > 0) {
                (+{{ outcome.points }} pts{{ elapsed ? ' · ' + elapsed : '' }})
              }
              @if (outcome.streak >= 2) {
                · {{ outcome.streak }} in a row
              }
            } @else {
              Correct answer: {{ outcome.answerText }}
            }
          </p>
          @if (outcome.stats.totalVotes > 1) {
            <p class="engage-round-summary" id="quizRoundSummary">
              {{ outcome.stats.correctCount }} of {{ outcome.stats.totalVotes }} right
            </p>
          }
        }
        @if (revealed() && active.explanation; as why) {
          <p class="truth-explanation" dir="auto">
            <mat-icon aria-hidden="true">lightbulb</mat-icon>
            <span>{{ why }}</span>
          </p>
        }
        @if (quizChainCompletionMessage(); as completionMessage) {
          <p class="engage-round-summary" role="status">{{ completionMessage }}</p>
        }
      }
    }

    @if (active.type === 'TWO_TRUTHS') {
      @if (active.statements; as statements) {
        @if (!revealed()) {
          <p class="engage-participation-copy">
            {{
              totalVotes() > 0
                ? totalVotes() + (totalVotes() === 1 ? ' guess' : ' guesses')
                : 'Pick the lie'
            }}
          </p>
        }
        <div
          class="truth-options segmented-list"
          tabindex="-1"
          [attr.role]="revealed() ? 'list' : 'group'"
          [attr.aria-label]="revealed() ? 'Statements and results' : 'Choose the lie'"
        >
          @for (statement of statements; track $index) {
            @let isPicked = myGuess() === $index;
            @let isOdd = revealed() && active.oddIndex === $index;
            @let pct = votePercent($index);
            @let count = active.counts?.[$index] ?? 0;

            @if (!revealed()) {
              <button
                type="button"
                class="truth-option is-interactive"
                [class.is-selected]="isPicked"
                [attr.aria-pressed]="isPicked"
                [attr.aria-label]="'Statement ' + ($index + 1) + ': ' + statement"
                (click)="selectOption.emit($index)"
              >
                <span class="truth-index" aria-hidden="true">{{ $index + 1 }}</span>
                <span class="truth-text" dir="auto">{{ statement }}</span>
                @if (isPicked) {
                  <mat-icon class="truth-picked-mark" aria-hidden="true">check</mat-icon>
                }
              </button>
            } @else {
              <div
                role="listitem"
                class="truth-option is-revealed"
                [class.is-odd]="isOdd"
                [class.is-selected]="isPicked"
              >
                <span class="truth-fill-bar" [style.width.%]="pct" aria-hidden="true"></span>
                <span class="truth-index" aria-hidden="true">{{ $index + 1 }}</span>
                <span class="sr-only">Statement {{ $index + 1 }}: </span>
                <span class="truth-text" dir="auto">{{ statement }}</span>
                @if (isOdd || isPicked || count > 0) {
                  <span class="truth-outcome">
                    @if (isOdd) {
                      <mat-icon aria-hidden="true">flag</mat-icon>
                      <span>Lie{{ totalVotes() > 0 && count > 0 ? ' · ' + pct + '%' : '' }}</span>
                    } @else {
                      @if (isPicked) {
                        <span class="truth-outcome-you">You</span>
                      }
                      @if (count > 0) {
                        <span>{{ pct }}%</span>
                      }
                    }
                  </span>
                }
              </div>
            }
          }
        </div>

        @if (revealed() && truthsOutcome(); as outcome) {
          @if (outcome.role === 'author') {
            <p class="truth-feedback" [class.is-miss]="!outcome.bluffWin">
              @if (outcome.bluffWin) {
                Fooled {{ outcome.fooledCount }} of {{ outcome.totalVotes }} (+{{ outcome.points }}
                bluff pts)
              } @else if (outcome.totalVotes > 0) {
                Room spotted the lie (0 fooled)
              } @else {
                No votes cast this round.
              }
            </p>
          } @else if (outcome.isCorrect !== null) {
            @let elapsed = formatElapsed(outcome.elapsedSec);
            <p class="truth-feedback" [class.is-miss]="outcome.isCorrect === false">
              @if (outcome.isCorrect) {
                Nailed it — you spotted the lie!
                @if (outcome.points > 0) {
                  (+{{ outcome.points }} pts{{ elapsed ? ' · ' + elapsed : '' }})
                }
              } @else {
                The lie was statement {{ outcome.oddIndex + 1 }}.
              }
            </p>
          }
          @if (outcome.totalVotes > 1 && outcome.role !== 'author') {
            <p class="engage-round-summary" id="truthsRoundSummary">
              {{ outcome.spottedCount }} of {{ outcome.totalVotes }} spotted the lie
            </p>
          }
          @if (truthExplanation(); as why) {
            <p class="truth-explanation" dir="auto">
              <mat-icon aria-hidden="true">lightbulb</mat-icon>
              <span>{{ why }}</span>
            </p>
          }
        }
      } @else {
        <div class="truth-waiting">
          @if (canSubmitTruths()) {
            <span>{{
              isCurrentUserOnStage() ? 'Drop 3 lines — 2 true, 1 lie.' : 'Take over this round.'
            }}</span>
            <button
              matButton="tonal"
              type="button"
              class="btn-banner-pill"
              id="submitTruthsTriggerBtn"
              (click)="openSubmitTruths.emit()"
            >
              {{ isCurrentUserOnStage() ? 'Write 3 lines' : 'Take over' }}
            </button>
          } @else {
            <span>Waiting on 3 lines from stage…</span>
          }
        </div>
      }
    }
  `,
})
export class EngagementChoiceCard implements OnChanges {
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly activity = input.required<RoomActivity>();
  readonly myGuess = input<number | null | undefined>(null);
  readonly revealed = input(false);
  readonly totalVotes = input(0);
  readonly quizOutcome = input<QuizRoundOutcome | null>(null);
  readonly truthsOutcome = input<TwoTruthsOutcome | null>(null);
  readonly truthExplanation = input<string | null>(null);
  readonly quizChainCompletionMessage = input<string | null>(null);
  readonly textDirection = textDirection;
  readonly isCurrentUserOnStage = input(false);
  readonly canSubmitTruths = input(false);
  ngOnChanges(changes: SimpleChanges): void {
    const reveal = changes['revealed'];
    if (reveal?.currentValue !== true || reveal.previousValue === true) return;
    const choice = this.document.activeElement;
    if (!choice?.matches('button.truth-option')) return;
    const list = choice.closest<HTMLElement>('.truth-options');
    if (!list || !this.host.nativeElement.contains(list)) return;

    afterNextRender(
      () => {
        if (
          !choice.isConnected &&
          list.isConnected &&
          this.document.activeElement === this.document.body
        ) {
          list.focus({ preventScroll: true });
        }
      },
      { injector: this.injector },
    );
  }

  flagIconClass(assetId: string | null | undefined): string | null {
    return quizFlagIconClass(assetId);
  }

  readonly selectOption = output<number>();
  readonly openSubmitTruths = output<void>();

  votePercent(index: number): number {
    const total = this.totalVotes();
    if (total === 0) return 0;
    const count = this.activity().counts?.[index] ?? 0;
    return Math.round((count / total) * 100);
  }

  formatElapsed(seconds: number | null | undefined): string | null {
    if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return null;
    const rounded = Math.round(seconds * 10) / 10;
    return Number.isInteger(rounded) ? `${rounded}s` : `${rounded.toFixed(1)}s`;
  }
}
