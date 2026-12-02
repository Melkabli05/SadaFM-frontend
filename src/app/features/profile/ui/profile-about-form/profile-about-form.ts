import { Component, computed, DestroyRef, effect, inject, input, linkedSignal, output } from '@angular/core';
import { form, FormField, maxLength } from '@angular/forms/signals';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { noBlankOnlyText, sanitizeUserText } from '../../../../shared/utils/form-validators';
import { PROFILE_BIO_MAX } from '../../constants/profile.constants';

interface AboutDraftModel {
  readonly bio: string;
}

@Component({
  selector: 'app-profile-about-form',
  imports: [FormField, MatFormFieldModule, MatInputModule],
  template: `
    <mat-form-field class="full-width">
      <mat-label>Short bio</mat-label>
      <textarea
        matInput
        id="profileAbout"
        dir="auto"
        rows="4"
        [formField]="aboutForm.bio"
        placeholder="Say a little about what you like to talk about…"
      ></textarea>
      @for (error of aboutForm.bio().errors(); track error.kind) {
        <mat-error>{{ error.message }}</mat-error>
      }
      <mat-hint align="end" id="aboutCounter">{{ bioLength() }} / {{ bioMax }}</mat-hint>
    </mat-form-field>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .full-width {
      width: 100%;
    }
  `,
})
export class ProfileAboutForm {
  private readonly destroyRef = inject(DestroyRef);

  readonly savedBio = input.required<string>();
  readonly dirtyChange = output<boolean>();
  readonly canSaveChange = output<boolean>();

  readonly bioMax = PROFILE_BIO_MAX;

  private readonly savedValue = computed<AboutDraftModel>(() => ({ bio: this.savedBio().trim() }));
  readonly model = linkedSignal<AboutDraftModel>(() => ({ ...this.savedValue() }));

  readonly aboutForm = form(this.model, (schemaPath) => {
    noBlankOnlyText(schemaPath.bio, 'Write something or leave your bio blank.', true);
    maxLength(schemaPath.bio, PROFILE_BIO_MAX, {
      message: `Max ${PROFILE_BIO_MAX} characters.`,
    });
  });

  readonly bioLength = computed(() => this.model().bio.length);
  readonly dirty = computed(() => this.model().bio.trim() !== this.savedValue().bio);
  readonly canSave = computed(() => this.dirty() && this.aboutForm().valid());

  constructor() {
    effect(() => {
      if (this.destroyRef.destroyed) return;
      this.dirtyChange.emit(this.dirty());
    });
    effect(() => {
      if (this.destroyRef.destroyed) return;
      this.canSaveChange.emit(this.canSave());
    });
  }

  sanitizedBio(): string {
    return sanitizeUserText(this.model().bio, { allowNewlines: true });
  }

  reset(): void {
    this.model.set({ ...this.savedValue() });
  }
}
