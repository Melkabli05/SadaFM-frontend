import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { concatMap, finalize, from, takeWhile, toArray, type Observable } from 'rxjs';
import type {
  ProfileGender,
  ProfileSaveResult,
  UpdateProfileRequest,
} from '../../../../core/auth/auth.models';
import { IdentityStore } from '../../../../core/auth/identity';
import { ToastNotifier } from '../../../../core/services/toast-notifier';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { PageHeader } from '../../../../shared/ui/page-header/page-header';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import { parseProfileTab } from '../../constants/profile.constants';
import type { HasUnsavedProfileChanges } from '../../guards/unsaved-profile.guard';
import type {
  ProfileConnectionList,
  ProfileEditSaveEvent,
  ProfileLanguageDraft,
  ProfileSectionId,
  ProfileServerFieldErrors,
} from '../../models/profile.model';
import { ProfileStore } from '../../store/profile.store';
import { ProfileAboutForm } from '../../ui/profile-about-form/profile-about-form';
import { ProfileAchievements } from '../../ui/profile-achievements/profile-achievements';
import { ProfileCountryField } from '../../ui/profile-country-field/profile-country-field';
import { ProfileDetailsForm } from '../../ui/profile-details-form/profile-details-form';
import { ProfileDetailsView } from '../../ui/profile-details-view/profile-details-view';
import { ProfileHeader } from '../../ui/profile-header/profile-header';
import { ProfileGenderSetup } from '../../ui/profile-gender-setup/profile-gender-setup';
import { ProfileIdentityForm } from '../../ui/profile-identity-form/profile-identity-form';
import { ProfileLanguagesSection } from '../../ui/profile-languages-section/profile-languages-section';
import { ProfileOnboardingForm } from '../../ui/profile-onboarding-form/profile-onboarding-form';
import { formatJoinedMonth, mapProfileSaveErrors } from '../../utils/profile-format.utils';

function fragmentToSectionId(fragment: string | null): ProfileSectionId | null {
  switch (fragment) {
    case 'identity':
      return 'identity';
    case 'languages':
      return 'languages';
    case 'location':
      return 'location';
    case 'bio':
    case 'about':
      return 'about';
    case 'details':
    case 'conversation':
      return 'details';
    default:
      return null;
  }
}

@Component({
  selector: 'app-profile-page',
  imports: [
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatProgressSpinnerModule,
    SkeletonLoader,
    AppButton,
    PageHeader,
    RouterLink,
    ProfileAboutForm,
    ProfileAchievements,
    ProfileCountryField,
    ProfileDetailsForm,
    ProfileDetailsView,
    ProfileGenderSetup,
    ProfileHeader,
    ProfileIdentityForm,
    ProfileLanguagesSection,
    ProfileOnboardingForm,
  ],
  templateUrl: './profile-page.html',
  styleUrl: './profile-page.scss',
  host: {
    '(window:beforeunload)': 'onBeforeUnload($event)',
  },
})
export class ProfilePage implements HasUnsavedProfileChanges {
  readonly store = inject(ProfileStore);
  private readonly identity = inject(IdentityStore);
  private readonly toast = inject(ToastNotifier, { optional: true });
  readonly auth0Gender = computed<ProfileGender | null>(() => {
    const user = this.identity.authUser();
    if (!user || typeof user !== 'object') return null;
    const value = Reflect.get(user, 'gender');
    if (typeof value !== 'string') return null;
    const normalized = value.trim().toLowerCase();
    return normalized === 'male' ? 'MALE' : normalized === 'female' ? 'FEMALE' : null;
  });
  readonly requiredGender = linkedSignal<ProfileGender | null, ProfileGender | null>({
    source: () => this.store.me()?.gender ?? this.auth0Gender(),
    computation: (suggestion, previous) => previous?.value ?? suggestion,
  });
  readonly requiredGenderSaving = signal(false);
  readonly requiredGenderError = signal<string | null>(null);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly onboardingForm = viewChild(ProfileOnboardingForm);
  private readonly identityForm = viewChild(ProfileIdentityForm);
  private readonly languagesSection = viewChild(ProfileLanguagesSection);
  private readonly countryField = viewChild(ProfileCountryField);
  private readonly aboutForm = viewChild(ProfileAboutForm);
  private readonly detailsForm = viewChild(ProfileDetailsForm);

  private readonly routeUrl = toSignal(this.route.url, { initialValue: this.route.snapshot.url });

  readonly onboardingErrors = signal<ProfileServerFieldErrors>({});
  /** Generic (unmapped) save failure for the onboarding form's retry alert. */
  readonly onboardingSaveError = signal<string | null>(null);

