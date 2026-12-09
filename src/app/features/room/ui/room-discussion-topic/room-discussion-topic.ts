import {
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  blockDroppedImage,
  blockPastedImage,
  containsBlockedImage,
} from '../../../../shared/utils/form-validators';
import {
  buildDiscussionTopicPresentation,
  canSaveTopicDraft,
  normalizeTopicDraft,
  TOPIC_MAX_LENGTH,
} from '../../utils/discussion-topic.utils';

@Component({
  selector: 'app-room-discussion-topic',
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  styleUrl: './room-discussion-topic.scss',
  template: `
    @if (editing() && canModerate()) {
      <form
        #editorForm
        class="topic-editor-form"
        aria-label="Pin a chat topic"
        (submit)="onSave($event)"
        (keydown.escape)="onEscape($event)"
      >
        <div class="topic-editor-pill">
          <mat-icon class="topic-editor-pin" aria-hidden="true">push_pin</mat-icon>
          <input
            #topicInput
            type="text"
            class="topic-editor-input"
            dir="auto"
            inputmode="text"
            enterkeyhint="done"
            autocomplete="off"
            autocapitalize="sentences"
            spellcheck="true"
            aria-label="Chat topic"
            [attr.maxlength]="maxLength"
            [value]="draft()"
            [placeholder]="pinnedTopic() ? 'Update chat topic…' : 'Set a chat topic…'"
            (input)="onDraftInput($event)"
            (focus)="onInputFocus()"
            (paste)="onPaste($event)"
            (drop)="onDrop($event)"
            (dragover)="$event.preventDefault()"
          />
          @if (draft().length >= 160) {
            <span
              class="topic-editor-remaining"
              [class.is-urgent]="maxLength - draft().length <= 15"
              aria-hidden="true"
            >
              {{ maxLength - draft().length }}
            </span>
          }
          <div class="topic-editor-actions">
            @if (draft().length > 0) {
              <button
                type="button"
                class="topic-editor-clear"
                aria-label="Clear topic draft"
                matTooltip="Clear"
                (click)="onClearDraft()"
              >
                <mat-icon aria-hidden="true">cancel</mat-icon>
              </button>
            }
            <button
              matIconButton
              type="submit"
              class="topic-editor-submit"
              aria-label="Pin topic"
              matTooltip="Pin topic"
              [disabled]="!canSave()"
            >
              <mat-icon aria-hidden="true">check</mat-icon>
            </button>
          </div>
        </div>
        <button
          type="button"
          class="topic-editor-cancel"
          aria-label="Cancel editing topic"
          matTooltip="Cancel"
          (click)="onCancel()"
        >
          <mat-icon aria-hidden="true">close</mat-icon>
        </button>
      </form>
    } @else if (topicPresentation(); as topicMeta) {
      <div
        class="disc-pinned-topic"
        id="pinnedChatTopic"
        role="note"
        [attr.aria-label]="topicMeta.ariaLabel"
      >
        <div class="disc-pinned-topic-card" [class.is-replying]="replying()">
          <span class="disc-pinned-topic-seal" aria-hidden="true">
            <mat-icon class="disc-pinned-topic-icon">push_pin</mat-icon>
          </span>

          <div class="disc-pinned-topic-content">
            <p
              #topicText
              class="disc-pinned-topic-text"
              dir="auto"
              [class.is-expanded]="expanded()"
            >
              {{ topicMeta.text }}
            </p>
            @if (canReply() || showExpandControl()) {
              <div class="disc-pinned-topic-footer">
                @if (canReply()) {
                  <button
                    type="button"
                    class="disc-pinned-topic-cta"
                    [class.is-active]="replying()"
                    [attr.aria-pressed]="replying()"
                    (click)="engageTopic.emit()"
                  >
                    <mat-icon aria-hidden="true">chat_bubble_outline</mat-icon>
                    <span>Reply in chat</span>
                  </button>
                }
                @if (showExpandControl()) {
                  <button
                    type="button"
                    class="disc-pinned-topic-more"
                    [attr.aria-expanded]="expanded()"
                    (click)="toggleExpanded()"
                  >
                    {{ expanded() ? 'Show less' : 'Show more' }}
                  </button>
                }
              </div>
            }
          </div>

          @if (canModerate()) {
            <div class="disc-pinned-topic-actions">
              <button
                type="button"
                class="disc-pinned-topic-btn"
                aria-label="Edit pinned topic"
                matTooltip="Edit topic"
                (click)="editing.set(true)"
              >
                <mat-icon aria-hidden="true">edit</mat-icon>
              </button>
              <button
                type="button"
                class="disc-pinned-topic-btn"
                aria-label="Unpin chat topic"
                matTooltip="Unpin topic"
                (click)="topicChange.emit('')"
              >
                <mat-icon aria-hidden="true">close</mat-icon>
              </button>
            </div>
          }
        </div>
      </div>
    }
  `,
})
export class RoomDiscussionTopic {
  private readonly destroyRef = inject(DestroyRef);
  private readonly topicInputRef = viewChild<ElementRef<HTMLInputElement>>('topicInput');
  private readonly editorFormRef = viewChild<ElementRef<HTMLFormElement>>('editorForm');
  private readonly topicTextRef = viewChild<ElementRef<HTMLParagraphElement>>('topicText');

