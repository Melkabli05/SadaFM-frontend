import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { DialogHeader } from '../../../../shared/ui/dialog-header/dialog-header';

@Component({
  selector: 'app-delete-account-dialog',
  imports: [
    FormField,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    AppButton,
    DialogHeader,
  ],
  templateUrl: './delete-account-dialog.html',
  styleUrl: './delete-account-dialog.scss',
})
export class DeleteAccountDialog {
  private readonly dialogRef = inject(MatDialogRef<DeleteAccountDialog, boolean>);

  readonly confirmModel = signal('');
  readonly confirmField = form(this.confirmModel);

  readonly canDelete = computed(() => this.confirmModel().trim() === 'DELETE');

  cancel(): void {
    this.dialogRef.close(false);
  }

  onConfirm(): void {
    if (!this.canDelete()) return;
    this.dialogRef.close(true);
  }
}
