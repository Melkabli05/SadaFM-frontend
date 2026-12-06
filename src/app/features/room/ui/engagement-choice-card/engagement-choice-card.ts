import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import type { RoomActivity } from '../../../../shared/models/voice-room.model';
import type { QuizRoundOutcome, TwoTruthsOutcome } from '../../utils/engagement-gamification.utils';
import { quizFlagIconClass } from '../../data-access/quiz-packs/geography/quiz-flag-assets';
import { textDirection } from '../../data-access/quiz-packs/quiz-pack-locale';

@Component({
  selector: 'app-engagement-choice-card',
  imports: [MatButtonModule, MatIconModule],
  template: `
    @let active = activity();

    @if (active.type === 'QUIZ_ROUND' && active.prompt) {
      <h2 class="engage-prompt" [attr.dir]="textDirection(active.prompt)">{{ active.prompt }}</h2>
      @if (active.flagAssetId; as flagAssetId) {
        <div class="engage-flag-frame">
          <span [class]="flagIconClass(flagAssetId)" role="img" aria-label="Flag clue"></span>
        </div>
      }
      @if (!revealed() && totalVotes() > 0) {
        <p class="engage-participation-copy">
          {{ totalVotes() + (totalVotes() === 1 ? ' vote' : ' votes') }}
        </p>
      }
      @if (active.options; as options) {
        <div
          class="truth-options"
          [attr.dir]="textDirection(active.prompt)"
          [attr.role]="revealed() ? 'list' : 'group'"
          [attr.aria-label]="revealed() ? 'Answers and results' : 'Choose an answer'"
        >
          @for (option of options; track $index) {
            @let isPicked = myGuess() === $index;
            @let isAnswer = revealed() && active.answerIndex === $index;
            @let pct = votePercent($index);
            @let count = active.counts?.[$index] ?? 0;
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
                  <span class="truth-picked-tag">
                    <mat-icon aria-hidden="true">check_circle</mat-icon>
                    <span>Picked</span>
                  </span>
                }
              </button>
            } @else {
              <div
                role="listitem"
                class="truth-option is-revealed"
                [attr.dir]="textDirection(active.prompt)"
                [class.is-odd]="isAnswer"
                [class.is-selected]="isPicked"
              >
                <span class="truth-fill-bar" [style.width.%]="pct" aria-hidden="true"></span>
                <span class="truth-index">{{ $index + 1 }}</span>
                <span class="truth-text" dir="auto">{{ option }}</span>
                @if (isAnswer || isPicked || count > 0) {
                  <span class="truth-outcome">
                    @if (isAnswer) {
                      <mat-icon aria-hidden="true">check_circle</mat-icon>
                    }
                    @if (isPicked && !isAnswer) {
                      <span class="truth-outcome-you">You</span>
                    }
                    @if (totalVotes() > 0 && (isAnswer || count > 0)) {
                      <span>{{ pct }}%</span>
                    }
                  </span>
                }
              </div>
            }
          }
        </div>
        @if (revealed() && quizOutcome(); as outcome) {
          @if (outcome.isCorrect !== null) {
            @let elapsed = formatElapsed(outcome.elapsedSec);
            <p class="truth-feedback" dir="auto" [class.is-miss]="outcome.isCorrect === false">
              @if (outcome.isCorrect) {
                Correct!@if (outcome.points > 0) {
                  (+{{ outcome.points }} pts{{ elapsed ? ' · ' + elapsed : '' }})
                }
              } @else {
                Not quite — answer: {{ outcome.answerText }}.
              }
            </p>
          }
          @if (outcome.stats.totalVotes > 1) {
            <p class="engage-round-summary" id="quizRoundSummary">
              {{ outcome.stats.correctCount }} of {{ outcome.stats.totalVotes }} right ({{
                outcome.stats.accuracyPercent
              }}%)
            </p>
          }
        }
        @if (revealed()) {
          @let reviewSecs = quizChainReviewSeconds();
          @if (reviewSecs !== null) {
            <div
              class="engage-quiz-review"
              role="timer"
              aria-live="off"
              [attr.aria-label]="
                reviewSecs > 0
                  ? 'Next question in ' + reviewSecs + ' seconds.'
                  : 'Starting the next question.'
              "
            >
              <mat-icon aria-hidden="true">schedule</mat-icon>
              @if (reviewSecs > 0) {
                <span class="engage-quiz-review-countdown">Next question in {{ reviewSecs }}s</span>
              } @else {
                <span class="engage-quiz-review-countdown">Starting next question…</span>
              }
            </div>
          }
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
          class="truth-options"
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
                [attr.aria-label]="'Guess statement ' + ($index + 1) + ': ' + statement"
                (click)="selectOption.emit($index)"
              >
                <span class="truth-index">{{ $index + 1 }}</span>
                <span class="truth-text">{{ statement }}</span>
                @if (isPicked) {
                  <span class="truth-picked-tag">
                    <mat-icon aria-hidden="true">check_circle</mat-icon>
                    <span>Yours</span>
                  </span>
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
                <span class="truth-index">{{ $index + 1 }}</span>
                <span class="truth-text">{{ statement }}</span>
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
                Nailed it — you spotted the lie!@if (outcome.points > 0) {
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
            <p class="truth-explanation">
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
export class EngagementChoiceCard {
  readonly activity = input.required<RoomActivity>();
  readonly myGuess = input<number | null | undefined>(null);
  readonly revealed = input(false);
  readonly totalVotes = input(0);
  readonly quizOutcome = input<QuizRoundOutcome | null>(null);
  readonly truthsOutcome = input<TwoTruthsOutcome | null>(null);
  readonly truthExplanation = input<string | null>(null);
  readonly quizChainReviewSeconds = input<number | null>(null);
  readonly quizChainCompletionMessage = input<string | null>(null);

  readonly textDirection = textDirection;
  readonly isCurrentUserOnStage = input(false);
  readonly canSubmitTruths = input(false);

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
