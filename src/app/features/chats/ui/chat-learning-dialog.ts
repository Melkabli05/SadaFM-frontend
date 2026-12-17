import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MESSAGE_MAX_LENGTH } from '../data-access/chats.api';
import { isTrimmedNonEmpty, sanitizeUserText } from '../../../shared/utils/form-validators';

const MAX_PHRASE_LENGTH = 120;
const MAX_NOTE_LENGTH = 300;

export type ChatLearningKind = 'correct' | 'save';

export interface ChatLearningData {
  readonly kind: ChatLearningKind;
  readonly original: string;
  readonly valid: () => boolean;
  readonly submit: (phrase: string, note: string) => string | null;
}

export function correctionReplyText(corrected: string, note: string): string {
  const phrase = sanitizeUserText(corrected, { allowNewlines: true });
  const explanation = sanitizeUserText(note, { allowNewlines: true });
  return isTrimmedNonEmpty(phrase) ? `Suggested correction:\n${phrase}${explanation ? '\n\n' + explanation : ''}` : '';
}

@Component({
  selector: 'app-chat-learning-dialog',
  imports: [MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ correcting() ? 'Suggest correction' : 'Save to notebook' }}</h2>
    <mat-dialog-content>
      @if (correcting() || originalNeedsSelection) {
        <div class="original">
          <span>Original message</span>
          <blockquote dir="auto">{{ data.original }}</blockquote>
        </div>
      }
      <mat-form-field appearance="outline">
        <mat-label>{{ correcting() ? 'Suggested wording' : 'Word or phrase' }}</mat-label>
        @if (correcting()) {
          <textarea matInput #word dir="auto" rows="3" [value]="phrase()"
            [maxLength]="maxMessageLength" (input)="phrase.set(word.value)"></textarea>
        } @else {
          <input matInput #word dir="auto" [value]="phrase()" [maxLength]="maxPhraseLength"
            (input)="phrase.set(word.value)" />
        }
        @if (!correcting()) {
          <mat-hint align="end">{{ phrase().length }} / {{ maxPhraseLength }}</mat-hint>
        }
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>{{ correcting() ? 'Explanation (optional)' : 'Meaning or note (optional)' }}</mat-label>
        <textarea matInput #noteInput dir="auto" rows="2" [maxLength]="maxNoteLength"
          [value]="note()" (input)="note.set(noteInput.value)"></textarea>
        @if (correcting()) {
          <mat-hint align="end">{{ reply().length }} / {{ maxMessageLength }}</mat-hint>
        }
      </mat-form-field>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>Cancel</button>
      <button matButton="filled" type="button" [disabled]="!canSubmit()" (click)="submit()">
        {{ correcting() ? 'Send suggestion' : 'Save' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    mat-dialog-content { display: grid; gap: var(--sp-m); min-inline-size: 0; }
    mat-form-field { inline-size: 100%; min-inline-size: 0; }
    textarea, input { font-size: 1rem; }
    .original {
      background: var(--mat-sys-surface-container);
      border-radius: var(--shape-m);
      padding: var(--sp-m);
      min-inline-size: 0;
    }
    .original > span { font: var(--mat-sys-label-medium); color: var(--mat-sys-on-surface-variant); }
    blockquote {
      margin: var(--sp-xs) 0 0;
      max-block-size: 8rem;
      overflow: auto;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .error { margin: 0; color: var(--mat-sys-error); }
    mat-dialog-actions button { min-block-size: var(--touch-min); }
  `,
})
export class ChatLearningDialog {
  readonly data = inject<ChatLearningData>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<ChatLearningDialog>>(MatDialogRef);
  readonly correcting = computed(() => this.data.kind === 'correct');
  readonly maxPhraseLength = MAX_PHRASE_LENGTH;
  readonly maxMessageLength = MESSAGE_MAX_LENGTH;
  readonly maxNoteLength = MAX_NOTE_LENGTH;
  readonly originalNeedsSelection = this.data.original.trim().length > MAX_PHRASE_LENGTH || /[\r\n]/.test(this.data.original.trim());
  readonly phrase = signal(this.correcting() || !this.originalNeedsSelection ? this.data.original.trim() : '');
  readonly note = signal('');
  readonly error = signal('');
  private readonly submitted = signal(false);
  readonly reply = computed(() => correctionReplyText(this.phrase(), this.note()));
  readonly canSubmit = computed(() => {
    const phrase = sanitizeUserText(this.phrase(), { allowNewlines: this.correcting() });
    if (this.submitted() || !this.data.valid() || !isTrimmedNonEmpty(phrase) || this.note().length > MAX_NOTE_LENGTH) return false;
    return this.correcting()
      ? phrase !== sanitizeUserText(this.data.original, { allowNewlines: true }) && this.reply().length <= MESSAGE_MAX_LENGTH
      : phrase.length <= MAX_PHRASE_LENGTH && !/[\r\n]/.test(this.phrase());
  });

  submit(): void {
    if (!this.canSubmit()) return;
    const error = this.data.submit(
      sanitizeUserText(this.phrase(), { allowNewlines: this.correcting() }),
      sanitizeUserText(this.note(), { allowNewlines: true }),
    );
    if (error) this.error.set(error);
    else {
      this.submitted.set(true);
      this.ref.close();
    }
  }
}
