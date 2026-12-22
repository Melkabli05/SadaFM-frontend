import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  model,
  output,
  signal,
  TemplateRef,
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

@Component({
  selector: 'app-message-composer',
  imports: [
    CdkTextareaAutosize,
    FormField,
    GifPickerMenu,
    MatButtonModule,
    MatIconModule,
    NgTemplateOutlet,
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
  readonly docked = input(false);
  protected readonly dockToolsBelow = linkedSignal({
    source: () => this.docked() && !!this.value().trim(),
    // Once wrapped, keep the extra width until this draft is cleared. Width
    // gained by moving the tools must not immediately put them back inline.
    computation: (hasDraft, previous) => hasDraft && (previous?.value ?? false),
  });
  readonly emptyAction = input<TemplateRef<unknown> | null>(null);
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
  private readonly nativeFieldSizing =
    inject(DOCUMENT).defaultView?.CSS?.supports('field-sizing', 'content') !== false;
  protected readonly useAutosize = computed(
    () => this.autosize() || (this.docked() && !this.nativeFieldSizing),
  );
  readonly enterToSend = input(true);
  readonly sendIcon = input('arrow_upward');
  readonly voiceEnabled = input(false);
  readonly voiceMode = input<'inline' | 'external'>('inline');
  readonly voiceRequested = output<void>();
  readonly voiceSending = input(false);
  readonly voiceSendAllowed = input<boolean | null>(null);
  readonly voiceDraft = input<VoiceDraft | null>(null);
  readonly voiceDraftChange = output<VoiceDraft | null>();
  readonly voiceMaxDuration = input(60_000);
  readonly voiceMaxBytes = input(1_048_576);

  readonly voiceOpen = signal(false);
  readonly canStartVoice = computed(
    () =>
      this.voiceEnabled() &&
      !this.disabled() &&
      !this.sending() &&
      !this.submitDisabled() &&
      !this.value().trim() &&
      isVoiceRecordingSupported(),
  );
  private readonly primary = viewChild<ElementRef<HTMLButtonElement>>('primaryAction');
  private readonly gifPicker = viewChild(GifPickerMenu);
  private readonly removeGif = viewChild<ElementRef<HTMLButtonElement>>('removeGif');
  private readonly injector = inject(Injector);
  readonly submitVoice = output<VoiceDraft>();

  openVoice(): void {
    if (this.canStartVoice()) this.voiceOpen.set(true);
  }

  finishVoice(): void {
    this.voiceOpen.set(false);
    if (this.voiceDraft()) this.voiceDraftChange.emit(null);
    afterNextRender(() => this.focusAfterMedia(), { injector: this.injector });
  }

  private focusAfterMedia(preferGif = false): void {
    if (preferGif && this.gifPicker()) {
      this.gifPicker()?.focusTrigger();
      return;
    }
    const primary = this.primary()?.nativeElement;
    if (primary && !primary.disabled) primary.focus({ preventScroll: true });
    else this.textareaRef()?.nativeElement.focus({ preventScroll: true });
  }

  readonly contextLabel = input<string | null>(null);
  readonly contextTarget = input<string | null>(null);
  readonly contextDescription = input<string | null>(null);
  readonly contextIcon = input('reply');
  readonly contextTone = input<'default' | 'learning'>('default');
  readonly contextDismissAriaLabel = input('Cancel reply');

  readonly gifEnabled = input(false);
  readonly gifSelection = input<'immediate' | 'preview'>('immediate');
  readonly selectedGif = model<GifItem | null>(null);
  readonly gifRecent = input<readonly GifItem[]>([]);
  readonly gifSendError = input<string | null>(null);

  selectGif(item: GifItem): void {
    if (!this.gifEnabled() || this.disabled() || this.sending() || this.submitDisabled()) return;
    if (this.gifSelection() === 'immediate') this.gifSelect.emit(item);
    else {
      this.selectedGif.set(item);
      afterNextRender(
        () => {
          const primary = this.primary()?.nativeElement;
          (primary && !primary.disabled ? primary : this.removeGif()?.nativeElement)?.focus({
            preventScroll: true,
          });
        },
        { injector: this.injector },
      );
    }
  }

  sendSelectedGif(): void {
    const item = this.selectedGif();
    if (!item || !this.gifEnabled() || this.disabled() || this.sending() || this.submitDisabled())
      return;
    this.gifSelect.emit(item);
  }

  clearSelectedGif(): void {
    this.selectedGif.set(null);
    afterNextRender(() => this.focusAfterMedia(true), { injector: this.injector });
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

  constructor() {
    effect((onCleanup) => {
      const field = this.textareaRef()?.nativeElement;
      if (!this.docked() || !field || typeof ResizeObserver === 'undefined') return;
      const resize = new ResizeObserver(() => this.moveDockToolsIfWrapped(field));
      resize.observe(field);
      onCleanup(() => resize.disconnect());
    });
  }

  private moveDockToolsIfWrapped(field: HTMLTextAreaElement): void {
    const viewport = field.ownerDocument.defaultView;
    if (
      !this.docked() ||
      this.dockToolsBelow() ||
      !field.value.trim() ||
      !viewport?.matchMedia?.('(max-width: 30rem)').matches
    )
      return;
    const style = viewport.getComputedStyle(field);
    const px = (value: string) => parseFloat(value) || 0;
    const oneLineHeight =
      px(style.lineHeight) + px(style.paddingBlockStart) + px(style.paddingBlockEnd);
    if (field.scrollHeight > Math.max(48, oneLineHeight) + 1) {
      this.dockToolsBelow.set(true);
    }
  }

  hasEditorFocus(): boolean {
    const editor = this.textareaRef()?.nativeElement;
    return !!editor && editor.ownerDocument.activeElement === editor;
  }

  focus(caretPosition?: number): void {
    const textarea = this.textareaRef()?.nativeElement;
    if (!textarea) return;
    if (caretPosition === undefined) {
      textarea.focus({ preventScroll: true });
      return;
    }
    queueMicrotask(() => {
      textarea.focus({ preventScroll: true });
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
    this.moveDockToolsIfWrapped(textarea);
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

    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.altKey &&
      (this.enterToSend() || event.ctrlKey || event.metaKey)
    ) {
      // Suppress auto-repeat, but preserve native newlines when Enter is configured for writing.
      if (event.repeat) event.preventDefault();
      else this.onSubmit(event);
    } else if (event.key === 'Escape' && !this.sending()) {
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

  keepTextFocus(event: PointerEvent): void {
    const textarea = this.textareaRef()?.nativeElement;
    if (
      textarea &&
      event.isPrimary &&
      event.button === 0 &&
      this.canSubmit() &&
      textarea.ownerDocument.activeElement === textarea
    ) {
      // A direct send tap should not dismiss a mobile keyboard or move desktop caret focus.
      event.preventDefault();
    }
  }

  onPrimaryAction(event: MouseEvent): void {
    if (this.canStartVoice()) {
      if (this.voiceMode() === 'external') this.voiceRequested.emit();
      else this.openVoice();
    } else {
      // A keyboard-activated Send can disappear when the room clears its draft.
      // Return focus synchronously, without reopening the keyboard after the ACK.
      const action = this.primary()?.nativeElement;
      if (
        this.docked() &&
        this.canSubmit() &&
        action &&
        action.ownerDocument.activeElement === action
      ) {
        this.focus();
      }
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
