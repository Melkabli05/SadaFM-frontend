import { LiveAnnouncer } from '@angular/cdk/a11y';
import { DestroyRef, inject, Service, signal } from '@angular/core';
import { MatDialog, MatDialogState, type MatDialogRef } from '@angular/material/dialog';
import type { ActiveStageInvite } from '../models/stage-request.model';
import { RoomFacade } from '../store/room.facade';
import { STAGE_MIC_PERMISSION_REQUESTER } from '../tokens/stage-mic-permission.token';
import {
  StageInviteDialog,
  type StageInviteDialogCloseReason,
  type StageInviteDialogData,
} from '../ui/stage-invite-dialog/stage-invite-dialog';

/**
 * Coordinates the stage-invite Material dialog lifecycle, microphone permission pre-check,
 * dismissal, and stale-invite settlement for an active {@link RoomPage}.
 */
@Service({ autoProvided: false })
export class StageInviteDialogController {
  private readonly facade = inject(RoomFacade);
  private readonly dialog = inject(MatDialog);
  private readonly liveAnnouncer = inject(LiveAnnouncer);
  private readonly requestMicPermission = inject(STAGE_MIC_PERMISSION_REQUESTER);
  private readonly destroyRef = inject(DestroyRef);

  private activeDialogRef: MatDialogRef<StageInviteDialog, StageInviteDialogCloseReason> | null =
    null;
  private activeInviteId: string | null = null;
  private readonly micError = signal<string | null>(null);
  private readonly actionError = signal<string | null>(null);
  private readonly checkingMic = signal(false);

  private readonly reviewable = signal<string | null>(null);
  readonly reviewableInviteId = this.reviewable.asReadonly();

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.close('destroyed');
    });
  }

  sync(
    invite: ActiveStageInvite | null,
    currentRoomId: () => string,
    { reopen = false, defer = false } = {},
  ): void {
    if (!invite) {
      this.reviewable.set(null);
      this.close('settled');
      return;
    }

    if (this.activeDialogRef && this.activeInviteId === invite.inviteId) return;
    if (!reopen && this.reviewable() === invite.inviteId) return;
    this.close('replaced');
    if (Date.parse(invite.expiresAt ?? '') <= Date.now()) return;
    if (!reopen && (defer || this.dialog.openDialogs.length > 0)) {
      this.reviewable.set(invite.inviteId);
      void this.liveAnnouncer.announce('Stage invite available.', 'polite');
      return;
    }
    this.micError.set(null);
    this.actionError.set(null);
    this.checkingMic.set(false);

    const inviteId = invite.inviteId;
    const roomId = invite.roomId;
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const ref = this.dialog.open<
      StageInviteDialog,
      StageInviteDialogData,
      StageInviteDialogCloseReason
    >(StageInviteDialog, {
      width: '440px',
      maxWidth: 'calc(100vw - 24px)',
      ...(reducedMotion ? { enterAnimationDuration: '0ms', exitAnimationDuration: '0ms' } : {}),
      ariaLabelledBy: 'stageInviteTitle',
      ariaDescribedBy: 'stageInviteDesc',
      restoreFocus: true,
      data: {
        initialInvite: invite,
        invite: this.facade.activeSelfInvite,
        micError: this.micError.asReadonly(),
        actionError: this.actionError.asReadonly(),
        checkingMic: this.checkingMic.asReadonly(),
        onAccept: () => {
          if (this.activeDialogRef === ref) void this.handleAccept(roomId, inviteId, currentRoomId);
        },
        onDecline: () => {
          if (
            this.activeDialogRef === ref &&
            this.facade.activeSelfInvite()?.inviteId === inviteId
          ) {
            this.handleDecline(roomId, inviteId);
          }
        },
        onClose: () => {
          if (this.activeDialogRef === ref) this.close('settled');
        },
      },
    });

    if (!ref) return;
    this.activeDialogRef = ref;
    this.activeInviteId = inviteId;

    ref.afterClosed().subscribe((reason) => {
      if (this.activeDialogRef !== ref) return;
      if (reason === undefined && this.facade.activeSelfInvite()?.inviteId === inviteId) {
        this.reviewable.set(inviteId);
      }
      this.activeDialogRef = null;
      this.activeInviteId = null;
      this.micError.set(null);
      this.actionError.set(null);
      this.checkingMic.set(false);
    });
  }

  private async handleAccept(
    roomId: string,
    inviteId: string,
    currentRoomId: () => string,
  ): Promise<void> {
    const ref = this.activeDialogRef;
    if (!ref || this.checkingMic() || this.facade.respondingStageInvite()) return;
    this.micError.set(null);
    this.actionError.set(null);
    this.checkingMic.set(true);

    const permission = await this.requestMicPermission();
    if (this.activeDialogRef !== ref || ref.getState() !== MatDialogState.OPEN) return;
    this.checkingMic.set(false);
    const activeInvite = this.facade.activeSelfInvite();

    if (
      this.destroyRef.destroyed ||
      currentRoomId() !== roomId ||
      activeInvite?.inviteId !== inviteId ||
      Date.parse(activeInvite.expiresAt ?? '') <= Date.now()
    ) {
      return;
    }

    if (!permission.granted) {
      this.micError.set(permission.message);
      return;
    }

    this.facade.acceptStageInvite(roomId, (res) => {
      if (this.destroyRef.destroyed || this.activeDialogRef !== ref) return;
      if (res.ok) {
        this.close('accepted');
        return;
      }
      if (res.code === 'invite-not-found' || res.code === 'stage-full') {
        this.close('settled');
        return;
      }
      this.actionError.set(res.message ?? "Couldn't join the stage. Try again.");
    });
  }

  private handleDecline(roomId: string, inviteId: string): void {
    if (this.checkingMic() || this.facade.respondingStageInvite()) return;
    this.micError.set(null);
    this.actionError.set(null);
    this.facade.declineStageInvite(roomId, (res) => {
      if (this.destroyRef.destroyed || this.activeInviteId !== inviteId) return;
      if (res.ok || res.code === 'invite-not-found') {
        this.close('declined');
        return;
      }
      this.actionError.set(res.message ?? "Couldn't decline the invite.");
    });
  }

  private close(reason: StageInviteDialogCloseReason): void {
    const ref = this.activeDialogRef;
    this.activeDialogRef = null;
    this.activeInviteId = null;
    this.micError.set(null);
    this.actionError.set(null);
    this.checkingMic.set(false);
    if (ref) {
      ref.close(reason);
    }
  }
}
