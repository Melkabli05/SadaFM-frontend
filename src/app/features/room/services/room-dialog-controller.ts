import { DestroyRef, effect, inject, Injectable, type Signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import type { UpdateVoiceRoomPayload } from '../../../shared/models/voice-room.model';
import { openHostProfileDialog } from '../../../shared/ui/host-profile-dialog/host-profile-dialog';
import type { ConfirmActionDialogData, ProfilePreviewTarget } from '../models/live-room.model';
import { RoomFacade } from '../store/room.facade';
import {
  ChooseSuccessorDialog,
  type ChooseSuccessorDialogData,
  type ChooseSuccessorDialogResult,
} from '../ui/choose-successor-dialog/choose-successor-dialog';
import { ConfirmActionDialog } from '../ui/confirm-action-dialog/confirm-action-dialog';
import { EditRoomDialog, type EditRoomDialogData } from '../ui/edit-room-dialog/edit-room-dialog';
import { EndRoomDialog, type EndRoomDialogData } from '../ui/end-room-dialog/end-room-dialog';

const STANDARD_DIALOG_CONFIG = {
  width: '440px',
  maxWidth: 'calc(100vw - 24px)',
} as const;

@Injectable()
export class RoomDialogController {
  private readonly facade = inject(RoomFacade);
  private readonly dialog = inject(MatDialog);
  private readonly bottomSheet = inject(MatBottomSheet);
  private readonly destroyRef = inject(DestroyRef);

  private idleDialogOpen = false;
  private successorDialogOpen = false;

  bindReactivePrompts(roomId: Signal<string>): void {
    effect(() => {
      if (!this.facade.chooseSuccessorOpen() || this.successorDialogOpen) return;
      const activeRoomId = roomId();
      const candidates = this.facade.eligibleSuccessors();
      this.successorDialogOpen = true;
      const ref = this.dialog.open<
        ChooseSuccessorDialog,
        ChooseSuccessorDialogData,
        ChooseSuccessorDialogResult
      >(ChooseSuccessorDialog, {
        ...STANDARD_DIALOG_CONFIG,
        data: { candidates },
      });
      ref.afterClosed().subscribe((result) => {
        this.successorDialogOpen = false;
        this.facade.dismissSuccessorPrompt();
        if (!result || this.destroyRef.destroyed || roomId() !== activeRoomId) return;
        if (result.action === 'end-room') {
          this.facade.endRoom(activeRoomId);
        } else {
          this.facade.leaveQuietly(activeRoomId, result.successorUserId);
        }
      });
    });

    effect(() => {
      if (!this.facade.idleWarning() || this.idleDialogOpen) return;
      const activeRoomId = roomId();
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
        if (confirmed && !this.destroyRef.destroyed && roomId() === activeRoomId) {
          this.facade.stayLive(activeRoomId);
        }
      });
    });
  }

  openEditRoom(roomId: string, isStillCurrent: () => boolean): void {
    const ref = this.dialog.open<EditRoomDialog, EditRoomDialogData, UpdateVoiceRoomPayload>(
      EditRoomDialog,
      {
        ...STANDARD_DIALOG_CONFIG,
        data: {
          ...this.facade.editRoomData(),
          submit: (patch) => {
            if (this.destroyRef.destroyed || !isStillCurrent()) {
              return Promise.resolve("You're not in this room anymore.");
            }
            return this.facade.saveRoomSettings(roomId, patch);
          },
        },
      },
    );

    ref.afterClosed().subscribe((result) => {
      if (!result || this.destroyRef.destroyed || !isStillCurrent()) return;
      this.facade.updateRoom(roomId, result);
    });
  }

  openEndRoom(roomId: string, isStillCurrent: () => boolean): void {
    const ref = this.dialog.open<EndRoomDialog, EndRoomDialogData, boolean>(EndRoomDialog, {
      ...STANDARD_DIALOG_CONFIG,
      data: {
        roomTitle: this.facade.effectiveRoomTitle(),
        hasOtherParticipants: this.facade.hasOtherParticipants(),
      },
    });

    ref.afterClosed().subscribe((confirmed) => {
      if (!confirmed || this.destroyRef.destroyed || !isStillCurrent()) return;
      this.facade.endRoom(roomId);
    });
  }

  openProfilePreview(id: string, target: ProfilePreviewTarget): void {
    this.facade.loadProfilePreview(id, target, (data) => {
      if (this.destroyRef.destroyed) return;
      openHostProfileDialog(
        this.dialog,
        data,
        (profileId?: string) => {
          if (!this.destroyRef.destroyed) {
            this.facade.navigateTo(
              profileId ? '/people/' + encodeURIComponent(profileId) : '/profile',
            );
          }
        },
        this.bottomSheet,
      );
    });
  }

  confirmRemoveParticipant(
    name: string,
    isStillCurrent: () => boolean,
    onConfirmed: () => void,
  ): void {
    this.confirmHostAction(
      {
        title: `Remove ${name} from the room?`,
        message: "They'll be removed right away and won't be able to rejoin.",
        confirmLabel: 'Remove',
        danger: true,
      },
      isStillCurrent,
      onConfirmed,
    );
  }

  confirmTransferHost(
    name: string,
    message: string,
    isStillCurrent: () => boolean,
    onConfirmed: () => void,
  ): void {
    this.confirmHostAction(
      {
        title: `Make ${name} the host?`,
        message,
        confirmLabel: 'Transfer host',
      },
      isStillCurrent,
      onConfirmed,
    );
  }

  private confirmHostAction(
    data: ConfirmActionDialogData,
    isStillCurrent: () => boolean,
    onConfirmed: () => void,
  ): void {
    const ref = this.dialog.open<ConfirmActionDialog, ConfirmActionDialogData, boolean>(
      ConfirmActionDialog,
      {
        ...STANDARD_DIALOG_CONFIG,
        data,
      },
    );
    ref.afterClosed().subscribe((confirmed) => {
      if (!confirmed || this.destroyRef.destroyed || !isStillCurrent()) return;
      onConfirmed();
    });
  }
}
