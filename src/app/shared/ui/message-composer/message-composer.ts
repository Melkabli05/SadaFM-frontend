import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField, maxLength, readonly } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import type { GifItem } from '../../models/gif.model';
import {
  isVoiceRecordingSupported,
  VoiceRecorder,
  type VoiceDraft,
} from '../voice-message/voice-recorder';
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

type ComposerMode = { kind: 'text' } | { kind: 'gif'; item: GifItem } | { kind: 'voice' };

@Component({
  selector: 'app-message-composer',
  imports: [
    CdkTextareaAutosize,
    FormField,
    GifPickerMenu,
    MatButtonModule,
    MatIconModule,
    VoiceRecorder,
  ],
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
  readonly autosize = input(false);
  readonly sendIcon = input('arrow_upward');
  readonly voiceEnabled = input(false);
  readonly voiceSending = input(false);
  readonly voiceSendAllowed = input<boolean | null>(null);
  readonly voiceDraft = input<VoiceDraft | null>(null);
  readonly voiceDraftChange = output<VoiceDraft | null>();
  readonly voiceMaxDuration = input(60_000);
  readonly voiceMaxBytes = input(1_048_576);

  private readonly mode = signal<ComposerMode>({ kind: 'text' });
  readonly voiceActive = computed(() => this.mode().kind === 'voice' || this.voiceDraft() !== null);
  readonly selectedGif = computed(() => {
    const mode = this.mode();
    return !this.voiceActive() && mode.kind === 'gif' ? mode.item : null;
  });
  readonly mediaActive = computed(() => this.voiceActive() || this.selectedGif() !== null);
  readonly canStartVoice = computed(
    () =>
      this.voiceEnabled() &&
      !this.mediaActive() &&
      !this.disabled() &&
      !this.sending() &&
      !this.submitDisabled() &&
      !this.value().trim() &&
      isVoiceRecordingSupported(),
  );
  private readonly primary = viewChild('primaryAction', {
    read: ElementRef,
  });
  private readonly injector = inject(Injector);
  readonly submitVoice = output<VoiceDraft>();

  openVoice(): void {
    if (this.canStartVoice()) this.mode.set({ kind: 'voice' });
  }

  finishVoice(): void {
    if (this.mode().kind === 'voice') this.mode.set({ kind: 'text' });
    if (this.voiceDraft()) this.voiceDraftChange.emit(null);
    afterNextRender(() => this.primary()?.nativeElement.focus(), { injector: this.injector });
  }

  readonly contextLabel = input<string | null>(null);
  readonly contextTarget = input<string | null>(null);
  readonly contextDescription = input<string | null>(null);
  readonly contextIcon = input('reply');
  readonly contextDismissAriaLabel = input('Cancel reply');

  readonly gifEnabled = input(false);
  readonly gifSelection = input<'immediate' | 'preview'>('immediate');

  selectGif(item: GifItem): void {
    if (!this.gifEnabled() || this.disabled() || this.voiceActive()) return;
    if (this.gifSelection() === 'immediate') this.gifSelect.emit(item);
    else {
      this.mode.set({ kind: 'gif', item });
      afterNextRender(() => this.primary()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  sendSelectedGif(): void {
    const item = this.selectedGif();
    if (!item || !this.gifEnabled() || this.disabled() || this.sending() || this.submitDisabled())
      return;
    // The preview stays until the consumer accepts it into its outbox.
    this.gifSelect.emit(item);
  }

  clearSelectedGif(): void {
    if (this.mode().kind !== 'gif') return;
    this.mode.set({ kind: 'text' });
    afterNextRender(() => this.focus(), { injector: this.injector });
  }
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
    if (event.isComposing || event.keyCode === 229) return;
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

  onPrimaryAction(event: MouseEvent): void {
    if (this.canStartVoice()) {
      this.openVoice();
    } else {
      this.onSubmit(event);
    }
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
