import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { form, FormField, maxLength, readonly as readonlyField } from '@angular/forms/signals';
import type { ErrorStateMatcher } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { noBlankOnlyText, sanitizeUserText } from '../../../../shared/utils/form-validators';
import { PROFILE_BIO_MAX } from '../../constants/profile.constants';

interface AboutDraftModel {
  readonly bio: string;
}

const DEFAULT_ERROR_MATCHER: ErrorStateMatcher = {
  isErrorState: (control) => Boolean(control?.invalid && (control.touched || control.dirty)),
  isSignalErrorState: (field) => {
    const state = field?.();
    return Boolean(state?.invalid() && (state.touched() || state.dirty()));
  },
};

@Component({
  selector: 'app-profile-about-form',
  imports: [FormField, MatFormFieldModule, MatInputModule],
  template: `
    <mat-form-field class="full-width">
      <mat-label>{{ optional() ? 'Short bio (optional)' : 'Short bio' }}</mat-label>
      <textarea
        matInput
        [id]="inputId()"
        dir="auto"
        [rows]="rows()"
        [formField]="aboutForm.bio"
        [errorStateMatcher]="activeErrorMatcher()"
        placeholder="Share a bit about yourself or what you love talking about…"
      ></textarea>
      @for (error of aboutForm.bio().errors(); track error.kind) {
        <mat-error>{{ error.message }}</mat-error>
      }
      @if (!optional() || bioLength() >= bioMax - 30) {
        <mat-hint align="end" id="aboutCounter">{{ bioLength() }} / {{ bioMax }}</mat-hint>
      }
    </mat-form-field>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

  `,
})
export class ProfileAboutForm {
  private readonly destroyRef = inject(DestroyRef);

  readonly savedBio = input.required<string>();
  readonly inputId = input('profileAbout');
  readonly rows = input(4);
  readonly optional = input(false);
  readonly readonly = input(false);
  readonly preserveWhitespace = input(false);
  readonly errorStateMatcher = input<ErrorStateMatcher | null>(null);

  readonly dirtyChange = output<boolean>();
  readonly canSaveChange = output<boolean>();
  readonly bioChange = output<string>();

  readonly bioMax = PROFILE_BIO_MAX;

  readonly activeErrorMatcher = computed(() => this.errorStateMatcher() ?? DEFAULT_ERROR_MATCHER);

  private readonly savedValue = computed<AboutDraftModel>(() => ({
    bio: this.preserveWhitespace() ? this.savedBio() : this.savedBio().trim(),
  }));
  readonly model = linkedSignal<AboutDraftModel>(() => ({ ...this.savedValue() }));

  readonly aboutForm = form(this.model, (schemaPath) => {
    noBlankOnlyText(schemaPath.bio, 'Write a few words or leave your bio blank.', true);
    maxLength(schemaPath.bio, PROFILE_BIO_MAX, {
      message: `Max ${PROFILE_BIO_MAX} characters.`,
    });
    readonlyField(schemaPath.bio, { when: () => this.readonly() });
  });

  readonly bioLength = computed(() => this.model().bio.length);
  readonly dirty = computed(() => this.model().bio.trim() !== this.savedValue().bio.trim());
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
    effect(() => {
      if (this.destroyRef.destroyed) return;
      this.bioChange.emit(this.model().bio);
    });
  }

  sanitizedBio(): string {
    return sanitizeUserText(this.model().bio, { allowNewlines: true });
  }

  reset(): void {
    this.model.set({ ...this.savedValue() });
  }
}
