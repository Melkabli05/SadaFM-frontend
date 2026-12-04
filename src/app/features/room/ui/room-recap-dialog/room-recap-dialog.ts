import type { BreakpointObserver } from '@angular/cdk/layout';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import type { ToastNotifier } from '../../../../core/services/toast-notifier';
import type { RoomSessionRecap } from '../../models/live-room.model';
import { buildRecapCopyText } from '../../services/room-recap.service';

export interface RoomRecapDialogData {
  readonly recap: RoomSessionRecap;
  readonly onCopySuccess: () => void;
  readonly onCopyError: () => void;
}

export function openRoomRecapDialog(
  dialog: MatDialog,
  breakpoints: BreakpointObserver,
  recap: RoomSessionRecap,
  toast: ToastNotifier,
): void {
  const isMobile = breakpoints.isMatched('(max-width: 47.99rem)');
  dialog.open<RoomRecapDialog, RoomRecapDialogData, void>(RoomRecapDialog, {
    data: {
      recap,
      onCopySuccess: () => toast.show('Session notes copied.'),
      onCopyError: () => toast.show("Couldn't copy session notes."),
    },
    autoFocus: 'first-tabbable',
    maxWidth: isMobile ? '100vw' : '480px',
    width: isMobile ? '100vw' : '480px',
    ...(isMobile ? { panelClass: 'spd-sheet-panel' } : {}),
  });
}

@Component({
  selector: 'app-room-recap-dialog',
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  styles: `
    :host {
      display: block;
    }
  `,
  template: `
    @let recap = data.recap;
    <div class="recap-head">
      <div class="recap-title-stack">
        <h2 mat-dialog-title>Session notes</h2>
        <p class="recap-subtitle" dir="auto">
          {{ recap.roomTitle }} · {{ recap.practiseLang }} · {{ formatDuration(recap.durationSeconds) }}
        </p>
      </div>
    </div>

    <mat-dialog-content class="recap-content">
      <div class="recap-stats-grid" role="list" aria-label="Session highlights">
        <div class="recap-stat-cell" role="listitem">
          <strong class="recap-stat-value">{{ recap.correctionsReceived.length }}</strong>
          <span class="recap-stat-label">Phrases</span>
        </div>
        <div class="recap-stat-cell" role="listitem">
          <strong class="recap-stat-value">{{ recap.activitiesPlayed }}</strong>
          <span class="recap-stat-label">Warm-ups</span>
        </div>
        <div class="recap-stat-cell" role="listitem">
          <strong class="recap-stat-value">{{ recap.pollsVoted }}</strong>
          <span class="recap-stat-label">Polls</span>
        </div>
        <div class="recap-stat-cell" role="listitem">
          <strong class="recap-stat-value">{{ recap.storyLinesAdded }}</strong>
          <span class="recap-stat-label">Story lines</span>
        </div>
      </div>

      @if (recap.correctionsReceived.length > 0) {
        <div class="recap-notes-section">
          <h3 class="recap-section-heading">Corrections & natural phrasing</h3>
          <ul class="recap-notes-list">
            @for (note of recap.correctionsReceived; track note.id) {
              <li class="recap-note-item">
                <p class="recap-note-diff" dir="auto">
                  @if (note.original) {
                    <span class="recap-note-orig">{{ note.original }}</span>
                    <span class="recap-note-arrow" aria-hidden="true">→</span>
                  }
                  <strong class="recap-note-fixed">{{ note.corrected }}</strong>
                </p>
                @if (note.tip) {
                  <p class="recap-note-tip" dir="auto">{{ note.tip }}</p>
                }
                <span class="recap-note-author">By {{ note.author }}</span>
              </li>
            }
          </ul>
        </div>
      } @else {
        <p class="recap-empty-copy">
          Corrections or phrase suggestions shared with you during the room will appear here as study notes.
        </p>
      }
    </mat-dialog-content>

    <mat-dialog-actions class="recap-actions" align="end">
      <button matButton="text" type="button" mat-dialog-close>Done</button>
      <button
        matButton="tonal"
        type="button"
        id="copyRecapNotesBtn"
        (click)="copyNotes()"
      >
        <mat-icon aria-hidden="true">content_copy</mat-icon>
        <span>Copy phrase notes</span>
      </button>
    </mat-dialog-actions>
  `,
})
export class RoomRecapDialog {
  readonly data = inject<RoomRecapDialogData>(MAT_DIALOG_DATA);

  formatDuration(totalSeconds: number): string {
    if (totalSeconds < 60) return `${totalSeconds}s`;
    const mins = Math.round(totalSeconds / 60);
    return `${mins} min`;
  }

  copyNotes(): void {
    const text = buildRecapCopyText(this.data.recap);
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      this.data.onCopyError();
      return;
    }
    void navigator.clipboard.writeText(text).then(
      () => this.data.onCopySuccess(),
      () => this.data.onCopyError(),
    );
  }
}
