import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import type { MessageCorrection } from '../../models/live-room.model';

@Component({
  selector: 'app-room-comment-correction',
  imports: [MatButtonModule, MatIconModule],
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
      @for (part of corr.originalParts; track $index) {
        @if (part.changed) {
          <del class="msg-diff-removed" [attr.aria-label]="'Removed wording: ' + part.text">{{
            part.text
          }}</del>
        } @else {
          <span>{{ part.text }}</span>
        }
      }
    </p>
    <div class="msg-correction-revised-row">
      <mat-icon class="msg-correction-arrow" aria-hidden="true">subdirectory_arrow_right</mat-icon>
      <p class="msg-correction-revised" dir="auto">
        @for (part of corr.correctedParts; track $index) {
          @if (part.changed) {
            <ins class="msg-diff-added" [attr.aria-label]="'Added wording: ' + part.text">{{
              part.text
            }}</ins>
          } @else {
            <span>{{ part.text }}</span>
          }
        }
      </p>
    </div>
    @if (corr.canResolve) {
      <div class="msg-correction-actions">
        <button
          matButton="filled"
          type="button"
          class="msg-correction-accept"
          (click)="resolve.emit('ACCEPTED')"
        >
          <mat-icon aria-hidden="true">check</mat-icon>
          Accept
        </button>
        <button matButton type="button" (click)="resolve.emit('DISMISSED')">Dismiss</button>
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
