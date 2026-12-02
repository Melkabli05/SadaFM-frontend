import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField, maxLength, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import type { ErrorStateMatcher } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import type { LearningLanguageEntry } from '../../../../core/auth/auth.models';
import {
  noBlankOnlyText,
  sanitizeUserText,
  trimmedRequired,
} from '../../../../shared/utils/form-validators';
import {
  PROFILE_AVATAR_ACCEPTED_TYPES,
  PROFILE_AVATAR_MAX_BYTES,
  PROFILE_BIO_MAX,
  PROFILE_DISPLAY_NAME_MAX,
  PROFILE_MAX_LANGUAGES,
  PROFILE_USERNAME_PATTERN,
} from '../../constants/profile.constants';
import type {
  ProfileEditSaveEvent,
  ProfileLanguageDraft,
  ProfileServerFieldErrors,
} from '../../models/profile.model';
import { validateAvatarFileSignature } from '../../utils/avatar-file.utils';
import { normalizeUsername, profileInitials } from '../../utils/profile-format.utils';
import { ProfileCountryField } from '../profile-country-field/profile-country-field';
import { ProfileLanguagesSection } from '../profile-languages-section/profile-languages-section';

interface OnboardingFormModel {
  displayName: string;
  username: string;
  countryCode: string;
  bio: string;
}

@Component({
  selector: 'app-profile-onboarding-form',
  imports: [
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    ProfileCountryField,
    ProfileLanguagesSection,
  ],
  templateUrl: './profile-onboarding-form.html',
  styleUrl: './profile-onboarding-form.scss',
})
export class ProfileOnboardingForm {
  private readonly fileInputRef = viewChild<ElementRef<HTMLInputElement>>('avatarFileInput');

  readonly initialDisplayName = input('');
  readonly saving = input(false);
  readonly serverErrors = input<ProfileServerFieldErrors>({});
  readonly usernameChecking = input(false);
  readonly usernameAvailability = input<'available' | 'taken' | null>(null);

  readonly saved = output<ProfileEditSaveEvent>();
  readonly cropFileRequested = output<File>();
  readonly avatarError = output<string>();
  readonly usernameChanged = output<string>();
  readonly serverErrorCleared = output<'username' | 'avatar' | 'languages'>();
  readonly signOut = output<void>();

  readonly displayNameMax = PROFILE_DISPLAY_NAME_MAX;
  readonly bioMax = PROFILE_BIO_MAX;
  readonly maxLanguages = PROFILE_MAX_LANGUAGES;

  readonly model = linkedSignal<string, OnboardingFormModel>({
    source: () => this.initialDisplayName(),
    computation: (suggestedName, previous) => {
      const prev = previous?.value;
      const trimmedSuggestion = suggestedName.trim();
      if (prev) {
        return prev.displayName.trim().length > 0 || !trimmedSuggestion
          ? prev
          : { ...prev, displayName: trimmedSuggestion };
      }
      return {
        displayName: trimmedSuggestion,
        username: '',
        countryCode: '',
        bio: '',
      };
    },
  });

  readonly languageDrafts = signal<readonly ProfileLanguageDraft[]>([]);
  private readonly selectedBlob = signal<Blob | null>(null);
  readonly pendingPreviewUrl = signal<string | null>(null);