  // Avatar editing state
  private readonly pendingAvatarBlob = signal<Blob | null>(null);
  readonly pendingAvatarPreviewUrl = signal<string | null>(null);
  readonly avatarUploading = signal(false);
  readonly avatarError = signal<string | null>(null);
  readonly avatarSavedMessage = signal<string | null>(null);

  // Section open & saved banners
  readonly editingSections = signal<ReadonlySet<ProfileSectionId>>(new Set());
  readonly savedMessages = signal<Partial<Record<ProfileSectionId, string | null>>>({});

  // Identity section state
  readonly identityDirty = signal(false);
  readonly identityCanSave = signal(false);
  readonly identitySaving = signal(false);
  readonly identityError = signal<string | null>(null);
  readonly identityServerUsernameError = signal<string | null>(null);

  // Languages section state
  readonly languagesDraft = signal<readonly ProfileLanguageDraft[]>([]);
  readonly languagesDirty = signal(false);
  readonly languagesCanSave = signal(false);
  readonly languagesError = signal<string | null>(null);

  // Location section state
  readonly locationDraft = signal<string>('');
  private readonly locationDraftInitialized = signal(false);
  readonly locationSaving = signal(false);
  readonly locationError = signal<string | null>(null);
  readonly savedCountryCode = computed(() => this.store.me()?.countryCode?.toUpperCase() ?? '');
  readonly memberSince = computed(() => formatJoinedMonth(this.store.me()?.createdAt));
  readonly locationDirty = computed(
    () =>
      (this.editMode() || this.editingSections().has('location')) &&
      this.locationDraft().toUpperCase() !== this.savedCountryCode(),
  );

  // About section state
  readonly aboutDirty = signal(false);
  readonly aboutCanSave = signal(false);
  readonly aboutSaving = signal(false);
  readonly aboutError = signal<string | null>(null);
  readonly trimmedBio = computed(() => this.store.me()?.bio?.trim() ?? '');

  // Conversation (interests / objectives / availability) section state. The editor's
  // single Save carries it, like About; there is no per-section save on this page.
  readonly detailsDirty = signal(false);
  readonly detailsCanSave = signal(false);
  readonly savedDetails = computed(() => {
    const me = this.store.me();
    return {
      interests: me?.interests ?? [],
      learningObjectives: me?.learningObjectives ?? [],
      availability: me?.availability ?? [],
      timezone: me?.timezone ?? '',
    };
  });
  readonly detailsEmpty = computed(() => {
    const saved = this.savedDetails();
    return (
      saved.interests.length === 0 &&
      saved.learningObjectives.length === 0 &&
      saved.availability.length === 0
    );
  });
  readonly profileCompletionItems = computed(() => {
    const items: string[] = [];
    if (!this.trimmedBio()) items.push('a short bio');
    if (this.store.languageRows().length === 0) items.push('your languages');
    const details = this.savedDetails();
    if (details.interests.length === 0) items.push('conversation interests');
    if (details.learningObjectives.length === 0) items.push('learning goals');
    if (details.availability.length === 0) items.push('availability');
    return items;
  });
  readonly profileCompletionSuggestion = computed(() => {
    const items = this.profileCompletionItems();
    if (items.length === 0) return null;
    const list =
      items.length < 2
        ? items[0]
        : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
    return `Add ${list} to make it easier to start a conversation.`;
  });
  readonly profileCompletionTarget = computed<ProfileSectionId>(() => {
    if (!this.trimmedBio()) return 'about';
    if (this.store.languageRows().length === 0) return 'languages';
    return 'details';
  });
  readonly editMode = computed(() => this.routeUrl().some((segment) => segment.path === 'edit'));
  readonly editorSaving = signal(false);
  readonly editorError = signal<string | null>(null);
  readonly editorDirty = computed(
    () =>
      this.identityDirty() ||
      this.languagesDirty() ||
      this.locationDirty() ||
      this.aboutDirty() ||
      this.detailsDirty() ||
      this.pendingAvatarBlob() !== null,
  );
  readonly editorCanSave = computed(() => {
    const invalidDirtySection =
      (this.identityDirty() && !this.identityCanSave()) ||
      (this.languagesDirty() && !this.languagesCanSave()) ||
      (this.aboutDirty() && !this.aboutCanSave()) ||
      (this.detailsDirty() && !this.detailsCanSave());
    return this.editorDirty() && !invalidDirtySection && !this.editorSaving();
  });

  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  private readonly fragment = toSignal(this.route.fragment, {
    initialValue: this.route.snapshot.fragment,
  });

  readonly legacyTabTarget = computed(() => parseProfileTab(this.queryParams().get('tab')));

