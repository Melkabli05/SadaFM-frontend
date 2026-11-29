import { A11yModule } from '@angular/cdk/a11y';
import { Component, computed, inject, type Signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import type { ActiveStageInvite } from '../../models/stage-request.model';

export type StageInviteDialogCloseReason =
  | 'accepted'
  | 'declined'
  | 'settled'
  | 'replaced'
  | 'destroyed';

export interface StageInviteDialogData {
  readonly initialInvite: ActiveStageInvite;
  readonly invite: Signal<ActiveStageInvite | null>;
  readonly micError: Signal<string | null>;
  readonly actionError: Signal<string | null>;
  readonly checkingMic: Signal<boolean>;
  readonly onAccept: () => void;
  readonly onDecline: () => void;
}

@Component({
  selector: 'app-stage-invite-dialog',
  imports: [A11yModule, MatButtonModule, MatDialogModule, MatIconModule],
  templateUrl: './stage-invite-dialog.html',
  styleUrl: './stage-invite-dialog.scss',
})
export class StageInviteDialog {
  private readonly data = inject<StageInviteDialogData>(MAT_DIALOG_DATA);

  readonly currentInvite = computed(() => this.data.invite() ?? this.data.initialInvite);
  readonly isAccepting = computed(
    () => this.data.checkingMic() || this.currentInvite().pending === 'acceptingInvite',
  );
  readonly isDeclining = computed(() => this.currentInvite().pending === 'decliningInvite');
  readonly isBusy = computed(() => this.isAccepting() || this.isDeclining());
  readonly errorMessage = computed(() => this.data.micError() ?? this.data.actionError());

  accept(): void {
    if (this.isBusy()) return;
    this.data.onAccept();
  }

  decline(): void {
    if (this.isBusy()) return;
    this.data.onDecline();
  }
}
