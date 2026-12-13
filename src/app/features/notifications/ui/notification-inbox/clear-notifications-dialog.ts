import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { DialogHeader } from '../../../../shared/ui/dialog-header/dialog-header';

@Component({
  selector: 'app-clear-notifications-dialog',
  imports: [MatDialogModule, MatButtonModule, DialogHeader],
  template: `
    <app-dialog-header title="Clear notification history?" titleId="clearNotificationsTitle" />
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
