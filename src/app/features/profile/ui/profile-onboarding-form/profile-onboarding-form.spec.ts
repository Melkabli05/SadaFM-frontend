import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { isValidImageSignature } from '../../utils/avatar-file.utils';
import { ProfileOnboardingForm } from './profile-onboarding-form';

describe('ProfileOnboardingForm', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfileOnboardingForm],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  function fillValidForm(comp: ProfileOnboardingForm): void {
    comp.model.set({
      displayName: 'Nadia',
      countryCode: 'MA',
      bio: 'Hello!',
    });
    comp.onLanguagesChange([
      { code: 'ar', role: 'NATIVE', isPrimaryNative: true, level: null },
      { code: 'en', role: 'LEARNING', isPrimaryNative: false, level: 'INTERMEDIATE' },
    ]);
  }

  it('requires display name and primary native language, omits username, and validates image signatures', () => {
    const fixture = TestBed.createComponent(ProfileOnboardingForm);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const savedSpy = vi.fn();
    comp.saved.subscribe(savedSpy);

    expect(comp.canSubmit()).toBe(false);
    expect(comp.hasPrimaryNative()).toBe(true);

    comp.model.set({
      displayName: 'Nadia',
      countryCode: 'MA',
      bio: 'Hello!',
    });
    fixture.detectChanges();
    expect(comp.canSubmit()).toBe(true);

    comp.onLanguagesChange([
      { code: 'ar', role: 'NATIVE', isPrimaryNative: true, level: null },
      { code: 'en', role: 'LEARNING', isPrimaryNative: false, level: 'INTERMEDIATE' },
    ]);
    fixture.detectChanges();
    expect(comp.canSubmit()).toBe(true);

    comp.onSubmit(new Event('submit'));
    expect(savedSpy).toHaveBeenCalledWith({
      input: {
        displayName: 'Nadia',
        nativeLanguage: 'ar',
        learningLanguage: 'en',
        learningLanguages: [{ languageCode: 'en', proficiencyLevel: 'INTERMEDIATE' }],
        countryCode: 'MA',
        bio: 'Hello!',
      },
      avatarBlob: null,
    });

    // Verify 8-byte PNG & 3-byte JPEG magic signature checks
    const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const validJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    expect(isValidImageSignature(validPng, 'image/png')).toBe(true);
    expect(isValidImageSignature(fakePng, 'image/png')).toBe(false);
    expect(isValidImageSignature(validJpeg, 'image/jpeg')).toBe(true);
  });

  it('prefills display name from initialDisplayName when provided', () => {
    const fixture = TestBed.createComponent(ProfileOnboardingForm);
    fixture.componentRef.setInput('initialDisplayName', 'Amina');
    fixture.detectChanges();

    expect(fixture.componentInstance.model().displayName).toBe('Amina');
  });

  it('shows no field errors on load, then focuses the first missing field on submit', () => {
    const fixture = TestBed.createComponent(ProfileOnboardingForm);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).not.toContain('Enter a display name.');
    expect(root.querySelector('.mat-form-field-invalid')).toBeNull();
    expect(document.activeElement).not.toBe(root.querySelector('#onboardingDisplayName'));
    expect(root.querySelector('#onboardingDisplayName')?.getAttribute('aria-required')).toBe(
      'true',
    );
    // The required marker is provided by the signal-form validator.
    expect(
      root.querySelector('#onboardingIdentitySection .mat-mdc-form-field-required-marker'),
    ).not.toBeNull();

    comp.onSubmit(new Event('submit'));
    fixture.detectChanges();
    // Material's invalid class is applied via the input's ngDoCheck →
    // stateChanges → form field, so it lands one change-detection pass later.
    fixture.detectChanges();

    expect(root.textContent).toContain('Enter a display name.');
    // The browser language (English in this environment) is auto-added as the
    // primary native language, so only the display name is missing here.
    expect(root.textContent).toContain('Add a display name to continue.');
    expect(root.querySelector('.mat-form-field-invalid')).not.toBeNull();
    expect(document.activeElement).toBe(root.querySelector('#onboardingDisplayName'));
  });

  it('lists both missing items when neither the name nor a native language is set', () => {
    const fixture = TestBed.createComponent(ProfileOnboardingForm);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;

    comp.onLanguagesChange([]);
    comp.onSubmit(new Event('submit'));
    fixture.detectChanges();

    expect(root.textContent).toContain('Add a display name and a native language to continue.');
    expect(root.querySelector('#addLanguageInput')?.getAttribute('aria-invalid')).toBe('true');
    expect(root.querySelector('#addLanguageInput')?.getAttribute('aria-describedby')).toBe(
      'onboardingLanguagesHint',
    );
    expect(root.querySelector('#onboardingLanguagesSection')?.getAttribute('role')).toBe('group');
    expect(root.querySelector('#onboardingLanguagesSection')?.getAttribute('aria-labelledby')).toBe(
      'onboardingLanguagesTitle',
    );
    expect(document.activeElement).toBe(root.querySelector('#onboardingDisplayName'));
  });

  it('focuses the languages search when only the native language is missing', () => {
    const fixture = TestBed.createComponent(ProfileOnboardingForm);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;

    comp.model.set({ displayName: 'Nadia', countryCode: '', bio: '' });
    comp.onLanguagesChange([]);
    comp.onSubmit(new Event('submit'));
    fixture.detectChanges();

    expect(root.textContent).toContain('Add a native language to continue.');
    expect(document.activeElement).toBe(root.querySelector('#addLanguageInput'));
  });

  it('blocks a double submit, then allows a retry once the save finishes', () => {
    const fixture = TestBed.createComponent(ProfileOnboardingForm);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const savedSpy = vi.fn();
    comp.saved.subscribe(savedSpy);
    fillValidForm(comp);
    fixture.detectChanges();

    comp.onSubmit(new Event('submit'));
    comp.onSubmit(new Event('submit'));
    expect(savedSpy).toHaveBeenCalledTimes(1);

    // The parent reports the save finished: the guard clears and retry works.
    fixture.componentRef.setInput('saving', true);
    fixture.detectChanges();
    fixture.componentRef.setInput('saving', false);
    fixture.detectChanges();

    comp.onSubmit(new Event('submit'));
    expect(savedSpy).toHaveBeenCalledTimes(2);
  });

  it('preserves edits after a failed save and shows a retryable error', () => {
    const fixture = TestBed.createComponent(ProfileOnboardingForm);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const savedSpy = vi.fn();
    comp.saved.subscribe(savedSpy);
    fillValidForm(comp);
    fixture.detectChanges();

    comp.onSubmit(new Event('submit'));
    expect(savedSpy).toHaveBeenCalledTimes(1);

    // The parent reports a failed save.
    fixture.componentRef.setInput('saving', true);
    fixture.componentRef.setInput('saveError', "Couldn't create profile.");
    fixture.detectChanges();
    expect(root.querySelector('#createProfileBtn')?.textContent).toContain('Creating…');
    expect((root.querySelector('#onboardingDisplayName') as HTMLInputElement).readOnly).toBe(true);
    expect((root.querySelector('#onboardingBio') as HTMLTextAreaElement).readOnly).toBe(true);
    const countryControl =
      root.querySelector<HTMLInputElement>('#profileCountryInput') ??
      root.querySelector<HTMLButtonElement>('#profileCountryPickerBtn');
    expect(countryControl?.disabled).toBe(true);
    expect(root.querySelector('[role="status"]')?.getAttribute('aria-live')).toBe('polite');
    expect(root.querySelector('[role="status"]')?.getAttribute('aria-atomic')).toBe('true');
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Creating your profile');
    fixture.componentRef.setInput('saving', false);
    fixture.detectChanges();

    // Edits are untouched by the failure.
    expect(comp.model()).toEqual({ displayName: 'Nadia', countryCode: 'MA', bio: 'Hello!' });
    expect(comp.languageDrafts()).toEqual([
      { code: 'ar', role: 'NATIVE', isPrimaryNative: true, level: null },
      { code: 'en', role: 'LEARNING', isPrimaryNative: false, level: 'INTERMEDIATE' },
    ]);

    // The failure is announced and the primary action is available again.
    const alert = root.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Couldn't create profile.");
    expect(alert?.textContent).toContain('Your entries are still here');
    expect(comp.canSubmit()).toBe(true);
    expect(root.querySelector<HTMLButtonElement>('#createProfileBtn')?.disabled).toBe(false);
    expect(root.querySelector('#createProfileBtn')?.textContent).toContain('Try again');
  });

  it('shows live missing items, lets users click Submit while invalid to focus the first missing field, and updates status once valid', () => {
    const fixture = TestBed.createComponent(ProfileOnboardingForm);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const status = root.querySelector('#onboardingMissingStatus');
    const submitBtn = root.querySelector<HTMLButtonElement>('#createProfileBtn');

    expect(status?.textContent).toContain('Still needed: Display name');
    expect(submitBtn?.disabled).toBe(false);

    // Clicking Submit while invalid reveals validation feedback and focuses Display name.
    submitBtn?.click();
    fixture.detectChanges();
    fixture.detectChanges();

    expect(root.querySelector('#onboardingValidationAlert')?.textContent).toContain(
      'Add a display name to continue.',
    );
    expect(document.activeElement).toBe(root.querySelector('#onboardingDisplayName'));

    // Filling display name clears the missing summary live and removes the validation alert.
    comp.model.update((m) => ({ ...m, displayName: 'Nadia' }));
    fixture.detectChanges();
    expect(status?.textContent).toContain('Required details ready.');
    expect(root.querySelector('#onboardingValidationAlert')).toBeNull();
  });

  it('validates bio via reused ProfileAboutForm and focuses #onboardingBio when blank-only spaces are submitted', () => {
    const fixture = TestBed.createComponent(ProfileOnboardingForm);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const savedSpy = vi.fn();
    comp.saved.subscribe(savedSpy);

    comp.model.set({ displayName: 'Nadia', countryCode: 'MA', bio: '   ' });
    comp.onLanguagesChange([{ code: 'ar', role: 'NATIVE', isPrimaryNative: true, level: null }]);
    fixture.detectChanges();

    (root.querySelector('#createProfileBtn') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(savedSpy).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(root.querySelector('#onboardingBio'));
    expect(root.querySelector('#onboardingOptionalTitle')?.textContent).toContain('Optional details');

    const bioTextarea = root.querySelector('#onboardingBio') as HTMLTextAreaElement;
    bioTextarea.value = 'Practicing French daily.';
    bioTextarea.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    (root.querySelector('#createProfileBtn') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(savedSpy).toHaveBeenCalledOnce();
    const emitted = savedSpy.mock.calls[0]?.[0] as { input: { bio: string } } | undefined;
    expect(emitted?.input.bio).toBe('Practicing French daily.');
  });
});
