import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MESSAGE_MAX_LENGTH } from '../../data-access/chats.api';
import { isTrimmedNonEmpty, sanitizeUserText } from '../../../../shared/utils/form-validators';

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
  return isTrimmedNonEmpty(phrase)
    ? `Suggested correction:\n${phrase}${explanation ? '\n\n' + explanation : ''}`
    : '';
}

@Component({
  selector: 'app-chat-learning-dialog',
  imports: [MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './chat-learning-dialog.html',
  styleUrl: './chat-learning-dialog.scss',
})
export class ChatLearningDialog {
  readonly data = inject<ChatLearningData>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<ChatLearningDialog>>(MatDialogRef);
  readonly correcting = computed(() => this.data.kind === 'correct');
  readonly maxPhraseLength = MAX_PHRASE_LENGTH;
  readonly maxMessageLength = MESSAGE_MAX_LENGTH;
  readonly maxNoteLength = MAX_NOTE_LENGTH;
  readonly originalNeedsSelection =
    this.data.original.trim().length > MAX_PHRASE_LENGTH ||
    /[\r\n]/.test(this.data.original.trim());
  readonly phrase = signal(
    this.correcting() || !this.originalNeedsSelection ? this.data.original.trim() : '',
  );
  readonly note = signal('');
  readonly error = signal('');
  private readonly submitted = signal(false);
  readonly reply = computed(() => correctionReplyText(this.phrase(), this.note()));
  readonly canSubmit = computed(() => {
    const phrase = sanitizeUserText(this.phrase(), { allowNewlines: this.correcting() });
    if (
      this.submitted() ||
      !this.data.valid() ||
      !isTrimmedNonEmpty(phrase) ||
      this.note().length > MAX_NOTE_LENGTH
    )
      return false;
    return this.correcting()
      ? phrase !== sanitizeUserText(this.data.original, { allowNewlines: true }) &&
          this.reply().length <= MESSAGE_MAX_LENGTH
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
