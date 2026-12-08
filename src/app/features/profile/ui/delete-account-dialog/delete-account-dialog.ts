import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { IonButton, IonInput } from '@ionic/angular';
import { isNative } from '../../../../core/native/platform';

@Component({
  selector: 'app-delete-account-dialog',
  imports: [
    FormField,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    IonButton,
    IonInput,
  ],
  templateUrl: './delete-account-dialog.html',
  styleUrl: './delete-account-dialog.scss',
})
export class DeleteAccountDialog {
  private readonly dialogRef = inject(MatDialogRef<DeleteAccountDialog, boolean>);

  readonly confirmModel = signal('');
  readonly confirmField = form(this.confirmModel);
  readonly useIonicControls = isNative();

  readonly canDelete = computed(() => this.confirmModel().trim() === 'DELETE');

  onConfirm(): void {
    if (!this.canDelete()) return;
    this.dialogRef.close(true);
  }

  onCancel(): void {
    this.dialogRef.close(false);
  }
}
