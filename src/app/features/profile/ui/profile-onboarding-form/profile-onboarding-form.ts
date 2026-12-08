import { isPlatformBrowser } from '@angular/common';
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
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField, maxLength, readonly as readonlyField } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import type { ErrorStateMatcher } from '@angular/material/core';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import {
  IonButton,
  IonInput,
  IonLabel,
  IonNote,
  IonSegment,
  IonSegmentButton,
  IonSpinner,
} from '@ionic/angular';
import { isNative } from '../../../../core/native/platform';
import type { LearningLanguageEntry, ProfileGender } from '../../../../core/auth/auth.models';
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
import { profileInitials } from '../../utils/profile-format.utils';
import { ProfileAboutForm } from '../profile-about-form/profile-about-form';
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
    MatDividerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatButtonToggleModule,
    IonButton,
    IonInput,
    IonLabel,
    IonNote,
    IonSegment,
    IonSegmentButton,
    IonSpinner,
    ProfileAboutForm,
    ProfileCountryField,
    ProfileLanguagesSection,
  ],
  templateUrl: './profile-onboarding-form.html',
  styleUrl: './profile-onboarding-form.scss',
})
export class ProfileOnboardingForm {
  readonly useIonicControls = isNative();
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fileInputRef = viewChild<ElementRef<HTMLInputElement>>('avatarFileInput');
  private readonly aboutForm = viewChild(ProfileAboutForm);

  readonly initialDisplayName = input('');
  readonly initialGender = input<ProfileGender | null>(null);
  readonly selectedGender = linkedSignal<ProfileGender | null, ProfileGender | null>({
    source: () => this.initialGender(),
    computation: (suggestion, previous) => previous?.value ?? suggestion,
  });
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
  readonly keyboardInsetPx = signal(0);
  private lastBioFromChild: string | null = null;
  readonly bioSeed = linkedSignal<string, string>({
    source: () => this.model().bio,
    computation: (bio, previous) => {
      if (bio === this.lastBioFromChild) {
        return previous?.value ?? bio;
      }
      this.lastBioFromChild = null;
      return bio;
    },
  });

  readonly onboardingForm = form(this.model, (schemaPath) => {
    trimmedRequired(schemaPath.displayName, 'Add a display name to continue.');
    maxLength(schemaPath.displayName, PROFILE_DISPLAY_NAME_MAX, {
      message: `Max ${PROFILE_DISPLAY_NAME_MAX} characters.`,
    });
    readonlyField(schemaPath.displayName, { when: () => this.saving() });
    noBlankOnlyText(schemaPath.bio, 'Write a few words or leave your bio blank.', true);
    maxLength(schemaPath.bio, PROFILE_BIO_MAX, {
      message: `Max ${PROFILE_BIO_MAX} characters.`,
    });
    readonlyField(schemaPath.bio, { when: () => this.saving() });
  });

  readonly displayNameLength = computed(() => this.model().displayName.length);
  readonly previewInitials = computed(() => profileInitials(this.model().displayName || 'S'));
  readonly hasPrimaryNative = computed(() =>
    this.languageDrafts().some((row) => row.role === 'NATIVE' && row.isPrimaryNative),
  );
  readonly bioValid = computed(() => {
    const about = this.aboutForm();
    return about ? about.aboutForm().valid() : this.onboardingForm.bio().valid();
  });
  readonly canSubmit = computed(
    () =>
      !this.saving() &&
      this.onboardingForm.displayName().valid() &&
      this.selectedGender() !== null &&
      this.bioValid() &&
      this.hasPrimaryNative(),
  );

