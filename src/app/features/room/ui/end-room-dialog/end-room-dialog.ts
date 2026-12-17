import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { DialogHeader } from '../../../../shared/ui/dialog-header/dialog-header';

export interface EndRoomDialogData {
  readonly roomTitle?: string;
  readonly hasOtherParticipants?: boolean;
}

@Component({
  selector: 'app-end-room-dialog',
  imports: [MatDialogModule, AppButton, DialogHeader],
  templateUrl: './end-room-dialog.html',
  styleUrl: './end-room-dialog.scss',
})
export class EndRoomDialog {
  private readonly data = inject<EndRoomDialogData | null>(MAT_DIALOG_DATA, { optional: true });
  private readonly dialogRef = inject(MatDialogRef<EndRoomDialog, boolean>);
  readonly roomTitle = this.data?.roomTitle?.trim() || null;
  readonly hasOtherParticipants = this.data?.hasOtherParticipants ?? true;

  close(confirmed?: boolean): void {
    this.dialogRef.close(confirmed);
  }
}
