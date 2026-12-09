import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { MessageCorrection } from '../../models/live-room.model';

@Component({
  selector: 'app-room-comment-correction',
  imports: [MatIconModule],
  styleUrl: './room-comment-correction.scss',
  template: `
    @let corr = correction();
    <div class="msg-correction-label">
      <mat-icon aria-hidden="true">edit</mat-icon>
      <span>Suggestion</span>
    </div>
    <p class="msg-correction-original">
      @for (part of corr.originalParts; track $index) {
        <span [class.msg-diff-removed]="part.changed">{{ part.text }}</span>{{ $last ? '' : ' ' }}
      }
    </p>
    <div class="msg-correction-revised-row">
      <mat-icon class="msg-correction-arrow" aria-hidden="true">subdirectory_arrow_right</mat-icon>
      <p class="msg-correction-revised">
        @for (part of corr.correctedParts; track $index) {
          <span [class.msg-diff-added]="part.changed">{{ part.text }}</span>{{ $last ? '' : ' ' }}
        }
      </p>
    </div>
    @if (corr.tip) {
      <p class="msg-correction-tip">
        <mat-icon class="msg-correction-tip-icon" aria-hidden="true">lightbulb</mat-icon>
        <span><strong>Tip:</strong> {{ corr.tip }}</span>
      </p>
    }
  `,
})
export class RoomCommentCorrection {
  readonly correction = input.required<MessageCorrection>();
}
