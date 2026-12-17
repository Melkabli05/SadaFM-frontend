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
  templateUrl: './report-message.html',
  styleUrl: './report-message.scss',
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
