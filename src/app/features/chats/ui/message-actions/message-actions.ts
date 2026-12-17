import { ChangeDetectionStrategy, Component, inject, type Signal } from '@angular/core';
import { MAT_BOTTOM_SHEET_DATA, MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import type { ChatReactionEmoji, MessageActionCapabilities } from '../../data-access/chats.api';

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
  readonly copy: () => void;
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
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="heading">
      <h2 tabindex="-1">Message actions</h2>
      <button matIconButton type="button" aria-label="Close message actions" (click)="close()">
        <mat-icon aria-hidden="true">close</mat-icon>
      </button>
    </div>
    <div class="choices">
      @if (model().reactions.length) {
        <div class="reactions" role="group" aria-label="Reactions">
          @for (reaction of model().reactions; track reaction.emoji) {
            <button
              matIconButton
              type="button"
              class="reaction"
              [class.selected]="model().selectedReaction === reaction.emoji"
              [attr.aria-label]="reaction.label"
              [attr.aria-pressed]="model().selectedReaction === reaction.emoji"
              (click)="chooseAction({ kind: 'reaction', emoji: reaction.emoji })"
            >
              <span class="emoji" aria-hidden="true">{{ reaction.emoji }}</span>
            </button>
          }
        </div>
      }
      @if (model().actions.length) {
        <ul class="actions">
          @for (action of model().actions; track action; let index = $index) {
            @let detail = labels[action];
            <li
              [class.first-destructive]="
                detail.destructive && index > 0 && !labels[model().actions[index - 1]!].destructive
              "
            >
              <button
                matButton
                type="button"
                class="action"
                [class.destructive]="detail.destructive"
                [disabled]="
                  (action === 'delete' && model().deleteDisabled === true) ||
                  (action === 'edit' && model().editDisabled === true)
                "
                (click)="chooseAction({ kind: action })"
              >
                <mat-icon aria-hidden="true">{{ detail.icon }}</mat-icon>
                {{
                  action === 'delete' && model().deleteForMeOnly ? 'Delete for me' : detail.label
                }}
                @if (action === 'delete' && model().reconnectToDelete) {
                  <small class="delete-reconnect">Reconnect to delete</small>
                }
              </button>
            </li>
          }
        </ul>
      }
      @if (model().loading) {
        <p class="sr-only" role="status">Checking message options…</p>
      } @else if (!model().actions.length && !model().reactions.length) {
        <p class="feedback">No actions available.</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      padding-block-end: env(safe-area-inset-bottom, 0px);
    }

    .heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--sp-xs);
      margin-block-end: var(--sp-xs);
    }

    h2 {
      margin: 0;
      font: var(--mat-sys-title-medium);
    }

    .heading button {
      inline-size: var(--touch-min);
      block-size: var(--touch-min);
      flex: none;
    }

    .choices {
      min-inline-size: 0;
    }

    .reactions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      padding-block-end: var(--sp-xxs);
    }

    .reaction {
      display: grid;
      place-items: center;
      inline-size: var(--touch-min);
      block-size: var(--touch-min);
      flex: 0 0 var(--touch-min);
      padding: 0;
      transition:
        border-radius var(--motion-standard) var(--motion-standard-easing),
        background-color var(--motion-effects) var(--motion-standard-easing),
        color var(--motion-effects) var(--motion-standard-easing);
    }

    .reaction.selected {
      color: var(--mat-sys-on-primary-container);
      background: var(--mat-sys-primary-container);
      border-radius: var(--shape-m);
    }

    .emoji {
      font-size: 1.3rem;
      line-height: 1;
    }

    .actions {
      list-style: none;
      padding: 0;
      margin: var(--sp-xs) 0 0;
    }

    .action {
      justify-content: flex-start;
      inline-size: 100%;
      min-block-size: var(--touch-min);
      border-radius: var(--r-s);
      padding-block: var(--sp-xxs);
      text-align: start;
      white-space: normal;
      overflow-wrap: anywhere;
      color: var(--mat-sys-on-surface);
    }

    .action mat-icon {
      /* A missing icon font must not let a ligature wrap over other controls. */
      block-size: 1em;
      line-height: 1;
      overflow: hidden;
      white-space: nowrap;
    }

    .delete-reconnect {
      display: block;
      font: var(--mat-sys-body-small);
    }

    .action.destructive:not(:disabled) {
      color: var(--mat-sys-error);
    }

    .first-destructive {
      padding-block-start: var(--sp-xxs);
      margin-block-start: var(--sp-xxs);
      border-block-start: 1px solid var(--mat-sys-outline-variant);
    }

    button:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: -2px;
    }

    .feedback {
      margin: var(--sp-xs) var(--sp-s) 0;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }

    @media (prefers-reduced-motion: reduce) {
      .reaction {
        transition: none;
      }
    }

    @media (forced-colors: active) {
      .reaction.selected {
        border: 2px solid Highlight;
      }

      button:focus-visible {
        outline-color: Highlight;
      }
    }
  `,
})
export class MessageActionsSheet {
  private readonly ref =
    inject<MatBottomSheetRef<MessageActionsSheet, MessageActionChoice>>(MatBottomSheetRef);
  private readonly data = inject<MessageActionsSheetData>(MAT_BOTTOM_SHEET_DATA);
  protected readonly model = this.data.model;
  protected readonly labels = MESSAGE_ACTIONS;

  protected chooseAction(choice: MessageActionChoice): void {
    // Clipboard permission must use the original trusted activation, not afterDismissed.
    if (choice.kind === 'copy') {
      this.data.copy();
      this.close();
    } else {
      this.ref.dismiss(choice);
    }
  }

  protected close(): void {
    this.ref.dismiss();
  }
}

@Component({
  selector: 'app-delete-chat-message-dialog',
  imports: [MatButtonModule, MatDialogModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (actions.canDeleteForMe && !actions.canDeleteForEveryone) {
      <h2 mat-dialog-title>Delete for me?</h2>
      <mat-dialog-content>This removes the message from your view only.</mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close>Cancel</button>
        <button
          matButton="filled"
          type="button"
          class="btn-danger-filled"
          [mat-dialog-close]="'for-me'"
        >
          Delete for me
        </button>
      </mat-dialog-actions>
    } @else {
      <h2 mat-dialog-title>Delete message?</h2>
      <mat-dialog-content>
        @if (actions.canDeleteForMe) {
          <button matButton="tonal" type="button" class="choice" [mat-dialog-close]="'for-me'">
            <span>Delete for me</span>
            <small>Remove it from your view only.</small>
          </button>
        }
        @if (actions.canDeleteForEveryone) {
          <button
            matButton="tonal"
            type="button"
            class="choice shared"
            [mat-dialog-close]="'for-everyone'"
          >
            <span>Delete for everyone</span>
            <small>Remove it from both participants’ views.</small>
          </button>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close>Cancel</button>
      </mat-dialog-actions>
    }
  `,
  styles: `
    .choice {
      inline-size: 100%;
      min-block-size: var(--touch-min);
      margin-block-end: var(--sp-xs);
      padding-block: var(--sp-xs);
      white-space: normal;
      text-align: start;
      justify-content: flex-start;
    }
    .choice small {
      display: block;
      font: var(--mat-sys-body-small);
    }
    .shared {
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
    }
    mat-dialog-actions button {
      min-block-size: var(--touch-min);
    }
  `,
})
export class DeleteChatMessageDialog {
  protected readonly actions =
    inject<Pick<MessageActionCapabilities, 'canDeleteForMe' | 'canDeleteForEveryone'>>(
      MAT_DIALOG_DATA,
    );
}
