import {
  Component,
  computed,
  effect,
  ElementRef,
  input,
  linkedSignal,
  model,
  output,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { sanitizeUserText } from '../../../../shared/utils/form-validators';
import { buildDiscussionTopicPresentation } from '../../utils/discussion-topic.utils';

@Component({
  selector: 'app-room-discussion-topic',
  imports: [MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatTooltipModule],
  styles: ':host { display: contents; }',
  template: `
    @if (editing() && canModerate()) {
      <form
        class="topic-editor-form"
        (submit)="onSave($event)"
        (keydown.escape)="onCancel()"
      >
        <mat-form-field class="topic-editor-field" subscriptSizing="dynamic">
          <mat-label>Chat topic</mat-label>
          <input
            #topicInput
            matInput
            maxlength="200"
            [value]="draft()"
            (input)="onDraftInput($event)"
            placeholder="Ask a question or share a prompt…"
          />
        </mat-form-field>
        <div class="topic-editor-footer">
          <span class="topic-editor-count" aria-hidden="true">{{ draft().length }}/200</span>
          <div class="topic-editor-actions">
            @if (pinnedTopic()) {
              <button matButton="text" type="button" (click)="onUnpin()">Remove</button>
            }
            <button matButton="text" type="button" (click)="onCancel()">Cancel</button>
            <button matButton="tonal" type="submit">Pin topic</button>
          </div>
        </div>
      </form>
    } @else if (topicPresentation(); as topicMeta) {
      <div
        class="disc-pinned-topic"
        id="pinnedChatTopic"
        role="note"
        [attr.aria-label]="topicMeta.ariaLabel"
      >
        <div class="disc-pinned-topic-card">
          <span class="disc-pinned-topic-seal" aria-hidden="true">
            <mat-icon class="disc-pinned-topic-icon">push_pin</mat-icon>
          </span>

          <div class="disc-pinned-topic-content">
            <p class="disc-pinned-topic-text" dir="auto" [class.is-expanded]="expanded()">
              {{ topicMeta.text }}
            </p>
            @if (canReply() || topicMeta.canExpand) {
              <div class="disc-pinned-topic-footer">
                @if (canReply()) {
                  <button
                    type="button"
                    class="disc-pinned-topic-cta"
                    (click)="engageTopic.emit()"
                  >
                    <mat-icon aria-hidden="true">chat_bubble_outline</mat-icon>
                    <span>Reply in chat</span>
                  </button>
                }
                @if (topicMeta.canExpand) {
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
  private readonly topicInputRef = viewChild<ElementRef<HTMLInputElement>>('topicInput');

  readonly pinnedTopic = input<string | null>(null);
  readonly canModerate = input(false);
  readonly canReply = input(true);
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

  constructor() {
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
  }

  toggleExpanded(): void {
    this.expanded.update((open) => !open);
  }

  onDraftInput(event: Event): void {
    const value = event.target instanceof HTMLInputElement ? event.target.value : '';
    this.draft.set(value);
  }

  onSave(event: Event): void {
    event.preventDefault();
    const trimmed = sanitizeUserText(this.draft());
    if (!trimmed && !this.pinnedTopic()) {
      this.editing.set(false);
      return;
    }
    this.topicChange.emit(trimmed);
    this.editing.set(false);
  }

  onUnpin(): void {
    this.topicChange.emit('');
    this.editing.set(false);
  }

  onCancel(): void {
    this.editing.set(false);
  }
}
