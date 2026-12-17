import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import type { MessageActionCapabilities } from '../../data-access/chats.api';

@Component({
  selector: 'app-delete-chat-message-dialog',
  imports: [MatButtonModule, MatDialogModule],
  templateUrl: './delete-chat-message-dialog.html',
  styleUrl: './delete-chat-message-dialog.scss',
})
export class DeleteChatMessageDialog {
  protected readonly actions =
    inject<Pick<MessageActionCapabilities, 'canDeleteForMe' | 'canDeleteForEveryone'>>(
      MAT_DIALOG_DATA,
    );
}
