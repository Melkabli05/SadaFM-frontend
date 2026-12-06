import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField, maxLength, readonly as readonlyField } from '@angular/forms/signals';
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
} from '../../constants/profile.constants';
import type {
  ProfileEditSaveEvent,
  ProfileLanguageDraft,
  ProfileServerFieldErrors,
} from '../../models/profile.model';
import { validateAvatarFileSignature } from '../../utils/avatar-file.utils';
import { profileInitials, suggestBrowserNativeLanguage } from '../../utils/profile-format.utils';
import { ProfileCountryField } from '../profile-country-field/profile-country-field';
import { ProfileLanguagesSection } from '../profile-languages-section/profile-languages-section';

interface OnboardingFormModel {
  displayName: string;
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
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly fileInputRef = viewChild<ElementRef<HTMLInputElement>>('avatarFileInput');

  readonly initialDisplayName = input('');
  readonly saving = input(false);
  readonly serverErrors = input<ProfileServerFieldErrors>({});
  /** Generic save failure (network, server) — shown as a form-level alert with retry. */
  readonly saveError = input<string | null>(null);

  readonly saved = output<ProfileEditSaveEvent>();
  readonly cropFileRequested = output<File>();
  readonly avatarError = output<string>();
  readonly serverErrorCleared = output<'avatar' | 'languages'>();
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
    readonlyField(schemaPath.displayName, { when: () => this.saving() });
    noBlankOnlyText(schemaPath.bio, 'Write something or leave your bio blank.', true);
    maxLength(schemaPath.bio, PROFILE_BIO_MAX, {
      message: `Max ${PROFILE_BIO_MAX} characters.`,
    });
    readonlyField(schemaPath.bio, { when: () => this.saving() });
  });

  readonly displayNameLength = computed(() => this.model().displayName.length);
  readonly bioLength = computed(() => this.model().bio.length);
  readonly previewInitials = computed(() => profileInitials(this.model().displayName || 'S'));
  readonly hasPrimaryNative = computed(() =>
    this.languageDrafts().some((row) => row.role === 'NATIVE' && row.isPrimaryNative),
  );
  readonly canSubmit = computed(
    () => !this.saving() && this.onboardingForm().valid() && this.hasPrimaryNative(),
  );

  /** Set on the first submit attempt; field errors show after touch or a submit attempt. */
  readonly submitAttempted = signal(false);
  /**
   * Same rule as the identity form's username matcher: show a field's errors
   * once it was touched, edited, or the user tried to submit. Signals forms
   * never call isErrorState with a real control (it is null), so the
   * isSignalErrorState path is the one Material actually uses here.
   */
  readonly submitErrorMatcher: ErrorStateMatcher = {
    isErrorState: (control) =>
      Boolean(control?.invalid && (this.submitAttempted() || control.touched || control.dirty)),
    isSignalErrorState: (field) => {
      const state = field?.();
      return Boolean(
        state?.invalid() && (this.submitAttempted() || state.touched() || state.dirty()),
      );
    },
  };
  /** Local double-submit guard; cleared when the parent reports the save finished. */
  readonly submitInFlight = signal(false);
  /** Politeness-announced save progress for screen readers. */
  readonly saveStatusMessage = computed(() => (this.saving() ? 'Creating your profile…' : ''));
  /**
   * What's still missing, shown only after a failed submit attempt while the
   * form is still not submittable. Recomputes live as the user fixes fields.
   */
  readonly validationSummary = computed(() => {
    if (!this.submitAttempted() || this.saving() || this.canSubmit()) return null;
    return this.missingItemsMessage();
  });
  readonly primaryNativeMissing = computed(
    () => this.submitAttempted() && !this.hasPrimaryNative(),
  );
  readonly languageSelectionInvalid = computed(
    () => this.primaryNativeMissing() || Boolean(this.serverErrors().languages),
  );
  readonly languageDescriptionIds = computed(() => {
    const ids: string[] = [];
    if (!this.hasPrimaryNative()) ids.push('onboardingLanguagesHint');
    if (this.serverErrors().languages) ids.push('onboardingLanguagesServerError');
    return ids.length > 0 ? ids.join(' ') : null;
  });

  private prevSaving = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.revokePreviewUrl());

    // Clear the local double-submit guard once the parent reports the save
    // finished (success or failure), so retry is possible after a failure.
    effect(() => {
      const saving = this.saving();
      if (this.prevSaving && !saving) {
        this.submitInFlight.set(false);
      }
      this.prevSaving = saving;
    });

    // Reveal the first incomplete item without opening the mobile keyboard.
    afterNextRender(() => {
      this.scrollFirstIncompleteIntoView();
    });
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
    if (this.submitInFlight() || this.saving()) return;
    this.submitAttempted.set(true);
    if (!this.canSubmit()) {
      // Mark the fields touched so their errors show live while the user fixes them.
      this.onboardingForm().markAsTouched();
      this.focusFirstInvalid();
      return;
    }
    this.submitInFlight.set(true);
    const drafts = this.languageDrafts();
    const primaryNative = drafts.find((r) => r.role === 'NATIVE' && r.isPrimaryNative)?.code ?? '';
    const learningEntries: readonly LearningLanguageEntry[] = drafts
      .filter((r) => r.role === 'LEARNING')
      .map((r) => ({ languageCode: r.code, proficiencyLevel: r.level ?? 'BEGINNER' }));
    const val = this.model();

    this.saved.emit({
      input: {
        displayName: sanitizeUserText(val.displayName),
        nativeLanguage: primaryNative,
        learningLanguage: learningEntries[0]?.languageCode ?? null,
        ...(learningEntries.length > 0 ? { learningLanguages: learningEntries } : {}),
        countryCode: val.countryCode || null,
        bio: sanitizeUserText(val.bio, { allowNewlines: true }),
      },
      avatarBlob: this.selectedBlob(),
    });
  }

  private missingItemsMessage(): string {
    const missing: string[] = [];
    if (this.onboardingForm.displayName().invalid()) {
      missing.push('a display name');
    }
    if (!this.hasPrimaryNative()) {
      missing.push('a native language');
    }
    return missing.length > 0
      ? `Add ${missing.join(' and ')} to continue.`
      : 'Check the highlighted fields.';
  }

  private scrollFirstIncompleteIntoView(): void {
    if (this.onboardingForm.displayName().invalid()) {
      this.scrollElementIntoView(
        this.hostRef.nativeElement.querySelector<HTMLElement>('#onboardingDisplayName'),
      );
      return;
    }
    if (!this.hasPrimaryNative() && suggestBrowserNativeLanguage() === null) {
      this.scrollElementIntoView(
        this.hostRef.nativeElement.querySelector<HTMLElement>('#onboardingLanguagesSection'),
      );
    }
  }

  private focusFirstInvalid(): void {
    if (this.onboardingForm.displayName().invalid()) {
      this.focusDisplayName();
      return;
    }
    if (!this.hasPrimaryNative()) {
      this.focusLanguagesInput();
    }
  }

  private focusDisplayName(): void {
    this.focusElement(
      this.hostRef.nativeElement.querySelector<HTMLInputElement>('#onboardingDisplayName'),
    );
  }

  private focusLanguagesInput(): void {
    const section = this.hostRef.nativeElement.querySelector('#onboardingLanguagesSection');
    const target =
      section?.querySelector<HTMLInputElement>('#addLanguageInput') ??
      section?.querySelector<HTMLElement>('input, select, button');
    this.focusElement(target);
  }

  private focusElement(el: HTMLElement | null | undefined): void {
    if (!el) return;
    this.scrollElementIntoView(el);
    el.focus({ preventScroll: true });
  }

  private scrollElementIntoView(el: HTMLElement | null | undefined): void {
    if (!el) return;
    try {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch {
      // Focusing still works in environments without smooth scrolling.
    }
  }

  private revokePreviewUrl(): void {
    const existing = this.pendingPreviewUrl();
    if (existing?.startsWith('blob:')) {
      URL.revokeObjectURL(existing);
    }
  }
}
