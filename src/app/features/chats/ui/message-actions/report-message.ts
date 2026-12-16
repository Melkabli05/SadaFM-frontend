import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_BOTTOM_SHEET_DATA, MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatRadioModule } from '@angular/material/radio';
import type { ReportReason } from '../../data-access/chats.api';

export interface ReportMessageData {
  readonly preview: string | null;
}

const REPORT_REASONS = [
  { value: 'SPAM', label: 'Spam' },
  { value: 'HARASSMENT', label: 'Harassment' },
  { value: 'UNSAFE_CONTENT', label: 'Inappropriate content' },
  { value: 'OTHER', label: 'Other' },
] as const satisfies readonly { readonly value: ReportReason; readonly label: string }[];

@Component({
  selector: 'app-report-message-picker',
  imports: [MatButtonModule, MatRadioModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.sheet]': 'isSheet' },
  template: `
    <h2 tabindex="-1">Report message</h2>
    @if (data.preview; as preview) {
      <blockquote dir="auto">{{ preview }}</blockquote>
    }
    <form (submit)="submit($event)">
      <mat-radio-group aria-label="Report reason" (change)="selected.set($event.value)">
        @for (reason of reasons; track reason.value) {
          <mat-radio-button [value]="reason.value">{{ reason.label }}</mat-radio-button>
        }
      </mat-radio-group>
      <div class="controls">
        <button matButton type="button" (click)="close()">Cancel</button>
        <button matButton="filled" type="submit" [disabled]="!selected()">Submit report</button>
      </div>
    </form>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      overflow: auto;
      padding: var(--sp-l);
    }

    :host(.sheet) {
      overflow: visible;
      padding: 0 0 env(safe-area-inset-bottom, 0px);
    }

    h2 {
      margin: 0 0 var(--sp-s);
      font: var(--mat-sys-title-medium);
    }

    blockquote {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 3;
      overflow: hidden;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
      margin: 0 0 var(--sp-s);
      padding: var(--sp-xs) var(--sp-s);
      border-radius: var(--shape-m);
      background: var(--mat-sys-surface-container);
    }

    mat-radio-group {
      display: grid;
      min-inline-size: 0;
    }

    mat-radio-button {
      display: grid;
      align-items: center;
      min-block-size: var(--touch-min);
      overflow-wrap: anywhere;
    }

    .controls {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--sp-xs);
      margin-block-start: var(--sp-m);
    }

    .controls button {
      min-block-size: var(--touch-min);
      border-radius: var(--shape-full);
    }
  `,
})
export class ReportMessagePicker {
  private readonly sheet = inject<MatBottomSheetRef<ReportMessagePicker, ReportReason>>(
    MatBottomSheetRef,
    { optional: true },
  );
  private readonly dialog = inject<MatDialogRef<ReportMessagePicker, ReportReason>>(MatDialogRef, {
    optional: true,
  });
  protected readonly isSheet = this.sheet !== null;
  protected readonly data = this.isSheet
    ? inject<ReportMessageData>(MAT_BOTTOM_SHEET_DATA)
    : inject<ReportMessageData>(MAT_DIALOG_DATA);
  protected readonly reasons = REPORT_REASONS;
  protected readonly selected = signal<ReportReason | null>(null);

  protected submit(event: Event): void {
    event.preventDefault();
    const reason = this.selected();
    if (reason && REPORT_REASONS.some((entry) => entry.value === reason)) this.close(reason);
  }

  protected close(reason?: ReportReason): void {
    if (this.sheet) this.sheet.dismiss(reason);
    else this.dialog?.close(reason);
  }
}
