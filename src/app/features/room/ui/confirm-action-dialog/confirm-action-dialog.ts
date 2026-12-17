import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { DialogHeader } from '../../../../shared/ui/dialog-header/dialog-header';
import type { ConfirmActionDialogData } from '../../models/live-room.model';

@Component({
  selector: 'app-confirm-action-dialog',
  imports: [MatDialogModule, AppButton, DialogHeader],
  template: `
    <app-dialog-header [title]="data.title" />
    <mat-dialog-content>
      <p class="dialog-notice" [attr.data-tone]="data.danger ? 'danger' : null">
        {{ data.message }}
      </p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <app-button variant="text" type="button" (clicked)="close(false)">Cancel</app-button>
      <app-button
        [variant]="data.danger ? 'destructive' : 'primary'"
        type="button"
        buttonId="confirmActionBtn"
        (clicked)="close(true)"
      >
        {{ data.confirmLabel }}
      </app-button>
    </mat-dialog-actions>
  `,
})
export class ConfirmActionDialog {
  readonly data = inject<ConfirmActionDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<ConfirmActionDialog, boolean>);

  close(confirmed: boolean): void {
    this.dialogRef.close(confirmed);
  }
}
