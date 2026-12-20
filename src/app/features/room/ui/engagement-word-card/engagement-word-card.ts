import { Component, computed, effect, inject, input, model, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { WordChainProgress } from '../../../../shared/models/voice-room.model';
import type { WordTileGroup } from '../../utils/word-clue-game.utils';
import { readTextInputValue } from '../../utils/input-event.utils';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { WordNotebookStorage } from '../../../../shared/data-access/word-notebook-storage';

@Component({
  selector: 'app-engagement-word-card',
  imports: [AppButton, MatIconModule],
  styleUrl: './engagement-word-card.scss',
  template: `
    <div class="engage-clue-box" [class.is-revealed]="revealed()" [class.is-solved]="hasSolved()">
      <h2 class="engage-prompt" dir="auto">{{ prompt() }}</h2>

      @if (tileGroups().length > 0) {
        <div
          class="engage-word-board"
          [attr.dir]="boardDirection()"
          role="group"
          [attr.aria-label]="
            revealed()
              ? 'Revealed word: ' + (answerText() ?? '')
              : letterCount()
                ? letterCount() + '-letter word puzzle'
                : 'Word puzzle'
          "
        >
          <span class="sr-only">{{ patternLabel() }}</span>
          @for (group of tileGroups(); track group.wordIndex) {
            <span class="engage-word-group" aria-hidden="true">
              @for (tile of group.tiles; track $index) {
                <span
                  class="engage-word-tile"
                  [class.is-revealed]="tile.revealed"
                  [class.is-punct]="tile.isPunctuation"
                  [class.is-solved]="revealed() || hasSolved()"
                >
                  {{ tile.revealed ? tile.display : '' }}
                </span>
              }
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
            dir="auto"
            maxlength="120"
            enterkeyhint="send"
            [value]="draft()"
            (input)="onDraftInput($event)"
            placeholder="Type your guess…"
            aria-label="Guess the word"
            autocomplete="off"
          />
          <app-button
            variant="primary"
            type="submit"
            buttonId="submitWordGuessBtn"
            class="engage-word-guess-send"
            [disabled]="!draft().trim()"
          >
            Guess
          </app-button>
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
            <span>Not quite — try again.</span>
          }
        </p>
      }

      @if (revealed() && answerText()) {
        @if (tileGroups().length === 0) {
          <p class="engage-word-answer" dir="auto">{{ answerText() }}</p>
        }
        <app-button
          variant="tonal"
          type="button"
          class="engage-word-save-btn"
          buttonId="saveWordToNotebookBtn"
          [ariaPressed]="savedToNotebook()"
          [icon]="savedToNotebook() ? 'bookmark' : 'bookmark_add'"
          (clicked)="toggleNotebookSave()"
        >
          {{ savedToNotebook() ? 'Saved to notebook' : 'Save word' }}
        </app-button>
        @if (chainCompletionMessage(); as message) {
          <p class="engage-round-summary" role="status">{{ message }}</p>
        }
        @if (autopilotActive() && (chainProgress()?.remainingCount ?? 0) > 0) {
          <p class="engage-auto-caption" role="status">Next word coming up…</p>
        }
      }
    </div>
  `,
})
export class EngagementWordCard {
  readonly activityId = input.required<string>();
  readonly prompt = input.required<string>();
  readonly boardDirection = input<'ltr' | 'rtl'>('ltr');
  readonly revealed = input(false);
  readonly answerText = input<string | null>(null);
  readonly tileGroups = input<readonly WordTileGroup[]>([]);
  readonly letterCount = input<number | null>(null);
  readonly canSendChat = input(true);
  readonly isAuthor = input(false);
  readonly hasSolved = input(false);
  readonly feedback = input<{
    readonly messageId: string;
    readonly outcome: 'exact' | 'miss';
  } | null>(null);
  readonly chainProgress = input<WordChainProgress | null>(null);
  readonly chainCompletionMessage = input<string | null>(null);
  readonly autopilotActive = input(false);
  readonly currentUserId = input('');
  readonly languageCode = input('');

  readonly submitGuess = output<string>();

  /** Spoken letter pattern, e.g. "Pattern: B, blank, blank, K". */
  readonly patternLabel = computed(() => {
    const words = this.tileGroups().map((group) =>
      group.tiles.map((tile) => (tile.revealed ? tile.display : 'blank')).join(', '),
    );
    return words.length ? `Pattern: ${words.join('; ')}` : '';
  });

  readonly draft = model('');
  readonly savedToNotebook = signal(false);
  private readonly wordNotebook = inject(WordNotebookStorage);

  constructor() {
    effect(() => {
      const answer = this.answerText();
      this.savedToNotebook.set(
        Boolean(this.revealed() && answer && this.wordNotebook.has(this.currentUserId(), answer)),
      );
    });
  }

  toggleNotebookSave(): void {
    const answer = this.answerText()?.trim();
    if (!this.revealed() || !answer || !this.currentUserId()) return;
    if (this.savedToNotebook()) {
      this.wordNotebook.remove(this.currentUserId(), answer);
      this.savedToNotebook.set(false);
    } else if (
      this.wordNotebook.save(
        this.currentUserId(),
        answer,
        this.prompt(),
        'Word Clue',
        undefined,
        this.languageCode(),
      )
    ) {
      this.savedToNotebook.set(true);
    }
  }

  onDraftInput(event: Event): void {
    const value = readTextInputValue(event);
    if (value !== null) this.draft.set(value);
  }

  submitGuessDraft(event?: Event): void {
    event?.preventDefault();
    if (this.revealed()) return;
    const cleaned = this.draft().trim();
    if (!cleaned || !this.canSendChat() || this.isAuthor() || this.hasSolved()) return;
    this.submitGuess.emit(cleaned);
  }
}
