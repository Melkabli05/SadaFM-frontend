import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { DialogHeader } from '../../../../shared/ui/dialog-header/dialog-header';

export interface EndRoomDialogData {
  readonly roomTitle?: string;
  readonly hasOtherParticipants?: boolean;
}

@Component({
  selector: 'app-end-room-dialog',
  imports: [MatDialogModule, MatButtonModule, DialogHeader],
  templateUrl: './end-room-dialog.html',
  styleUrl: './end-room-dialog.scss',
})
export class EndRoomDialog {
  private readonly data = inject<EndRoomDialogData | null>(MAT_DIALOG_DATA, { optional: true });
  readonly roomTitle = this.data?.roomTitle?.trim() || null;
  readonly hasOtherParticipants = this.data?.hasOtherParticipants ?? true;
}
