import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import type { MessageActionCapabilities } from '../data-access/chats.api';

@Component({
  selector: 'app-delete-chat-message-dialog',
  imports: [MatButtonModule, MatDialogModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Delete message?</h2>
    <mat-dialog-content>
      @if (actions.canDeleteForMe && actions.canDeleteForEveryone) {
        <p>Choose where to remove this message.</p>
      }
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
  `,
  styles: `
    p {
      margin-block: 0 var(--sp-s);
    }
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
