import { Component, input, model, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { sanitizeUserText } from '../../../../shared/utils/form-validators';

@Component({
  selector: 'app-room-discussion-topic',
  imports: [MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatTooltipModule],
  styles: ':host { display: contents; }',
  template: `
    @if (editing() && canModerate()) {
      <form class="topic-editor-form" (submit)="onSave($event, topic.value)">
        <mat-form-field class="topic-editor-field" subscriptSizing="dynamic">
          <mat-label>Pinned chat topic</mat-label>
          <input
            #topic
            matInput
            maxlength="200"
            [value]="pinnedTopic() ?? ''"
            placeholder="Add a chat topic"
          />
        </mat-form-field>
        <div class="topic-editor-actions">
          <button matButton="tonal" type="submit">Save</button>
          @if (pinnedTopic()) {
            <button matButton="text" type="button" (click)="onUnpin()">Unpin</button>
          }
          <button matButton="text" type="button" (click)="editing.set(false)">Cancel</button>
        </div>
      </form>
    } @else if (pinnedTopic(); as topic) {
      <div class="disc-pinned-topic" id="pinnedChatTopic" role="note" aria-label="Pinned chat topic">
        <div class="disc-pinned-topic-card">
          <span class="disc-pinned-topic-seal" aria-hidden="true">
            <mat-icon class="disc-pinned-topic-icon">push_pin</mat-icon>
          </span>
          <div class="disc-pinned-topic-body">
            <div class="disc-pinned-topic-meta">
              <span class="disc-pinned-topic-label">Room topic</span>
              <span class="disc-pinned-topic-wave" aria-hidden="true">
                <span></span>
                <span></span>
                <span></span>
              </span>
            </div>
            <p class="disc-pinned-topic-text" dir="auto">{{ topic }}</p>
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
  readonly pinnedTopic = input<string | null>(null);
  readonly canModerate = input(false);
  readonly editing = model(false);

  readonly topicChange = output<string>();

  onSave(event: Event, rawValue: string): void {
    event.preventDefault();
    const trimmed = sanitizeUserText(rawValue);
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
}
