import { Component, effect, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { WordChainProgress } from '../../../../shared/models/voice-room.model';
import type {
  WordClueSolverEntry,
  WordLeaderboardEntry,
  WordTileGroup,
} from '../../utils/word-clue-game.utils';

@Component({
  selector: 'app-engagement-word-card',
  imports: [MatIconModule],
  template: `
    <div
      class="engage-clue-box"
      [class.is-revealed]="revealed()"
      [class.is-solved]="hasSolved()"
    >
      <h2 class="engage-prompt">{{ prompt() }}</h2>

      @if (tileGroups().length > 0) {
        <div
          class="engage-word-board"
          role="group"
          [attr.aria-label]="
            revealed()
              ? 'Answer letters: ' + (answerText() ?? '')
              : (letterCount() ?? 0) + ' letter word puzzle'
          "
        >
          @for (group of tileGroups(); track group.wordIndex) {
            <span class="engage-word-group">
              @for (tile of group.tiles; track $index) {
                <span
                  class="engage-word-tile"
                  [class.is-revealed]="tile.revealed"
                  [class.is-punct]="tile.isPunctuation"
                  [class.is-solved]="revealed() || hasSolved()"
                  [attr.aria-label]="tile.revealed ? tile.display : 'Blank letter'"
                >
                  {{ tile.revealed ? tile.display : '' }}
                </span>
              }
            </span>
          }
        </div>
      }

      @if (!revealed()) {
        <div class="engage-word-meta-row">
          @if (letterCount(); as letters) {
            <span class="engage-word-stat">
              {{ letters }} {{ letters === 1 ? 'letter' : 'letters' }}
            </span>
          }
          @if (tileGroups().length === 0) {
            <span class="engage-word-stat">Guess below or in chat.</span>
          }
        </div>
      }

      @if (solvers().length > 0) {
        <div class="engage-word-podium" role="list" aria-label="Round solvers">
          @for (solver of solvers(); track solver.userId + ':' + solver.rank) {
            <span
              role="listitem"
              class="engage-solver-chip"
              [class.is-first]="solver.rank === 1"
              [class.is-you]="solver.isYou"
            >
              <span class="engage-solver-rank">#{{ solver.rank }}</span>
              <span class="engage-solver-name">{{ solver.isYou ? 'You' : solver.name }}</span>
              <span class="engage-solver-score">{{ solver.elapsedSec }}s · +{{ solver.points }}</span>
            </span>
          }
        </div>
      }

      @if (!revealed() && canSendChat() && !isAuthor() && !hasSolved()) {
        <form class="engage-word-guess-form" (submit)="submitGuessDraft($event)">
          <input
            type="text"
            id="wordGuessInput"
            class="engage-word-guess-input"
            maxlength="64"
            enterkeyhint="send"
            [value]="draft()"
            (input)="draft.set($any($event.target).value)"
            placeholder="Type your guess…"
            aria-label="Guess the word"
            autocomplete="off"
          />
          <button
            type="submit"
            id="submitWordGuessBtn"
            class="engage-word-guess-send"
            [disabled]="!draft().trim()"
          >
            Guess
          </button>
        </form>
      }

      @if (feedback(); as fb) {
        <p
          class="engage-word-feedback"
          role="status"
          [class.is-exact]="fb.outcome === 'exact'"
          [class.is-miss]="fb.outcome === 'miss'"
        >
          @if (fb.outcome === 'exact') {
            <mat-icon class="engage-inline-icon" aria-hidden="true">check_circle</mat-icon>
            <span>Solved</span>
          } @else if (!revealed()) {
            <span>Not “{{ fb.guessText }}” — try again</span>
          }
        </p>
      }

      @if (revealed() && answerText()) {
        <p class="truth-feedback engage-word-answer">
          <mat-icon aria-hidden="true">check_circle</mat-icon>
          <span>Answer: {{ answerText() }}</span>
        </p>
        @if (chainCompletionMessage(); as message) {
          <p class="engage-round-summary" role="status">{{ message }}</p>
        }
        @if (autopilotActive() && (chainProgress()?.remainingCount ?? 0) > 0) {
          <p class="engage-auto-caption" role="status">Next word coming up…</p>
        }
      }

      @if (leaderboard().length > 0) {
        @let leader = leaderboard()[0]!;
        <div class="engage-word-leaderboard">
          <button
            type="button"
            id="toggleWordLeaderboardBtn"
            class="engage-word-lb-toggle"
            [attr.aria-expanded]="showLeaderboard()"
            (click)="toggleLeaderboard()"
          >
            <span class="engage-word-lb-summary">
              <mat-icon class="engage-inline-icon" aria-hidden="true">leaderboard</mat-icon>
              <span>
                Standings · {{ leader.isYou ? 'You' : leader.name }} ({{ leader.points }} pts@if (
                  leader.streak > 1
                ) { · {{ leader.streak }} streak})
              </span>
            </span>
            <mat-icon aria-hidden="true">{{
              showLeaderboard() ? 'expand_less' : 'expand_more'
            }}</mat-icon>
          </button>
          @if (showLeaderboard()) {
            <ol class="engage-word-lb-list" aria-label="Word clue leaderboard">
              @for (entry of leaderboard(); track entry.userId) {
                <li class="engage-word-lb-row" [class.is-you]="entry.isYou">
                  <span class="engage-word-lb-rank">#{{ $index + 1 }}</span>
                  <span class="engage-word-lb-name">{{ entry.isYou ? 'You' : entry.name }}</span>
                  <span class="engage-word-lb-meta">
                    @if (entry.streak > 1) {
                      <span class="engage-word-streak">{{ entry.streak }} streak</span>
                    }
                    <strong>{{ entry.points }} pts</strong>
                  </span>
                </li>
              }
            </ol>
          }
        </div>
      }
    </div>
  `,
})
export class EngagementWordCard {
  readonly activityId = input.required<string>();
  readonly prompt = input.required<string>();
  readonly revealed = input(false);
  readonly answerText = input<string | null>(null);
  readonly tileGroups = input<readonly WordTileGroup[]>([]);
  readonly letterCount = input<number | null>(null);
  readonly solvers = input<readonly WordClueSolverEntry[]>([]);
  readonly canSendChat = input(true);
  readonly isAuthor = input(false);
  readonly hasSolved = input(false);
  readonly feedback = input<{
    readonly messageId: string;
    readonly outcome: 'exact' | 'miss';
    readonly guessText: string;
  } | null>(null);
  readonly chainProgress = input<WordChainProgress | null>(null);
  readonly chainCompletionMessage = input<string | null>(null);
  readonly autopilotActive = input(false);
  readonly leaderboard = input<readonly WordLeaderboardEntry[]>([]);

  readonly submitGuess = output<string>();

  readonly draft = signal('');
  readonly showLeaderboard = signal(false);

  constructor() {
    effect(() => {
      this.activityId();
      this.draft.set('');
    });
  }

  submitGuessDraft(event?: Event): void {
    event?.preventDefault();
    if (this.revealed()) return;
    const cleaned = this.draft().trim();
    if (!cleaned || !this.canSendChat()) return;
    this.submitGuess.emit(cleaned);
    this.draft.set('');
  }

  toggleLeaderboard(): void {
    this.showLeaderboard.update((shown) => !shown);
  }
}
