import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { DialogHeader } from '../../../../shared/ui/dialog-header/dialog-header';

/**
 * Explains how partner match fit is determined. Opened from the People
 * page info button so the explanation is reachable by click/tap and
 * keyboard alike (a hover tooltip alone is not).
 */
@Component({
  selector: 'app-match-info-dialog',
  imports: [MatDialogModule, AppButton, DialogHeader],
  template: `
    <app-dialog-header title="How partner matches are determined" titleId="matchInfoTitle" />
    <mat-dialog-content>
      <p>{{ message }}</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <app-button variant="primary" type="button" (clicked)="close()">Got it</app-button>
    </mat-dialog-actions>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchInfoDialog {
  readonly message = inject<string>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<MatchInfoDialog>);

  close(): void {
    this.dialogRef.close();
  }
}
