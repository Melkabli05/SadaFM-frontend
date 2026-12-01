import { LiveAnnouncer } from '@angular/cdk/a11y';
import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, type MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import {
  BackendReaction,
  UpdateVoiceRoomPayload,
} from '../../../../shared/models/voice-room.model';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import { KEYBOARD_OFFSET_THRESHOLD_PX } from '../../constants/room.constants';
import {
  ConfirmActionDialogData,
  DiscussionMessage,
  HostProfileDialogData,
  ListenerMenuAction,
  ProfilePreviewTarget,
  RoomListener,
  RoomSpeaker,
  SpeakerMenuAction,
} from '../../models/live-room.model';
import type { ActiveStageInvite } from '../../models/stage-request.model';
import { RoomFacade } from '../../store/room.facade';
import { STAGE_MIC_PERMISSION_REQUESTER } from '../../tokens/stage-mic-permission.token';
import { ConfirmActionDialog } from '../../ui/confirm-action-dialog/confirm-action-dialog';
import {
  ChooseSuccessorDialog,
  type ChooseSuccessorDialogData,
  type ChooseSuccessorDialogResult,
} from '../../ui/choose-successor-dialog/choose-successor-dialog';
import { EditRoomDialog, type EditRoomDialogData } from '../../ui/edit-room-dialog/edit-room-dialog';
import { EndRoomDialog, type EndRoomDialogData } from '../../ui/end-room-dialog/end-room-dialog';
import { HostProfileDialog } from '../../ui/host-profile-dialog/host-profile-dialog';
import { RoomAudience } from '../../ui/room-audience/room-audience';
import { RoomControls } from '../../ui/room-controls/room-controls';
import { RoomDiscussion } from '../../ui/room-discussion/room-discussion';
import { RoomStage } from '../../ui/room-stage/room-stage';
import { RoomToolbar } from '../../ui/room-toolbar/room-toolbar';
import {
  StageInviteDialog,
  type StageInviteDialogCloseReason,
  type StageInviteDialogData,
} from '../../ui/stage-invite-dialog/stage-invite-dialog';

@Component({
  selector: 'app-room-page',
  imports: [
    MatButtonModule,
    MatIconModule,
    RoomToolbar,
    RoomStage,
    RoomAudience,
    RoomControls,
    RoomDiscussion,
    SkeletonLoader,
  ],
  templateUrl: './room-page.html',
  styleUrl: './room-page.scss',
})
export class RoomPage {
  readonly id = input.required<string>();
  readonly facade = inject(RoomFacade);
  private readonly dialog = inject(MatDialog);
  private readonly liveAnnouncer = inject(LiveAnnouncer);
  private readonly requestMicPermission = inject(STAGE_MIC_PERMISSION_REQUESTER);
  private readonly destroyRef = inject(DestroyRef);

  private readonly roomStageRef = viewChild<RoomStage>('roomStage');
  private readonly discussion = viewChild(RoomDiscussion);

  readonly keyboardOffset = signal(0);
  private lastFocusTick = this.facade.focusStageTick();
  readonly isCurrentRoom = computed(() => this.facade.roomId() === this.id());

