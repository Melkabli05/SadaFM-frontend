import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { DialogHeader } from '../../../../shared/ui/dialog-header/dialog-header';

@Component({
  selector: 'app-clear-notifications-dialog',
  imports: [MatDialogModule, AppButton, DialogHeader],
  template: `
    <app-dialog-header title="Clear alert history?" titleId="clearNotificationsTitle" />
    <mat-dialog-content>
      <p>All alerts will be removed from your inbox. This can't be undone.</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <app-button variant="text" type="button" (clicked)="close(false)">Cancel</app-button>
      <app-button variant="destructive" type="button" (clicked)="close(true)">Clear history</app-button>
    </mat-dialog-actions>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClearNotificationsDialog {
  private readonly dialogRef = inject(MatDialogRef<ClearNotificationsDialog, boolean>);

  close(confirmed: boolean): void {
    this.dialogRef.close(confirmed);
  }
}
