import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';

@Component({
  selector: 'app-delete-chat-message-dialog',
  imports: [MatButtonModule, MatDialogModule],
  templateUrl: './delete-chat-message-dialog.html',
  styleUrl: './delete-chat-message-dialog.scss',
})
export class DeleteChatMessageDialog {
  protected readonly actions =
    inject<{ readonly canDeleteForMe: boolean; readonly canDeleteForEveryone: boolean }>(
      MAT_DIALOG_DATA,
    );
}
