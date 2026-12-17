import { Component, inject } from '@angular/core';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { DialogHeader } from '../../../../shared/ui/dialog-header/dialog-header';

@Component({
  selector: 'app-unsaved-changes-dialog',
  imports: [MatDialogModule, AppButton, DialogHeader],
  template: `
    <app-dialog-header title="Leave without saving?" />
    <mat-dialog-content>
      <p class="dialog-notice" data-tone="warning">Leaving discards your unsaved changes.</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <app-button variant="text" type="button" (clicked)="close(false)" [focusInitial]="true">
        Stay
      </app-button>
      <app-button variant="tonal" type="button" (clicked)="close(true)">
        Discard &amp; leave
      </app-button>
    </mat-dialog-actions>
  `,
})
export class UnsavedChangesDialog {
  private readonly dialogRef = inject(MatDialogRef<UnsavedChangesDialog, boolean>);

  close(leave: boolean): void {
    this.dialogRef.close(leave);
  }
}
