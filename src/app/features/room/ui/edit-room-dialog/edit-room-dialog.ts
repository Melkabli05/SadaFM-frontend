import { Component, inject, signal } from '@angular/core';
import {
  form,
  FormField,
  FormRoot,
  max,
  maxLength,
  min,
  required,
  validate,
} from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { IonButton, IonInput, IonNote } from '@ionic/angular';
import { isNative } from '../../../../core/native/platform';
import type { UpdateVoiceRoomPayload } from '../../../../shared/models/voice-room.model';
import {
  noBlankOnlyText,
  sanitizeUserText,
  trimmedRequired,
} from '../../../../shared/utils/form-validators';

export interface EditRoomDialogData extends Required<UpdateVoiceRoomPayload> {
  readonly submit?: (patch: UpdateVoiceRoomPayload) => Promise<string | null>;
}

interface EditRoomFormModel {
  title: string;
  topic: string;
  maxStageSeats: number | null;
}

@Component({
  selector: 'app-edit-room-dialog',
  imports: [
    FormField,
    FormRoot,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    IonButton,
    IonInput,
    IonNote,
  ],
  templateUrl: './edit-room-dialog.html',
  styleUrl: './edit-room-dialog.scss',
})
export class EditRoomDialog {
  private readonly dialogRef = inject(MatDialogRef<EditRoomDialog, UpdateVoiceRoomPayload>);
  private readonly data = inject<EditRoomDialogData>(MAT_DIALOG_DATA);

  readonly submitError = signal<string | null>(null);
  readonly useIonicControls = isNative();

  readonly model = signal<EditRoomFormModel>({
    title: this.data.title,
    topic: this.data.topic,
    maxStageSeats: this.data.maxStageSeats,
  });

  readonly roomForm = form(
    this.model,
    (path) => {
      trimmedRequired(path.title, 'Enter a room title.');
      maxLength(path.title, 80, { message: 'Max 80 characters.' });
      noBlankOnlyText(path.topic, 'Write a topic or leave it blank.');
      maxLength(path.topic, 255, { message: 'Max 255 characters.' });
      required(path.maxStageSeats, { message: 'Enter stage seat count.' });
      min(path.maxStageSeats, 2, { message: 'At least 2 seats.' });
      max(path.maxStageSeats, 12, { message: 'At most 12 seats.' });
      validate(path.maxStageSeats, ({ value }) => {
        const seats = value();
        if (seats !== null && !Number.isInteger(seats)) {
          return { kind: 'integer', message: 'Enter a whole number.' };
        }
        return undefined;
      });
    },
    {
      submission: {
        action: async (field) => {
          this.submitError.set(null);
          const values = field().value();
          const title = sanitizeUserText(values.title);
          const topic = sanitizeUserText(values.topic);
          const seats = values.maxStageSeats;
          const patch: UpdateVoiceRoomPayload = {
            ...(title !== this.data.title && { title }),
            ...(topic !== this.data.topic && { topic }),
            ...(seats !== null && seats !== this.data.maxStageSeats && { maxStageSeats: seats }),
          };
          if (Object.keys(patch).length === 0) {
            this.dialogRef.close(undefined);
            return;
          }
          if (this.data.submit) {
            const err = await this.data.submit(patch);
            if (err) {
              this.submitError.set(err);
              return;
            }
            this.dialogRef.close(undefined);
            return;
          }
          this.dialogRef.close(patch);
        },
      },
    },
  );

  onTextInput(field: 'title' | 'topic', value: string | null | undefined): void {
    this.model.update((current) => ({ ...current, [field]: value ?? '' }));
  }

  onSeatsInput(value: number | string | null | undefined): void {
    const seats = value === '' || value == null ? null : Number(value);
    this.model.update((current) => ({ ...current, maxStageSeats: seats }));
  }
}
