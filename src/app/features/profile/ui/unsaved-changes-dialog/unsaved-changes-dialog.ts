import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { DialogHeader } from '../../../../shared/ui/dialog-header/dialog-header';

@Component({
  selector: 'app-unsaved-changes-dialog',
  imports: [MatDialogModule, MatButtonModule, DialogHeader],
  template: `
    <app-dialog-header title="Leave without saving?" />
    <mat-dialog-content>
      <p class="dialog-notice" data-tone="warning">Leaving discards your unsaved changes.</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton="text" type="button" (click)="close(false)" cdkFocusInitial>
        Stay
      </button>
      <button matButton="tonal" type="button" (click)="close(true)">
        Discard &amp; leave
      </button>
    </mat-dialog-actions>
  `,
})
export class UnsavedChangesDialog {
  private readonly dialogRef = inject(MatDialogRef<UnsavedChangesDialog, boolean>);

  close(leave: boolean): void {
    this.dialogRef.close(leave);
  }
}
