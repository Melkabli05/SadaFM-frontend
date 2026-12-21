import { Component, computed, effect, inject, signal, type Signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { UserAvatar } from '../../../../shared/ui/user-avatar/user-avatar';
import type { ActiveStageInvite } from '../../models/stage-request.model';

export type StageInviteDialogCloseReason =
  'accepted' | 'declined' | 'settled' | 'replaced' | 'destroyed';

export interface StageInviteDialogData {
  readonly initialInvite: ActiveStageInvite;
  readonly invite: Signal<ActiveStageInvite | null>;
  readonly micError: Signal<string | null>;
  readonly actionError: Signal<string | null>;
  readonly checkingMic: Signal<boolean>;
  readonly onAccept: () => void;
  readonly onDecline: () => void;
  readonly onClose: () => void;
}

const SECOND_MS = 1_000;
const STAGE_INVITE_WINDOW_MS = 60 * SECOND_MS;

@Component({
  selector: 'app-stage-invite-dialog',
  imports: [AppButton, MatDialogModule, MatIconModule, MatProgressSpinnerModule, UserAvatar],
  templateUrl: './stage-invite-dialog.html',
  styleUrl: './stage-invite-dialog.scss',
})
export class StageInviteDialog {
  private readonly data = inject<StageInviteDialogData>(MAT_DIALOG_DATA);

  private readonly nowMs = signal(Date.now());

  readonly ringSize = 80;
  readonly ringStroke = 4;

  readonly currentInvite = computed(() => this.data.invite() ?? this.data.initialInvite);
  readonly isAccepting = computed(
    () => this.data.checkingMic() || this.currentInvite().pending === 'acceptingInvite',
  );
  readonly isDeclining = computed(() => this.currentInvite().pending === 'decliningInvite');
  readonly isBusy = computed(() => this.isAccepting() || this.isDeclining());
  readonly errorMessage = computed(() => this.data.micError() ?? this.data.actionError());

  private readonly expiresAtMs = computed<number | null>(() => {
    const raw = this.currentInvite().expiresAt;
    if (!raw) return null;
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) ? parsed : null;
  });

  private readonly remainingMs = computed<number | null>(() => {
    const expires = this.expiresAtMs();
    if (expires === null) return null;
    return Math.max(0, expires - this.nowMs());
  });

  readonly countdownSeconds = computed<number | null>(() => {
    const remaining = this.remainingMs();
    if (remaining === null) return null;
    return Math.ceil(remaining / SECOND_MS);
  });

  readonly countdownClock = computed(() => {
    const seconds = this.countdownSeconds();
    if (seconds === null || seconds === 0) return null;
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  });

  readonly countdownPercent = computed(() =>
    Math.min(100, ((this.remainingMs() ?? 0) / STAGE_INVITE_WINDOW_MS) * 100),
  );
  readonly isExpired = computed(() => this.countdownSeconds() === 0);
  readonly isEndingSoon = computed(() => {
    const seconds = this.countdownSeconds();
    return seconds !== null && seconds > 0 && seconds <= 10;
  });

  constructor() {
    effect((onCleanup) => {
      const expiresAt = this.expiresAtMs();
      if (expiresAt === null) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const tick = (): void => {
        const now = Date.now();
        this.nowMs.set(now);
        const remaining = expiresAt - now;
        if (remaining > 0) {
          timer = setTimeout(tick, ((remaining - 1) % SECOND_MS) + 1);
        }
      };
      tick();
      onCleanup(() => clearTimeout(timer));
    });
  }

  accept(): void {
    if (this.isBusy() || this.hasReachedDeadline()) return;
    this.data.onAccept();
  }

  private hasReachedDeadline(): boolean {
    const expiresAt = this.expiresAtMs();
    return expiresAt !== null && expiresAt <= Date.now();
  }

  decline(): void {
    if (this.isBusy()) return;
    if (this.hasReachedDeadline()) this.data.onClose();
    else this.data.onDecline();
  }
}
