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
import { form, FormField, maxLength, validate } from '@angular/forms/signals';
import type { ErrorStateMatcher } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { IonInput, IonNote } from '@ionic/angular';
import { isNative } from '../../../../core/native/platform';
import { sanitizeUserText, trimmedRequired } from '../../../../shared/utils/form-validators';
import {
  PROFILE_DISPLAY_NAME_MAX,
  PROFILE_USERNAME_PATTERN,
} from '../../constants/profile.constants';
import { normalizeUsername } from '../../utils/profile-format.utils';

export interface IdentityDraftValue {
  readonly displayName: string;
  readonly username: string;
}

function equalIdentity(a: IdentityDraftValue, b: IdentityDraftValue): boolean {
  return (
    a.displayName.trim() === b.displayName.trim() &&
    normalizeUsername(a.username) === normalizeUsername(b.username)
  );
}

@Component({
  selector: 'app-profile-identity-form',
  imports: [FormField, MatFormFieldModule, MatInputModule, IonInput, IonNote],
  template: `
    <div class="pif-stack">
      @if (useIonicControls) {
        <ion-input
          id="identityDisplayNameInput"
          label="Display name"
          labelPlacement="floating"
          fill="outline"
          type="text"
          dir="auto"
          autocomplete="name"
          [maxlength]="displayNameMax"
          [value]="model().displayName"
          (ionInput)="onDisplayNameInput($event.detail.value)"
        />
        @for (error of identityForm.displayName().errors(); track error.kind) {
          <ion-note color="danger">{{ error.message }}</ion-note>
        }
        <div class="pif-hint">{{ displayNameLength() }} / {{ displayNameMax }}</div>

        <ion-input
          id="identityUsernameInput"
          label="Username"
          labelPlacement="floating"
          fill="outline"
          type="text"
          dir="ltr"
          autocomplete="username"
          autocapitalize="off"
          [value]="model().username"
          (ionInput)="onUsernameValueInput($event.detail.value)"
        />
        @for (error of identityForm.username().errors(); track error.kind) {
          <ion-note color="danger">{{ error.message }}</ion-note>
        }
        <div class="pif-hint">
          @if (usernameChecking()) {
            Checking…
          } @else if (usernameAvailability() === 'available') {
            Available.
          } @else {
            Editable every 30 days.
          }
        </div>
      } @else {
        <mat-form-field class="full-width">
          <mat-label>Display name</mat-label>
          <input
            matInput
            id="identityDisplayNameInput"
            type="text"
            dir="auto"
            [formField]="identityForm.displayName"
            autocomplete="name"
          />
          @for (error of identityForm.displayName().errors(); track error.kind) {
            <mat-error>{{ error.message }}</mat-error>
          }
          <mat-hint align="end">{{ displayNameLength() }} / {{ displayNameMax }}</mat-hint>
        </mat-form-field>

        <mat-form-field class="full-width">
          <mat-label>Username</mat-label>
          <span matTextPrefix class="pif-at-prefix" aria-hidden="true">&#64;</span>
          <input
            matInput
            id="identityUsernameInput"
            type="text"
            dir="ltr"
            class="pif-ltr-input"
            [formField]="identityForm.username"
            [errorStateMatcher]="usernameErrorMatcher"
            autocomplete="username"
            (input)="onUsernameInput()"
          />
          @for (error of identityForm.username().errors(); track error.kind) {
            <mat-error>{{ error.message }}</mat-error>
          }
          <mat-hint>
            @if (usernameChecking()) {
              Checking…
            } @else if (usernameAvailability() === 'available') {
              Available.
            } @else {
              Editable every 30 days.
            }
          </mat-hint>
        </mat-form-field>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .pif-stack {
      display: flex;
      flex-direction: column;
      gap: var(--sp-m);
    }

    .full-width {
      width: 100%;
    }

    .pif-at-prefix {
      color: var(--muted);
      padding-inline-end: var(--sp-xxs);
      user-select: none;
    }

    .pif-hint {
      color: var(--muted);
      font-size: 0.75rem;
      text-align: end;
    }

    .pif-ltr-input {
      unicode-bidi: plaintext;
    }
  `,
})
export class ProfileIdentityForm {
  private readonly destroyRef = inject(DestroyRef);