  readonly maxLength = TOPIC_MAX_LENGTH;
  readonly pinnedTopic = input<string | null>(null);
  readonly canModerate = input(false);
  readonly canReply = input(true);
  readonly replying = input(false);
  readonly editing = model(false);

  readonly topicChange = output<string>();
  readonly engageTopic = output<void>();

  readonly topicPresentation = computed(() => buildDiscussionTopicPresentation(this.pinnedTopic()));
  readonly expanded = linkedSignal({
    source: () => this.pinnedTopic() ?? null,
    computation: () => false,
  });
  readonly draft = linkedSignal({
    source: () => ({ open: this.editing(), topic: this.pinnedTopic() ?? '' }),
    computation: ({ topic }) => topic,
  });
  readonly canSave = computed(() => canSaveTopicDraft(this.draft(), this.pinnedTopic()));

  private readonly measuredOverflow = signal<boolean | null>(null);
  readonly showExpandControl = computed(() => {
    const meta = this.topicPresentation();
    if (!meta) return false;
    if (this.expanded()) return true;
    const measured = this.measuredOverflow();
    return measured !== null ? measured : meta.canExpand;
  });

  constructor() {
    let observer: ResizeObserver | null = null;

    effect(() => {
      this.pinnedTopic();
      this.measuredOverflow.set(null);
    });

    effect(() => {
      if (!this.editing()) return;
      const inputEl = this.topicInputRef()?.nativeElement;
      if (inputEl) {
        queueMicrotask(() => {
          inputEl.focus();
          const len = inputEl.value.length;
          inputEl.setSelectionRange?.(len, len);
        });
      }
    });

    effect(() => {
      observer?.disconnect();
      observer = null;
      const textEl = this.topicTextRef()?.nativeElement;
      if (!textEl || typeof ResizeObserver === 'undefined') return;
      observer = new ResizeObserver(() => this.measureTopicOverflow(textEl));
      observer.observe(textEl);
    });

    afterRenderEffect({
      read: () => {
        const textEl = this.topicTextRef()?.nativeElement;
        if (!textEl) return;
        this.topicPresentation();
        this.expanded();
        this.measureTopicOverflow(textEl);
      },
    });

    this.destroyRef.onDestroy(() => observer?.disconnect());
  }

  collapse(): void {
    this.expanded.set(false);
  }

  toggleExpanded(): void {
    this.expanded.update((open) => !open);
  }

  onDraftInput(event: Event): void {
    const raw = event.target instanceof HTMLInputElement ? event.target.value : '';
    if (containsBlockedImage(raw)) {
      if (event.target instanceof HTMLInputElement) {
        event.target.value = this.draft();
      }
      return;
    }
    this.draft.set(raw);
  }

  onPaste(event: ClipboardEvent): void {
    blockPastedImage(event);
  }

  onDrop(event: DragEvent): void {
    blockDroppedImage(event);
  }

  onInputFocus(): void {
    const formEl = this.editorFormRef()?.nativeElement;
    if (!formEl || typeof formEl.scrollIntoView !== 'function') return;
    requestAnimationFrame(() => formEl.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }

  onClearDraft(): void {
    this.draft.set('');
    this.topicInputRef()?.nativeElement.focus();
  }

  onSave(event: Event): void {
    event.preventDefault();
    const raw = this.draft();
    if (!canSaveTopicDraft(raw, this.pinnedTopic())) return;
    const normalized = normalizeTopicDraft(raw);
    this.topicChange.emit(normalized);
    this.editing.set(false);
  }

  onCancel(): void {
    this.editing.set(false);
  }

  onEscape(event: Event): void {
    event.stopPropagation();
    this.topicInputRef()?.nativeElement.blur();
    this.editing.set(false);
  }

  private measureTopicOverflow(textEl: HTMLParagraphElement): void {
    if (textEl.clientHeight <= 0 || this.expanded()) return;
    const isOverflowing = textEl.scrollHeight > textEl.clientHeight + 2;
    if (this.measuredOverflow() !== isOverflowing) {
      this.measuredOverflow.set(isOverflowing);
    }
  }
}
