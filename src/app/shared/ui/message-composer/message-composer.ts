import { Component, computed, ElementRef, input, model, output, viewChild } from '@angular/core';
import { form, FormField, maxLength, readonly } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import type { GifItem } from '../../models/voice-room.model';
import {
  blockDroppedImage,
  blockPastedImage,
  containsBlockedImage,
  sanitizeUserText,
} from '../../utils/form-validators';
import { GifPickerMenu } from '../gif-picker-menu/gif-picker-menu';

export interface MessageComposerInputEvent {
  readonly value: string;
  readonly caretIndex: number;
}

@Component({
  selector: 'app-message-composer',
  imports: [FormField, GifPickerMenu, MatButtonModule, MatIconModule],
  templateUrl: './message-composer.html',
  styleUrl: './message-composer.scss',
})
export class MessageComposer {
  private readonly textareaRef = viewChild<ElementRef<HTMLTextAreaElement>>('composerInput');

  readonly value = model('');
  readonly placeholder = input('Write a message…');
  readonly appearance = input<'outlined' | 'tonal'>('outlined');
  readonly ariaLabel = input('Write a message');
  readonly formAriaLabel = input('Message composer');
  readonly sendAriaLabel = input('Send message');
  readonly formId = input<string | null>(null);
  readonly inputId = input<string | null>(null);
  readonly disabled = input(false);
  readonly sending = input(false);
  readonly submitDisabled = input(false);
  readonly maxLength = input(500);
  readonly charCountThreshold = input(400);
  readonly blockImages = input(true);

  readonly contextLabel = input<string | null>(null);
  readonly contextTarget = input<string | null>(null);
  readonly contextDescription = input<string | null>(null);
  readonly contextIcon = input('reply');
  readonly contextDismissAriaLabel = input('Cancel reply');

  readonly gifEnabled = input(false);
  readonly gifResults = input<readonly GifItem[]>([]);
  readonly gifLoading = input(false);
  readonly gifError = input(false);

  readonly comboboxControlsId = input<string | null>(null);
  readonly comboboxExpanded = input(false);
  readonly comboboxActiveDescendant = input<string | null>(null);

  readonly submitMessage = output<string>();
  readonly emptySubmit = output<void>();
  readonly typing = output<MessageComposerInputEvent>();
  readonly caretChange = output<MessageComposerInputEvent>();
  readonly inputKeydown = output<KeyboardEvent>();
  readonly contextDismiss = output<void>();
  readonly gifSearch = output<string>();
  readonly gifSelect = output<GifItem>();

  readonly messageField = form(this.value, (path) => {
    maxLength(path, () => this.maxLength());
    readonly(path, () => this.disabled());
  });

  readonly showCharCount = computed(() => this.value().length > this.charCountThreshold());

  readonly canSubmit = computed(
    () =>
      !this.disabled() &&
      !this.sending() &&
      !this.submitDisabled() &&
      this.value().trim().length > 0 &&
      !this.messageField().invalid(),
  );

  focus(caretPosition?: number): void {
    const textarea = this.textareaRef()?.nativeElement;
    if (!textarea) return;
    if (caretPosition === undefined) {
      textarea.focus();
      return;
    }
    queueMicrotask(() => {
      textarea.focus();
      if (typeof textarea.setSelectionRange === 'function') {
        textarea.setSelectionRange(caretPosition, caretPosition);
      }
    });
  }

  onInput(event: Event): void {
    const textarea = event.target instanceof HTMLTextAreaElement ? event.target : null;
    if (!textarea) return;
    const text = textarea.value;
    const caretIndex = textarea.selectionStart ?? text.length;
    this.typing.emit({ value: text, caretIndex });
  }

  onSyncCaret(): void {
    const textarea = this.textareaRef()?.nativeElement;
    if (!textarea) return;
    const text = textarea.value;
    const caretIndex = textarea.selectionStart ?? text.length;
    this.caretChange.emit({ value: text, caretIndex });
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.isComposing) return;
    this.inputKeydown.emit(event);
    if (event.defaultPrevented) return;

    if (event.key === 'Enter' && !event.shiftKey) {
      this.onSubmit(event);
    } else if (event.key === 'Escape') {
      this.contextDismiss.emit();
    }
  }

  onPaste(event: ClipboardEvent): void {
    if (!this.blockImages()) return;
    blockPastedImage(event);
  }

  onDrop(event: DragEvent): void {
    if (!this.blockImages()) return;
    blockDroppedImage(event);
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    if (
      this.disabled() ||
      this.sending() ||
      this.submitDisabled() ||
      this.messageField().invalid()
    ) {
      return;
    }
    const text = sanitizeUserText(this.value(), { allowNewlines: true });
    if (!text || (this.blockImages() && containsBlockedImage(text))) {
      this.emptySubmit.emit();
      this.focus();
      return;
    }
    this.submitMessage.emit(text);
  }
}