  private readonly savedTimers = new Map<string, ReturnType<typeof setTimeout>>();

  backToProfile(): void {
    void this.router.navigate(['/profile']);
  }
  constructor() {
    this.store.setProfilePageActive(true);
    this.destroyRef.onDestroy(() => {
      this.store.setProfilePageActive(false);
      this.revokeAvatarPreview();
      for (const timer of this.savedTimers.values()) {
        clearTimeout(timer);
      }
      this.savedTimers.clear();
    });

    effect(() => {
      const profile = this.store.me();
      if (!profile) return;
      if (!this.locationDraftInitialized()) {
        this.locationDraft.set(profile.countryCode ?? '');
        this.locationDraftInitialized.set(true);
      } else if (!this.locationDirty()) {
        this.locationDraft.set(profile.countryCode ?? '');
      }
    });

    effect(() => {
      const legacyTab = this.legacyTabTarget();
      if (!legacyTab) return;
      if (legacyTab === 'account') {
        void this.router.navigate(['/profile', 'account'], {
          queryParams: { tab: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
        return;
      }
      void this.router.navigate(['/profile'], {
        queryParams: { tab: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
        ...(legacyTab === 'edit' && !this.fragment() ? { fragment: 'identity' } : {}),
      });
    });

    effect(() => {
      const target = fragmentToSectionId(this.fragment());
      if (!target || this.store.profileStatus() !== 'ready') return;
      this.openSection(target);
      queueMicrotask(() => {
        if (this.destroyRef.destroyed) return;
        document
          .getElementById(`${target}Section`)
          ?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      });
    });
  }

  hasUnsavedChanges(): boolean {
    if (this.editMode()) return this.editorDirty();
    if (this.pendingAvatarBlob() !== null) return true;
    return (
      (this.isSectionEditing('identity') && this.identityDirty()) ||
      (this.isSectionEditing('languages') && this.languagesDirty()) ||
      this.locationDirty() ||
      (this.isSectionEditing('about') && this.aboutDirty())
    );
  }

  saveProfileChanges(): void {
    if (!this.editorCanSave() || this.editorSaving()) return;
    const patch: UpdateProfileRequest = {
      ...(this.identityForm()?.buildPatch() ?? {}),
      ...(this.aboutDirty() ? { bio: this.aboutForm()?.sanitizedBio() ?? '' } : {}),
      ...(this.locationDirty() ? { countryCode: this.locationDraft().trim().toUpperCase() } : {}),
      ...(this.detailsDirty() ? (this.detailsForm()?.patch() ?? {}) : {}),
    };
    const operations: {
      readonly type: 'profile' | 'languages' | 'avatar';
      readonly request: Observable<ProfileSaveResult>;
    }[] = [];
    if (Object.keys(patch).length > 0) {
      operations.push({ type: 'profile', request: this.store.patchSection(patch) });
    }
    if (this.languagesDirty()) {
      operations.push({
        type: 'languages',
        request: this.store.syncLanguages(this.languagesDraft()),
      });
    }
    const avatar = this.pendingAvatarBlob();
    if (avatar) operations.push({ type: 'avatar', request: this.store.uploadAvatar$(avatar) });
    if (operations.length === 0) return;

    this.editorSaving.set(true);
    this.editorError.set(null);
    this.identityError.set(null);
    this.languagesError.set(null);
    this.aboutError.set(null);
    this.locationError.set(null);
    from(operations)
      .pipe(
        concatMap((operation) => operation.request),
        takeWhile((result) => result.ok, true),
        toArray(),
      )
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.editorSaving.set(false)),
      )
      .subscribe((results) => {
        results.forEach((result, index) => {
          if (result.ok && operations[index]?.type === 'avatar') this.clearPendingAvatar();
        });
        const failure = results.find((result) => !result.ok);
        if (failure) {
          const mapped = mapProfileSaveErrors(failure);
          if (mapped?.username) this.identityServerUsernameError.set(mapped.username);
          this.editorError.set(failure.error ?? "Couldn't save your profile changes.");
          return;
        }
        this.identityDirty.set(false);
        this.languagesDirty.set(false);
        this.aboutDirty.set(false);
        this.detailsDirty.set(false);
        this.locationDraft.set(this.savedCountryCode());
        this.toast?.show('Profile updated.');
        void this.router.navigate(['/profile']);
      });
  }

  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.hasUnsavedChanges()) return;
    event.preventDefault();
  }

  isSectionEditing(id: ProfileSectionId): boolean {
    return this.editingSections().has(id);
  }

