import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { DialogHeader } from '../../../../shared/ui/dialog-header/dialog-header';

/**
 * Explains how partner match fit is determined. Opened from the People
 * page info button so the explanation is reachable by click/tap and
 * keyboard alike (a hover tooltip alone is not).
 */
@Component({
  selector: 'app-match-info-dialog',
  imports: [MatDialogModule, MatButtonModule, DialogHeader],
  template: `
    <app-dialog-header title="How partner matches are determined" titleId="matchInfoTitle" />
    <mat-dialog-content>
      <p>{{ message }}</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton="filled" type="button" mat-dialog-close>Got it</button>
    </mat-dialog-actions>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchInfoDialog {
  readonly message = inject<string>(MAT_DIALOG_DATA);
}
