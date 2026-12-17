import { A11yModule } from '@angular/cdk/a11y';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  type Signal,
} from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { UserAvatar } from '../../../../shared/ui/user-avatar/user-avatar';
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

const COUNTDOWN_TICK_MS = 250;

@Component({
  selector: 'app-stage-invite-dialog',
  imports: [
    A11yModule,
    AppButton,
    MatDialogModule,
    MatIconModule,
    MatProgressBarModule,
    UserAvatar,
  ],
  templateUrl: './stage-invite-dialog.html',
  styleUrl: './stage-invite-dialog.scss',
})
export class StageInviteDialog {
  private readonly data = inject<StageInviteDialogData>(MAT_DIALOG_DATA);
  private readonly destroyRef = inject(DestroyRef);

  private readonly nowMs = signal(Date.now());
  private readonly initialDurationByInvite = new Map<string, number>();

  readonly currentInvite = computed(() => this.data.invite() ?? this.data.initialInvite);
  readonly isAccepting = computed(
    () => this.data.checkingMic() || this.currentInvite().pending === 'acceptingInvite',
  );
  readonly isDeclining = computed(() => this.currentInvite().pending === 'decliningInvite');
  readonly isBusy = computed(() => this.isAccepting() || this.isDeclining());
  readonly errorMessage = computed(() => this.data.micError() ?? this.data.actionError());

  readonly expiresAtMs = computed<number | null>(() => {
    const raw = this.currentInvite().expiresAt;
    if (!raw) return null;
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) ? parsed : null;
  });

  readonly remainingMs = computed<number | null>(() => {
    const expires = this.expiresAtMs();
    if (expires === null) return null;
    return Math.max(0, expires - this.nowMs());
  });

  readonly countdownSeconds = computed<number | null>(() => {
    const remaining = this.remainingMs();
    if (remaining === null) return null;
    return Math.ceil(remaining / 1000);
  });

  readonly countdownPercent = computed<number>(() => {
    const remaining = this.remainingMs();
    if (remaining === null) return 0;
    const inviteId = this.currentInvite().inviteId;
    const total = this.initialDurationByInvite.get(inviteId) ?? Math.max(remaining, 1);
    return Math.max(0, Math.min(100, (remaining / total) * 100));
  });

  readonly countdownLabel = computed<string | null>(() => {
    const seconds = this.countdownSeconds();
    if (seconds === null) return null;
    if (seconds <= 0) return 'Expiring…';
    return seconds === 1 ? 'Expires in 1s' : `Expires in ${seconds}s`;
  });

  constructor() {
    let timer: ReturnType<typeof setInterval> | null = null;

    const clearTimer = (): void => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };

    effect(() => {
      const invite = this.currentInvite();
      const expires = this.expiresAtMs();
      if (expires === null) {
        clearTimer();
        return;
      }
      const now = Date.now();
      this.nowMs.set(now);
      if (!this.initialDurationByInvite.has(invite.inviteId)) {
        this.initialDurationByInvite.set(invite.inviteId, Math.max(1000, expires - now));
      }
      if (timer === null) {
        timer = setInterval(() => {
          this.nowMs.set(Date.now());
        }, COUNTDOWN_TICK_MS);
      }
    });

    this.destroyRef.onDestroy(clearTimer);
  }

  accept(): void {
    if (this.isBusy()) return;
    this.data.onAccept();
  }

  decline(): void {
    if (this.isBusy()) return;
    this.data.onDecline();
  }
}
