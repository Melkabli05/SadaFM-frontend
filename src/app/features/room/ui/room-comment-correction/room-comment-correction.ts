import { Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import type { MessageCorrection } from '../../models/live-room.model';

@Component({
  selector: 'app-room-comment-correction',
  imports: [AppButton, MatIconModule],
  styleUrl: './room-comment-correction.scss',
  template: `
    @let corr = correction();
    <div class="msg-correction-label">
      <mat-icon aria-hidden="true">edit</mat-icon>
      <span>Correction</span>
      @switch (corr.status) {
        @case ('ACCEPTED') {
          <span class="msg-correction-status is-accepted">
            <mat-icon aria-hidden="true">check</mat-icon>Accepted
          </span>
        }
        @case ('DISMISSED') {
          <span class="msg-correction-status is-dismissed">Dismissed</span>
        }
      }
    </div>
    <p class="msg-correction-original" dir="auto">
      <span class="sr-only">Original wording: </span>
      @for (part of corr.originalParts; track $index) {
        @if (part.changed) {
          <del class="msg-diff-removed"
            ><span class="sr-only">Removed wording: </span>{{ part.text }}</del
          >
        } @else {
          <span>{{ part.text }}</span>
        }
      }
    </p>
    <div class="msg-correction-revised-row">
      <mat-icon class="msg-correction-arrow" aria-hidden="true">subdirectory_arrow_right</mat-icon>
      <p class="msg-correction-revised" dir="auto">
        <span class="sr-only">Corrected wording: </span>
        @for (part of corr.correctedParts; track $index) {
          @if (part.changed) {
            <ins class="msg-diff-added"
              ><span class="sr-only">Added wording: </span>{{ part.text }}</ins
            >
          } @else {
            <span>{{ part.text }}</span>
          }
        }
      </p>
    </div>
    @if (corr.canResolve) {
      <div class="msg-correction-actions">
        <app-button
          variant="primary"
          type="button"
          class="msg-correction-accept"
          icon="check"
          (clicked)="resolve.emit('ACCEPTED')"
        >
          Accept
        </app-button>
        <app-button variant="text" type="button" (clicked)="resolve.emit('DISMISSED')"
          >Dismiss</app-button
        >
      </div>
    }
    @if (corr.tip) {
      <p class="msg-correction-tip" dir="auto">
        <mat-icon class="msg-correction-tip-icon" aria-hidden="true">lightbulb</mat-icon>
        <span><strong>Tip:</strong> {{ corr.tip }}</span>
      </p>
    }
  `,
})
export class RoomCommentCorrection {
  readonly correction = input.required<MessageCorrection>();
  /** The corrected author's answer; only rendered when correction().canResolve. */
  readonly resolve = output<'ACCEPTED' | 'DISMISSED'>();
}
