import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  isSignal,
  output,
  type Signal,
} from '@angular/core';
import { MAT_BOTTOM_SHEET_DATA, MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import type { ChatReactionEmoji } from '../../data-access/chats.api';

export type MessageStandardAction = 'reply' | 'copy' | 'edit' | 'delete' | 'report';

export type MessageActionChoice =
  | { readonly kind: MessageStandardAction }
  | { readonly kind: 'reaction'; readonly emoji: ChatReactionEmoji };

export interface MessageActionModel {
  readonly reactions: readonly { readonly emoji: ChatReactionEmoji; readonly label: string }[];
  readonly selectedReaction: ChatReactionEmoji | null;
  readonly actions: readonly MessageStandardAction[];
  readonly loading?: boolean;
}

export interface MessageActionsSheetData {
  readonly model: Signal<MessageActionModel> | MessageActionModel;
  readonly copy: () => void;
}

export const MESSAGE_ACTIONS = {
  reply: { icon: 'reply', label: 'Reply', destructive: false },
  copy: { icon: 'content_copy', label: 'Copy text', destructive: false },
  edit: { icon: 'edit', label: 'Edit message', destructive: false },
  delete: { icon: 'delete_outline', label: 'Delete message', destructive: true },
  report: { icon: 'flag', label: 'Report message', destructive: true },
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
  selector: 'app-message-actions-content',
  imports: [MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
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
            (click)="choose.emit({ kind: 'reaction', emoji: reaction.emoji })"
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
              (click)="choose.emit({ kind: action })"
            >
              <mat-icon aria-hidden="true">{{ detail.icon }}</mat-icon>
              {{ detail.label }}
            </button>
          </li>
        }
      </ul>
    }
    @if (model().loading) {
      <p class="feedback" role="status">Checking message options…</p>
    } @else if (!model().actions.length && !model().reactions.length) {
      <p class="feedback">No actions available.</p>
    }
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      container-type: inline-size;
    }

    .reactions {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(var(--touch-min), 1fr));
      justify-items: center;
      row-gap: var(--sp-xxs);
      padding-block: var(--sp-xs);
      border-radius: var(--shape-l);
      background: var(--mat-sys-surface-container);
    }

    @container (width < 288px) {
      .reactions {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }

    .reaction {
      position: relative;
      display: grid;
      place-items: center;
      inline-size: var(--touch-min);
      block-size: var(--touch-min);
      padding: 0;
    }

    .reaction.selected {
      color: var(--mat-sys-on-primary-container);
      background: var(--mat-sys-primary-container);
      border-radius: var(--shape-m);
      box-shadow: inset 0 0 0 1px var(--mat-sys-primary);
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
      border-radius: var(--shape-m);
      padding-block: var(--sp-xxs);
      text-align: start;
      white-space: normal;
      overflow-wrap: anywhere;
      color: var(--mat-sys-on-surface);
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
export class MessageActionsContent {
  readonly model = input.required<MessageActionModel>();
  readonly choose = output<MessageActionChoice>();
  protected readonly labels = MESSAGE_ACTIONS;
}

@Component({
  selector: 'app-message-actions-sheet',
  imports: [MatButtonModule, MatIconModule, MessageActionsContent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="heading">
      <h2 tabindex="-1">Message actions</h2>
      <button matIconButton type="button" aria-label="Close message actions" (click)="close()">
        <mat-icon aria-hidden="true">close</mat-icon>
      </button>
    </div>
    <app-message-actions-content [model]="model()" (choose)="chooseAction($event)" />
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
  `,
})
export class MessageActionsSheet {
  private readonly ref =
    inject<MatBottomSheetRef<MessageActionsSheet, MessageActionChoice>>(MatBottomSheetRef);
  private readonly data = inject<MessageActionsSheetData>(MAT_BOTTOM_SHEET_DATA);
  protected readonly model = computed(() =>
    isSignal(this.data.model) ? this.data.model() : this.data.model,
  );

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