  readonly onboardingForm = form(this.model, (schemaPath) => {
    trimmedRequired(schemaPath.displayName, 'Enter a display name.');
    maxLength(schemaPath.displayName, PROFILE_DISPLAY_NAME_MAX, {
      message: `Max ${PROFILE_DISPLAY_NAME_MAX} characters.`,
    });
    validate(schemaPath.username, ({ value }) => {
      const serverErr = this.serverErrors().username;
      if (serverErr) return { kind: 'server', message: serverErr };
      const normalized = normalizeUsername(value());
      if (!normalized) return undefined;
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
    noBlankOnlyText(schemaPath.bio, 'Write something or leave your bio blank.', true);
    maxLength(schemaPath.bio, PROFILE_BIO_MAX, {
      message: `Max ${PROFILE_BIO_MAX} characters.`,
    });
  });

  readonly usernameErrorMatcher: ErrorStateMatcher = {
    isErrorState: (control) => {
      if (this.serverErrors().username || this.usernameAvailability() === 'taken') return true;
      return Boolean(control?.invalid && (control.touched || control.dirty));
    },
  };

  readonly displayNameLength = computed(() => this.model().displayName.length);
  readonly bioLength = computed(() => this.model().bio.length);
  readonly previewInitials = computed(() => profileInitials(this.model().displayName || 'S'));
  readonly hasPrimaryNative = computed(() =>
    this.languageDrafts().some((row) => row.role === 'NATIVE' && row.isPrimaryNative),
  );
  readonly canSubmit = computed(
    () =>
      !this.saving() &&
      this.onboardingForm().valid() &&
      !this.usernameChecking() &&
      this.hasPrimaryNative(),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.revokePreviewUrl());
  }

  triggerAvatarPick(): void {
    if (this.saving()) return;
    this.fileInputRef()?.nativeElement.click();
  }

  onFileSelected(event: Event): void {
    const inputEl = event.target instanceof HTMLInputElement ? event.target : null;
    const file = inputEl?.files?.[0];
    if (inputEl) inputEl.value = '';
    if (!file) return;

    if (!PROFILE_AVATAR_ACCEPTED_TYPES.has(file.type)) {
      this.avatarError.emit('Please pick a JPEG or PNG.');
      return;
    }
    if (file.size === 0 || file.size > PROFILE_AVATAR_MAX_BYTES) {
      this.avatarError.emit('Photo must be 5 MB or less.');
      return;
    }

    validateAvatarFileSignature(file, {
      onValid: () => {
        this.serverErrorCleared.emit('avatar');
        this.cropFileRequested.emit(file);
      },
      onError: (msg) => this.avatarError.emit(msg),
    });
  }

  applyCroppedAvatar(blob: Blob, previewUrl?: string): void {
    this.revokePreviewUrl();
    this.selectedBlob.set(blob);
    this.pendingPreviewUrl.set(previewUrl ?? URL.createObjectURL(blob));
  }

  clearPendingAvatar(): void {
    this.revokePreviewUrl();
    this.selectedBlob.set(null);
    this.pendingPreviewUrl.set(null);
  }

  onUsernameInput(): void {
    if (this.serverErrors().username) {
      this.serverErrorCleared.emit('username');
    }
    this.usernameChanged.emit(normalizeUsername(this.model().username));
  }

  onLanguagesChange(drafts: readonly ProfileLanguageDraft[]): void {
    if (this.serverErrors().languages) {
      this.serverErrorCleared.emit('languages');
    }
    this.languageDrafts.set(drafts);
  }

  onCountryChange(code: string): void {
    this.model.update((m) => ({ ...m, countryCode: code }));
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    if (!this.canSubmit()) return;
    const drafts = this.languageDrafts();
    const primaryNative = drafts.find((r) => r.role === 'NATIVE' && r.isPrimaryNative)?.code ?? '';
    const learningEntries: readonly LearningLanguageEntry[] = drafts
      .filter((r) => r.role === 'LEARNING')
      .map((r) => ({ languageCode: r.code, proficiencyLevel: r.level ?? 'BEGINNER' }));
    const val = this.model();

    this.saved.emit({
      input: {
        displayName: sanitizeUserText(val.displayName),
        username: normalizeUsername(val.username),
        nativeLanguage: primaryNative,
        learningLanguage: learningEntries[0]?.languageCode ?? null,
        ...(learningEntries.length > 0 ? { learningLanguages: learningEntries } : {}),
        countryCode: val.countryCode || null,
        bio: sanitizeUserText(val.bio, { allowNewlines: true }),
      },
      avatarBlob: this.selectedBlob(),
    });
  }

  private revokePreviewUrl(): void {
    const existing = this.pendingPreviewUrl();
    if (existing?.startsWith('blob:')) {
      URL.revokeObjectURL(existing);
    }
  }
}
