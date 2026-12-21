import { LiveAnnouncer } from '@angular/cdk/a11y';
import { DestroyRef, inject, Service, signal } from '@angular/core';
import { MatDialog, type MatDialogRef } from '@angular/material/dialog';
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
 * live announcements, and stale-invite settlement for an active {@link RoomPage}.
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

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.close('destroyed');
    });
  }

  sync(invite: ActiveStageInvite | null, currentRoomId: () => string): void {
    if (!invite) {
      if (this.activeDialogRef) {
        this.close('settled');
        void this.liveAnnouncer.announce('Stage invite closed.', 'polite');
      }
      return;
    }

    if (this.activeDialogRef && this.activeInviteId === invite.inviteId) {
      return;
    }

    this.close('replaced');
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
          void this.handleAccept(roomId, inviteId, currentRoomId);
        },
        onDecline: () => {
          this.handleDecline(roomId, inviteId);
        },
        onClose: () => this.close('settled'),
      },
    });

    if (!ref) return;
    this.activeDialogRef = ref;
    this.activeInviteId = inviteId;
    void this.liveAnnouncer.announce(`${invite.inviterLabel} invited you on stage.`, 'polite');

    ref.afterClosed().subscribe((reason) => {
      if (this.activeDialogRef === ref) {
        this.activeDialogRef = null;
        this.activeInviteId = null;
        this.micError.set(null);
        this.actionError.set(null);
        this.checkingMic.set(false);
      }
      // Backdrop click or Escape closes with `undefined`: decline on backend so invite isn't left in limbo
      if (
        reason === undefined &&
        !this.destroyRef.destroyed &&
        currentRoomId() === roomId &&
        this.facade.activeSelfInvite()?.inviteId === inviteId &&
        !this.facade.respondingStageInvite()
      ) {
        this.facade.declineStageInvite(roomId);
      }
    });
  }

  private async handleAccept(
    roomId: string,
    inviteId: string,
    currentRoomId: () => string,
  ): Promise<void> {
    if (this.checkingMic() || this.facade.respondingStageInvite()) return;
    this.micError.set(null);
    this.actionError.set(null);
    this.checkingMic.set(true);

    const permission = await this.requestMicPermission();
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
      if (this.destroyRef.destroyed || this.activeInviteId !== inviteId) return;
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