  openSection(id: ProfileSectionId): void {
    if (id === 'location') {
      this.locationDraft.set(this.savedCountryCode());
      this.locationError.set(null);
    } else if (id === 'identity') {
      this.identityError.set(null);
      this.identityServerUsernameError.set(null);
      this.store.checkUsernameAvailability(this.store.me()?.username ?? '');
    } else if (id === 'languages') {
      this.languagesError.set(null);
    } else if (id === 'about') {
      this.aboutError.set(null);
    } else if (id === 'details') {
      this.editorError.set(null);
    }
    this.clearSectionSavedMessage(id);
    this.editingSections.update((prev) => new Set(prev).add(id));
  }

  onSectionEditingChange(id: ProfileSectionId, next: boolean): void {
    if (next) {
      this.openSection(id);
    } else {
      this.closeSection(id);
    }
  }

  // Identity handlers
  onIdentityCancel(): void {
    this.identityForm()?.reset();
    this.identityDirty.set(false);
    this.identityCanSave.set(false);
    this.identityError.set(null);
    this.identityServerUsernameError.set(null);
    this.closeSection('identity');
  }

  onIdentitySave(): void {
    const form = this.identityForm();
    if (!form || this.identitySaving() || !this.identityCanSave()) return;
    const patch = form.buildPatch();
    this.identitySaving.set(true);
    this.identityError.set(null);
    this.identityServerUsernameError.set(null);
    this.store.patchSection(patch).subscribe((res) => {
      this.identitySaving.set(false);
      if (res.ok) {
        this.identityDirty.set(false);
        this.identityCanSave.set(false);
        this.closeSection('identity');
        this.flashSavedMessage('identity');
        return;
      }
      const mapped = mapProfileSaveErrors(res);
      if (mapped?.username) {
        this.identityServerUsernameError.set(mapped.username);
      }
      this.identityError.set(res.error ?? "Couldn't save identity.");
    });
  }

  // Languages handlers
  onLanguagesCancel(): void {
    this.languagesSection()?.reset();
    this.languagesDirty.set(false);
    this.languagesCanSave.set(false);
    this.languagesError.set(null);
    this.closeSection('languages');
  }

  onLanguagesSave(): void {
    if (this.store.languageBusy() || !this.languagesCanSave()) return;
    this.languagesError.set(null);
    this.store.syncLanguages(this.languagesDraft()).subscribe((res) => {
      if (res.ok) {
        this.languagesDirty.set(false);
        this.languagesCanSave.set(false);
        this.closeSection('languages');
        this.flashSavedMessage('languages');
        return;
      }
      this.languagesError.set(res.error ?? "Couldn't update languages.");
    });
  }

  // Location handlers
  onLocationCancel(): void {
    this.locationDraft.set(this.savedCountryCode());
    this.countryField()?.syncQuery();
    this.locationError.set(null);
    this.closeSection('location');
  }

  onLocationSave(): void {
    if (this.locationSaving() || !this.locationDirty()) return;
    const nextCode = this.locationDraft().trim().toUpperCase();
    this.locationSaving.set(true);
    this.locationError.set(null);
    this.store.patchSection({ countryCode: nextCode }).subscribe((res) => {
      this.locationSaving.set(false);
      if (res.ok) {
        this.closeSection('location');
        this.flashSavedMessage('location');
        return;
      }
      this.locationError.set(res.error ?? "Couldn't save location.");
    });
  }

  // About handlers
  onAboutCancel(): void {
    this.aboutForm()?.reset();
    this.aboutDirty.set(false);
    this.aboutCanSave.set(false);
    this.aboutError.set(null);
    this.closeSection('about');
  }

  onAboutSave(): void {
    const form = this.aboutForm();
    if (!form || this.aboutSaving() || !this.aboutCanSave()) return;
    const bio = form.sanitizedBio();
    this.aboutSaving.set(true);
    this.aboutError.set(null);
    this.store.patchSection({ bio }).subscribe((res) => {
      this.aboutSaving.set(false);
      if (res.ok) {
        this.aboutDirty.set(false);
        this.aboutCanSave.set(false);
        this.closeSection('about');
        this.flashSavedMessage('about');
        return;
      }
      this.aboutError.set(res.error ?? "Couldn't save bio.");
    });
  }

  // Avatar crop + preview + upload
  onAvatarFileSelected(file: File): void {
    this.avatarError.set(null);
    this.avatarSavedMessage.set(null);
    void this.store.openAvatarCropDialog(file, (result) => {
      this.revokeAvatarPreview();
      this.pendingAvatarBlob.set(result.blob);
      this.pendingAvatarPreviewUrl.set(result.previewUrl);
    });
  }