  readonly savedDisplayName = input.required<string>();
  readonly savedUsername = input.required<string>();
  readonly serverUsernameError = input<string | null>(null);
  readonly usernameChecking = input(false);
  readonly usernameAvailability = input<'available' | 'taken' | null>(null);

  readonly usernameChanged = output<string>();
  readonly serverErrorCleared = output<void>();
  readonly dirtyChange = output<boolean>();
  readonly canSaveChange = output<boolean>();

  readonly displayNameMax = PROFILE_DISPLAY_NAME_MAX;
  readonly useIonicControls = isNative();

  private readonly savedValue = computed<IdentityDraftValue>(
    () => ({
      displayName: this.savedDisplayName(),
      username: this.savedUsername(),
    }),
    { equal: equalIdentity },
  );

  readonly model = linkedSignal<IdentityDraftValue>(() => ({ ...this.savedValue() }));

  readonly identityForm = form(this.model, (schemaPath) => {
    trimmedRequired(schemaPath.displayName, 'Enter a display name.');
    maxLength(schemaPath.displayName, PROFILE_DISPLAY_NAME_MAX, {
      message: `Max ${PROFILE_DISPLAY_NAME_MAX} characters.`,
    });
    validate(schemaPath.username, ({ value }) => {
      const serverErr = this.serverUsernameError();
      if (serverErr) {
        return { kind: 'server', message: serverErr };
      }
      const normalized = normalizeUsername(value());
      if (!normalized) {
        return { kind: 'required', message: 'Enter a username.' };
      }
      if (!PROFILE_USERNAME_PATTERN.test(normalized)) {
        return {
          kind: 'pattern',
          message: '3–30 lowercase letters, numbers, dots, or underscores.',
        };
      }
      return this.usernameAvailability() === 'taken'
        ? { kind: 'taken', message: 'Already taken.' }
        : undefined;
    });
  });

  readonly usernameErrorMatcher: ErrorStateMatcher = {
    isErrorState: (control) => {
      if (this.serverUsernameError() || this.usernameAvailability() === 'taken') return true;
      return Boolean(control?.invalid && (control.touched || control.dirty));
    },
  };

  readonly displayNameLength = computed(() => this.model().displayName.length);
  readonly dirty = computed(() => !equalIdentity(this.model(), this.savedValue()));
  readonly canSave = computed(
    () => this.dirty() && this.identityForm().valid() && !this.usernameChecking(),
  );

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

  onUsernameInput(): void {
    if (this.serverUsernameError()) {
      this.serverErrorCleared.emit();
    }
    this.usernameChanged.emit(normalizeUsername(this.model().username));
  }

  onDisplayNameInput(value: string | null | undefined): void {
    this.model.update((current) => ({ ...current, displayName: value ?? '' }));
  }

  onUsernameValueInput(value: string | null | undefined): void {
    this.model.update((current) => ({ ...current, username: value ?? '' }));
    this.onUsernameInput();
  }

  buildPatch(): { readonly displayName?: string; readonly username?: string } {
    const draft = this.model();
    const saved = this.savedValue();
    const nextName = sanitizeUserText(draft.displayName);
    const nextHandle = normalizeUsername(draft.username);
    return {
      ...(nextName && nextName !== saved.displayName.trim() ? { displayName: nextName } : {}),
      ...(nextHandle && nextHandle !== normalizeUsername(saved.username)
        ? { username: nextHandle }
        : {}),
    };
  }

  reset(): void {
    this.model.set({ ...this.savedValue() });
    this.serverErrorCleared.emit();
    this.usernameChanged.emit(normalizeUsername(this.savedValue().username));
  }
}