  /** Set on the first submit attempt; field errors show after touch or a submit attempt. */
  readonly submitAttempted = signal(false);
  /**
   * Show a field's errors once it was touched, edited, or the user tried to submit.
   * Signals forms expose state through isSignalErrorState.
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
   * Validation alert shown after a submit attempt while required or invalid fields remain.
   * Updates live as the user completes or fixes each item.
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
    this.destroyRef.onDestroy(() => this.revokePreviewUrl());

    effect(() => {
      const saving = this.saving();
      if (this.prevSaving && !saving) {
        this.submitInFlight.set(false);
      }
      this.prevSaving = saving;
    });

    afterNextRender(() => {
      this.setupMobileKeyboardViewportTracking();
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

  onBioChange(bio: string): void {
    if (this.model().bio === bio) return;
    this.lastBioFromChild = bio;
    this.model.update((m) => ({ ...m, bio }));
  }

  onGenderSelectChange(value: string | number | undefined): void {
    if (value === 'MALE' || value === 'FEMALE') this.selectedGender.set(value);
  }

  onDisplayNameInput(value: string | null | undefined): void {
    this.model.update((current) => ({ ...current, displayName: value ?? '' }));
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    if (this.submitInFlight() || this.saving()) return;
    this.submitAttempted.set(true);
    if (!this.canSubmit()) {
      this.onboardingForm().markAsTouched();
      this.aboutForm()?.aboutForm().markAsTouched();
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
        gender: this.selectedGender()!,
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
      missing.push('your display name');
    }
    if (!this.selectedGender()) {
      missing.push('your gender');
    }
    if (!this.hasPrimaryNative()) {
      missing.push('your native language');
    }
    if (missing.length > 0) {
      return `Please add ${missing.join(' and ')} to continue.`;
    }
    return 'Write a few words in your bio or leave it blank.';
  }

  private focusFirstInvalid(): void {
    if (this.onboardingForm.displayName().invalid()) {
      this.focusDisplayName();
      return;
    }
    if (!this.selectedGender()) {
      this.focusElement(
        this.hostRef.nativeElement.querySelector<HTMLElement>('#onboardingGenderMale'),
      );
      return;
    }
    if (!this.bioValid()) {
      this.focusElement(
        this.hostRef.nativeElement.querySelector<HTMLTextAreaElement>('#onboardingBio'),
      );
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
      section?.querySelector<HTMLElement>('#addLanguagePickerBtn, #addLanguageInput') ??
      section?.querySelector<HTMLElement>('input, select, button');
    this.focusElement(target);
  }

  private focusElement(el: HTMLElement | null | undefined): void {
    if (!el) return;
    this.scrollElementIntoView(el.closest('mat-form-field') ?? el);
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

  private setupMobileKeyboardViewportTracking(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const doc = this.hostRef.nativeElement.ownerDocument;
    const win = doc.defaultView;
    const vv = win?.visualViewport;
    if (!win) return;

    let settleTimer: ReturnType<typeof setTimeout> | null = null;

    const ensureFocusedFieldVisible = (target?: Element | null): void => {
      const el = target ?? doc.activeElement;
      if (
        !(el instanceof HTMLElement) ||
        !this.hostRef.nativeElement.contains(el) ||
        !el.matches('input, textarea, select')
      ) {
        return;
      }
      const container = el.closest<HTMLElement>('mat-form-field') ?? el;
      const rect = container.getBoundingClientRect();
      const visibleBottom = vv
        ? Math.min(win.innerHeight, vv.height + vv.offsetTop)
        : win.innerHeight;
      if (rect.bottom > visibleBottom - 16 || rect.top < 12) {
        this.scrollElementIntoView(container);
      }
    };

    const updateInset = (): void => {
      const obscuredBottom = vv
        ? Math.max(0, Math.round(win.innerHeight - vv.height - vv.offsetTop))
        : 0;
      this.keyboardInsetPx.set(obscuredBottom);
      ensureFocusedFieldVisible();
    };

    const onFocusIn = (ev: FocusEvent): void => {
      const target = ev.target;
      if (!(target instanceof HTMLElement) || !target.matches('input, textarea, select')) return;
      ensureFocusedFieldVisible(target);
      if (settleTimer !== null) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        settleTimer = null;
        ensureFocusedFieldVisible(target);
      }, 150);
    };

    win.addEventListener('resize', updateInset);
    vv?.addEventListener('resize', updateInset);
    vv?.addEventListener('scroll', updateInset);
    this.hostRef.nativeElement.addEventListener('focusin', onFocusIn);
    this.destroyRef.onDestroy(() => {
      if (settleTimer !== null) clearTimeout(settleTimer);
      win.removeEventListener('resize', updateInset);
      vv?.removeEventListener('resize', updateInset);
      vv?.removeEventListener('scroll', updateInset);
      this.hostRef.nativeElement.removeEventListener('focusin', onFocusIn);
    });
  }

  private revokePreviewUrl(): void {
    const existing = this.pendingPreviewUrl();
    if (existing?.startsWith('blob:')) {
      URL.revokeObjectURL(existing);
    }
  }
}