  onAvatarValidationError(message: string): void {
    this.avatarError.set(message);
  }

  onAvatarSave(): void {
    const blob = this.pendingAvatarBlob();
    if (!blob || this.avatarUploading()) return;
    this.avatarUploading.set(true);
    this.avatarError.set(null);
    this.store.uploadAvatar$(blob).subscribe((res) => {
      this.avatarUploading.set(false);
      if (res.ok) {
        this.clearPendingAvatar();
        this.flashAvatarSaved();
        return;
      }
      this.avatarError.set(res.error ?? "Couldn't upload photo.");
    });
  }

  onAvatarCancel(): void {
    if (this.avatarUploading()) return;
    this.clearPendingAvatar();
    this.avatarError.set(null);
  }

  // Connections
  openConnections(list: ProfileConnectionList): void {
    this.store.openConnectionsDialog(list);
  }

  // Onboarding
  onOnboardingSaved(event: ProfileEditSaveEvent): void {
    this.onboardingErrors.set({});
    this.onboardingSaveError.set(null);
    this.store.createProfile(event.input, event.avatarBlob, (res) =>
      this.handleOnboardingResult(res),
    );
  }

  saveRequiredGender(): void {
    const gender = this.requiredGender();
    if (!gender || this.requiredGenderSaving()) return;
    this.requiredGenderError.set(null);
    this.requiredGenderSaving.set(true);
    this.identity
      .patchMe({ gender })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.requiredGenderSaving.set(false)),
      )
      .subscribe({
        error: () => this.requiredGenderError.set("Couldn't save that choice. Try again."),
      });
  }

  selectRequiredGender(gender: ProfileGender): void {
    this.requiredGender.set(gender);
    this.requiredGenderError.set(null);
  }

  clearOnboardingError(field: 'avatar' | 'languages' | 'bio' | 'countryCode'): void {
    this.onboardingErrors.update((prev) => ({ ...prev, [field]: null }));
  }

  onOnboardingCropRequested(file: File): void {
    void this.store.openAvatarCropDialog(file, (result) => {
      this.onboardingForm()?.applyCroppedAvatar(result.blob, result.previewUrl);
    });
  }

  onOnboardingAvatarError(message: string): void {
    this.onboardingErrors.update((prev) => ({ ...prev, avatar: message }));
  }

  private handleOnboardingResult(res: ProfileSaveResult): void {
    if (res.ok) {
      this.onboardingForm()?.clearPendingAvatar();
      this.onboardingErrors.set({});
      this.onboardingSaveError.set(null);
      return;
    }
    const mapped = mapProfileSaveErrors(res);
    if (mapped) {
      this.onboardingErrors.set(mapped);
      this.onboardingSaveError.set(null);
      return;
    }
    // Unmapped failures (network, server) are generic, not a languages error:
    // show them as the form-level alert so the user can retry with edits intact.
    this.onboardingErrors.set({});
    this.onboardingSaveError.set(res.error ?? "Couldn't create profile.");
  }

  private closeSection(id: ProfileSectionId): void {
    this.editingSections.update((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }

  private clearSectionSavedMessage(id: ProfileSectionId): void {
    const existing = this.savedTimers.get(id);
    if (existing) {
      clearTimeout(existing);
      this.savedTimers.delete(id);
    }
    this.savedMessages.update((prev) => ({ ...prev, [id]: null }));
  }

  private flashSavedMessage(id: ProfileSectionId): void {
    this.clearSectionSavedMessage(id);
    this.savedMessages.update((prev) => ({ ...prev, [id]: 'Saved' }));
    const timer = setTimeout(() => {
      this.savedTimers.delete(id);
      if (!this.destroyRef.destroyed) {
        this.savedMessages.update((prev) => ({ ...prev, [id]: null }));
      }
    }, 3000);
    this.savedTimers.set(id, timer);
  }

  private flashAvatarSaved(): void {
    const existing = this.savedTimers.get('avatar');
    if (existing) {
      clearTimeout(existing);
      this.savedTimers.delete('avatar');
    }
    this.avatarSavedMessage.set('Saved');
    const timer = setTimeout(() => {
      this.savedTimers.delete('avatar');
      if (!this.destroyRef.destroyed) {
        this.avatarSavedMessage.set(null);
      }
    }, 3000);
    this.savedTimers.set('avatar', timer);
  }

  private clearPendingAvatar(): void {
    this.revokeAvatarPreview();
    this.pendingAvatarBlob.set(null);
    this.pendingAvatarPreviewUrl.set(null);
  }

  private revokeAvatarPreview(): void {
    const url = this.pendingAvatarPreviewUrl();
    if (url?.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  }
}
