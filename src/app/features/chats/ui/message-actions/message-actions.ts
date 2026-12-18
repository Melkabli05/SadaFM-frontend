import { Component, inject, type Signal } from '@angular/core';
import { MAT_BOTTOM_SHEET_DATA, MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import type { DmEmoji as ChatReactionEmoji } from '../../../dm/models/dm.models';

export type MessageStandardAction =
  'reply' | 'copy' | 'correct' | 'save' | 'edit' | 'delete' | 'report';

export type MessageActionChoice =
  | { readonly kind: MessageStandardAction }
  | { readonly kind: 'reaction'; readonly emoji: ChatReactionEmoji };

export interface MessageActionModel {
  readonly reactions: readonly { readonly emoji: ChatReactionEmoji; readonly label: string }[];
  readonly selectedReaction: ChatReactionEmoji | null;
  readonly actions: readonly MessageStandardAction[];
  readonly loading?: boolean;
  readonly deleteDisabled?: boolean;
  readonly editDisabled?: boolean;
  readonly deleteForMeOnly?: boolean;
  readonly reconnectToDelete?: boolean;
}

export interface MessageActionsSheetData {
  readonly model: Signal<MessageActionModel>;
  readonly copy?: () => void;
  readonly title?: string;
}

export const MESSAGE_ACTIONS = {
  reply: { icon: 'reply', label: 'Reply', destructive: false },
  copy: { icon: 'content_copy', label: 'Copy text', destructive: false },
  correct: { icon: 'spellcheck', label: 'Suggest correction', destructive: false },
  save: { icon: 'bookmark_add', label: 'Save to notebook', destructive: false },
  edit: { icon: 'edit', label: 'Edit', destructive: false },
  delete: { icon: 'delete_outline', label: 'Delete', destructive: true },
  report: { icon: 'flag', label: 'Report', destructive: true },
} as const satisfies Readonly<
  Record<
    MessageStandardAction,
    {
      readonly icon: string;
      readonly label: string;
      readonly destructive: boolean;
    }
  >
>;

@Component({
  selector: 'app-message-actions-sheet',
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './message-actions.html',
  styleUrl: './message-actions.scss',
})
export class MessageActionsSheet {
  private readonly ref =
    inject<MatBottomSheetRef<MessageActionsSheet, MessageActionChoice>>(MatBottomSheetRef);
  private readonly data = inject<MessageActionsSheetData>(MAT_BOTTOM_SHEET_DATA);
  protected readonly model = this.data.model;
  protected readonly title = this.data.title ?? 'Message actions';
  protected readonly labels = MESSAGE_ACTIONS;

  protected chooseAction(choice: MessageActionChoice): void {
    // Clipboard permission must use the original trusted activation, not afterDismissed.
    if (choice.kind === 'copy') {
      this.data.copy?.();
      this.close();
    } else {
      this.ref.dismiss(choice);
    }
  }

  protected close(): void {
    this.ref.dismiss();
  }
}
