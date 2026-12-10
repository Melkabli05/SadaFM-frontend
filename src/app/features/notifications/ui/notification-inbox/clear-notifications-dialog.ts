import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';

@Component({
  selector: 'app-clear-notifications-dialog',
  imports: [MatDialogModule, MatButtonModule],
  template: `
    <h2 mat-dialog-title id="clearNotificationsTitle">Clear notification history?</h2>
    <mat-dialog-content>
      <p>All notifications will be removed from your inbox. This can't be undone.</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton="text" type="button" [mat-dialog-close]="false">Cancel</button>
      <button matButton="filled" class="btn-danger-filled" type="button" [mat-dialog-close]="true">
        Clear history
      </button>
    </mat-dialog-actions>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClearNotificationsDialog {}
