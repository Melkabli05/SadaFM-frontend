import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MatDialogModule,
  MatDialogRef,
  MatDialogState,
} from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

let nextTitleId = 0;

/**
 * The one shared dialog header for SadaFM: title, optional subtitle,
 * optional close button and a projected actions slot
 * (`<ng-content select="[dialogHeaderActions]" />`).
 *
 * The title renders as a real `mat-dialog-title`, so MatDialog keeps
 * wiring `aria-labelledby` to it; pass `titleId` where a surface (or a
 * spec) already names the heading. `focusInitial` marks the title as
 * the dialog's initial focus target, as the searchable picker does.
 *
 * Close behaviour: clicking the close button emits `closed` first, so a
 * consumer handler (bottom-sheet refs, cleanup, a result payload) wins;
 * if the dialog is still open afterwards the header closes it itself.
 * Bottom-sheet consumers must handle `closed`, there is no dialog ref
 * for the header to close. `padded` defaults to the standard dialog
 * padding; set it false inside a container that already pads (room
 * invite, profile sheet).
 *
 * Bespoke headers stay local: the engagement studio sheet (handle,
 * activity icon, context badge, tabs) and the stage invite (avatar with
 * mic badge) are not title/subtitle/close rows.
 */
@Component({
  selector: 'app-dialog-header',
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dialog-header.html',
  styleUrl: './dialog-header.scss',
})
export class DialogHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
  readonly showClose = input(false);
  readonly closeDisabled = input(false);
  readonly closeLabel = input('Close');
  readonly titleId = input<string | null>(null);
  readonly focusInitial = input(false);
  readonly padded = input(true);

  readonly closed = output<void>();

  private readonly dialogRef = inject(MatDialogRef<unknown, unknown>, {
    optional: true,
  });
  private readonly fallbackTitleId = `dialog-header-title-${++nextTitleId}`;

  readonly resolvedTitleId = computed(
    () => this.titleId() ?? this.fallbackTitleId,
  );

  onClose(): void {
    if (this.closeDisabled()) return;
    this.closed.emit();
    if (this.dialogRef?.getState() === MatDialogState.OPEN) {
      this.dialogRef.close();
    }
  }
}