  private idleDialogOpen = false;
  private successorDialogOpen = false;
  private activeInviteDialogRef: MatDialogRef<
    StageInviteDialog,
    StageInviteDialogCloseReason
  > | null = null;
  private activeInviteDialogId: string | null = null;
  private readonly inviteMicError = signal<string | null>(null);
  private readonly inviteActionError = signal<string | null>(null);
  private readonly checkingInviteMic = signal(false);

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.closeStageInviteDialog('destroyed');
    });

    effect(() => {
      const currentRoom = this.isCurrentRoom();
      const invite = currentRoom ? this.facade.activeSelfInvite() : null;
      untracked(() => this.syncStageInviteDialog(invite));
    });
    effect(() => {
      if (!this.facade.chooseSuccessorOpen() || this.successorDialogOpen) return;
      const roomId = this.id();
      const candidates = this.facade.eligibleSuccessors();
      this.successorDialogOpen = true;
      const ref = this.dialog.open<
        ChooseSuccessorDialog,
        ChooseSuccessorDialogData,
        ChooseSuccessorDialogResult
      >(ChooseSuccessorDialog, {
        width: '440px',
        maxWidth: 'calc(100vw - 24px)',
        data: { candidates },
      });
      ref.afterClosed().subscribe((result) => {
        this.successorDialogOpen = false;
        this.facade.dismissSuccessorPrompt();
        if (!result || this.destroyRef.destroyed || this.id() !== roomId) return;
        if (result.action === 'end-room') {
          this.facade.endRoom(roomId);
        } else {
          this.facade.leaveQuietly(roomId, result.successorUserId);
        }
      });
    });
    effect(() => {
      if (!this.facade.idleWarning() || this.idleDialogOpen) return;
      const roomId = this.id();
      this.idleDialogOpen = true;
      const ref = this.dialog.open<ConfirmActionDialog, ConfirmActionDialogData, boolean>(
        ConfirmActionDialog,
        {
          width: '400px',
          maxWidth: 'calc(100vw - 24px)',
          data: {
            title: 'Still around?',
            message: "You're alone in here. Tap Stay live within 60 seconds to keep it open.",
            confirmLabel: 'Stay live',
          },
        },
      );
      ref.afterClosed().subscribe((confirmed) => {
        this.idleDialogOpen = false;
        if (confirmed && !this.destroyRef.destroyed && this.id() === roomId) {
          this.facade.stayLive(roomId);
        }
      });
    });

    effect(() => {
      const roomId = this.id();
      untracked(() => this.facade.enterRoom(roomId));
    });

    effect(() => {
      const activeId = this.id();
      this.facade.syncPageTitle(activeId);
    });

    afterNextRender(() => {
      this.bindVisualViewportKeyboard();
    });

    afterRenderEffect({
      write: () => {
        const tick = this.facade.focusStageTick();
        const stage = this.roomStageRef();
        if (stage && tick > this.lastFocusTick) {
          this.lastFocusTick = tick;
          stage.focusStage();
        }
      },
    });
  }

  openEditRoomDialog(): void {
    const roomId = this.id();
    const ref = this.dialog.open<EditRoomDialog, EditRoomDialogData, UpdateVoiceRoomPayload>(
      EditRoomDialog,
      {
        width: '440px',
        maxWidth: 'calc(100vw - 24px)',
        data: {
          ...this.facade.editRoomData(),
          submit: (patch) => {
            if (this.destroyRef.destroyed || this.id() !== roomId || !this.isCurrentRoom()) {
              return Promise.resolve("You're not in this room anymore.");
            }
            return this.facade.saveRoomSettings(roomId, patch);
          },
        },
      },
    );

    ref.afterClosed().subscribe((result) => {
      if (!result || this.destroyRef.destroyed || this.id() !== roomId || !this.isCurrentRoom()) {
        return;
      }
      this.facade.updateRoom(roomId, result);
    });
  }

  openEndRoomDialog(): void {
    const roomId = this.id();
    const ref = this.dialog.open<EndRoomDialog, EndRoomDialogData, boolean>(EndRoomDialog, {
      width: '440px',
      maxWidth: 'calc(100vw - 24px)',
      data: {
        roomTitle: this.facade.effectiveRoomTitle(),
        hasOtherParticipants: this.facade.hasOtherParticipants(),
      },
    });

    ref.afterClosed().subscribe((confirmed) => {
      if (
        !confirmed ||
        this.destroyRef.destroyed ||
        this.id() !== roomId ||
        !this.isCurrentRoom()
      ) {
        return;
      }
      this.facade.endRoom(roomId);
    });
  }

  openProfilePreview(id: string, target: ProfilePreviewTarget): void {
    this.facade.loadProfilePreview(id, target, (data) => {
      if (this.destroyRef.destroyed) return;
      const ref = this.dialog.open<HostProfileDialog, HostProfileDialogData, string>(
        HostProfileDialog,
        {
          width: '560px',
          maxWidth: 'calc(100vw - 24px)',
          data,
        },
      );
      ref.afterClosed().subscribe((action) => {
        if (!this.destroyRef.destroyed && data.isYou && action === 'view-profile') {
          this.facade.navigateTo('/profile');
        }
      });
    });
  }

  onOpenCommentProfile(msg: DiscussionMessage): void {
    if (!msg.authorId) return;
    this.onOpenParticipantProfile(msg.authorId);
  }

  onOpenParticipantProfile(userId: string): void {
    if (!userId) return;
    const speaker = this.facade.speakers().find((s) => s.id === userId);
    const target: ProfilePreviewTarget = speaker
      ? { kind: speaker.role, muted: speaker.muted }
      : this.facade.listeners().some((l) => l.id === userId)
        ? { kind: 'listener' }
        : { kind: 'member' };
    this.openProfilePreview(userId, target);
  }

  onSendMessage(text: string): void {
    const discussion = this.discussion();
    const tip = discussion?.consumeTip();
    const mentions = discussion?.consumeMentions(text);
    this.facade.sendMessage(
      this.id(),
      text,
      () => discussion?.clearSentDraft(text),
      tip,
      mentions,
    );
  }

  onStageReaction(reaction: BackendReaction): void {
    this.facade.sendStageReaction(this.id(), reaction);
  }

  onListenerAction(event: { action: ListenerMenuAction; listener: RoomListener }): void {
    if (event.action === 'remove') {
      this.confirmHostAction(
        {
          title: `Remove ${event.listener.name} from the room?`,
          message:
            "They'll be removed right away and won't be able to rejoin.",
          confirmLabel: 'Remove',
          danger: true,
        },
        () =>
          this.facade.listenerAction(this.id(), event, (id, target) =>
            this.openProfilePreview(id, target),
          ),
      );
      return;
    }
    if (event.action === 'transfer-host') {
      const fullStageNote = this.facade.isStageFull()
        ? " Because the stage is full, they'll stay in the audience until a seat opens or they move someone off stage."
        : '';
      this.confirmHostAction(
        {
          title: `Make ${event.listener.name} the host?`,
          message: `You'll hand over control of this room to ${event.listener.name}.${fullStageNote}`,
          confirmLabel: 'Transfer host',
        },
        () =>
          this.facade.listenerAction(this.id(), event, (id, target) =>
            this.openProfilePreview(id, target),
          ),
      );
      return;
    }
    this.facade.listenerAction(this.id(), event, (id, target) =>
      this.openProfilePreview(id, target),
    );
  }

  onSpeakerAction(event: { action: SpeakerMenuAction; speaker: RoomSpeaker }): void {
    if (event.action === 'remove') {
      this.confirmHostAction(
        {
          title: `Remove ${event.speaker.name} from the room?`,
          message:
            "They'll be removed right away and won't be able to rejoin.",
          confirmLabel: 'Remove',
          danger: true,
        },
        () =>
          this.facade.speakerAction(this.id(), event, (id, target) =>
            this.openProfilePreview(id, target),
          ),
      );
      return;
    }
    if (event.action === 'transfer-host') {
      this.confirmHostAction(
        {
          title: `Make ${event.speaker.name} the host?`,
          message: `You'll stay on stage as a speaker while ${event.speaker.name} takes over as host.`,
          confirmLabel: 'Transfer host',
        },
        () =>
          this.facade.speakerAction(this.id(), event, (id, target) =>
            this.openProfilePreview(id, target),
          ),
      );
      return;
    }
    this.facade.speakerAction(this.id(), event, (id, target) =>
      this.openProfilePreview(id, target),
    );
  }

  private confirmHostAction(data: ConfirmActionDialogData, onConfirmed: () => void): void {
    const roomId = this.id();
    const ref = this.dialog.open<ConfirmActionDialog, ConfirmActionDialogData, boolean>(
      ConfirmActionDialog,
      {
        width: '440px',
        maxWidth: 'calc(100vw - 24px)',
        data,
      },
    );
    ref.afterClosed().subscribe((confirmed) => {
      if (
        !confirmed ||
        this.destroyRef.destroyed ||
        this.id() !== roomId ||
        !this.isCurrentRoom()
      ) {
        return;
      }
      onConfirmed();
    });
  }

  private syncStageInviteDialog(invite: ActiveStageInvite | null): void {
    if (!invite) {
      if (this.activeInviteDialogRef) {
        this.closeStageInviteDialog('settled');
        void this.liveAnnouncer.announce('Stage invite closed.', 'polite');
      }
      return;
    }

    if (this.activeInviteDialogRef && this.activeInviteDialogId === invite.inviteId) {
      return;
    }

    this.closeStageInviteDialog('replaced');
    this.inviteMicError.set(null);
    this.inviteActionError.set(null);
    this.checkingInviteMic.set(false);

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
        micError: this.inviteMicError.asReadonly(),
        actionError: this.inviteActionError.asReadonly(),
        checkingMic: this.checkingInviteMic.asReadonly(),
        onAccept: () => {
          void this.handleAcceptStageInvite(roomId, inviteId);
        },
        onDecline: () => {
          this.handleDeclineStageInvite(roomId, inviteId);
        },
      },
    });

    if (!ref) return;
    this.activeInviteDialogRef = ref;
    this.activeInviteDialogId = inviteId;
    void this.liveAnnouncer.announce(`${invite.inviterLabel} invited you on stage.`, 'polite');

    ref.afterClosed().subscribe((reason) => {
      if (this.activeInviteDialogRef === ref) {
        this.activeInviteDialogRef = null;
        this.activeInviteDialogId = null;
        this.inviteMicError.set(null);
        this.inviteActionError.set(null);
        this.checkingInviteMic.set(false);
      }
      // Backdrop click or Escape closes with `undefined`: decline on backend so invite isn't left in limbo
      if (
        reason === undefined &&
        !this.destroyRef.destroyed &&
        this.id() === roomId &&
        this.facade.activeSelfInvite()?.inviteId === inviteId &&
        !this.facade.respondingStageInvite()
      ) {
        this.facade.declineStageInvite(roomId);
      }
    });
  }

  private async handleAcceptStageInvite(roomId: string, inviteId: string): Promise<void> {
    if (this.checkingInviteMic() || this.facade.respondingStageInvite()) return;
    this.inviteMicError.set(null);
    this.inviteActionError.set(null);
    this.checkingInviteMic.set(true);

    const permission = await this.requestMicPermission();
    this.checkingInviteMic.set(false);

    if (
      this.destroyRef.destroyed ||
      this.id() !== roomId ||
      this.facade.activeSelfInvite()?.inviteId !== inviteId
    ) {
      return;
    }

    if (!permission.granted) {
      this.inviteMicError.set(permission.message);
      return;
    }

    this.facade.acceptStageInvite(roomId, (res) => {
      if (this.destroyRef.destroyed || this.activeInviteDialogId !== inviteId) return;
      if (res.ok) {
        this.closeStageInviteDialog('accepted');
        return;
      }
      if (res.code === 'invite-not-found' || res.code === 'stage-full') {
        this.closeStageInviteDialog('settled');
        return;
      }
      this.inviteActionError.set(res.message ?? "Couldn't join the stage. Try again.");
    });
  }

  private handleDeclineStageInvite(roomId: string, inviteId: string): void {
    if (this.checkingInviteMic() || this.facade.respondingStageInvite()) return;
    this.inviteMicError.set(null);
    this.inviteActionError.set(null);
    this.facade.declineStageInvite(roomId, (res) => {
      if (this.destroyRef.destroyed || this.activeInviteDialogId !== inviteId) return;
      if (res.ok || res.code === 'invite-not-found') {
        this.closeStageInviteDialog('declined');
        return;
      }
      this.inviteActionError.set(res.message ?? "Couldn't decline the invite.");
    });
  }

  private closeStageInviteDialog(reason: StageInviteDialogCloseReason): void {
    const ref = this.activeInviteDialogRef;
    this.activeInviteDialogRef = null;
    this.activeInviteDialogId = null;
    this.inviteMicError.set(null);
    this.inviteActionError.set(null);
    this.checkingInviteMic.set(false);
    if (ref) {
      ref.close(reason);
    }
  }

  private bindVisualViewportKeyboard(): void {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const updateOffset = () => {
      // Keyboard height = how much the visual viewport shrank. Do NOT subtract
      // vv.offsetTop: on iOS Safari the browser pans the visual viewport down by
      // roughly the keyboard height to keep the focused input visible, so
      // subtracting offsetTop cancels the keyboard out and the offset stays 0 —
      // that is what left the composer behind the keyboard. This page never
      // scrolls the document (fixed full-screen layout), so there is no
      // page-scroll offset to account for.
      const diff = Math.max(0, window.innerHeight - vv.height);
      this.keyboardOffset.set(diff > KEYBOARD_OFFSET_THRESHOLD_PX ? Math.round(diff) : 0);
    };
    const updateSoon = () => {
      // The keyboard animates in/out; recompute on the next frame too, so the
      // offset tracks the animation even if a resize event is missed.
      updateOffset();
      requestAnimationFrame(updateOffset);
    };
    vv.addEventListener('resize', updateOffset);
    vv.addEventListener('scroll', updateOffset);
    window.addEventListener('focusin', updateSoon);
    window.addEventListener('focusout', updateSoon);
    this.destroyRef.onDestroy(() => {
      vv.removeEventListener('resize', updateOffset);
      vv.removeEventListener('scroll', updateOffset);
      window.removeEventListener('focusin', updateSoon);
      window.removeEventListener('focusout', updateSoon);
    });
  }
}
