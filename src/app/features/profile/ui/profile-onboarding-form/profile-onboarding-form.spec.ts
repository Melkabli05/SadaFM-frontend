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
    comp.selectedGender.set('FEMALE');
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

  it('requires display name and manual native language choice, omits username, and validates image signatures', () => {
    const fixture = TestBed.createComponent(ProfileOnboardingForm);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const savedSpy = vi.fn();
    comp.saved.subscribe(savedSpy);

    expect(comp.canSubmit()).toBe(false);
    expect(comp.hasPrimaryNative()).toBe(false);

    comp.model.set({
      displayName: 'Nadia',
      countryCode: 'MA',
      bio: 'Hello!',
    });
    comp.selectedGender.set('FEMALE');
    fixture.detectChanges();
    expect(comp.canSubmit()).toBe(false);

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
        gender: 'FEMALE',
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

  it('orders sections Photo -> Display name -> Bio -> Languages -> Country without Still needed clutter', () => {
    const fixture = TestBed.createComponent(ProfileOnboardingForm);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('#onboardingMissingStatus')).toBeNull();
    expect(root.textContent).not.toContain('Still needed');

    const idsInOrder = Array.from(
      root.querySelectorAll(
        '#onboardingPhotoSection, #onboardingIdentitySection, #onboardingBioSection, #onboardingLanguagesSection, #onboardingCountrySection',
      ),
    ).map((el) => el.id);

    expect(idsInOrder).toEqual([
      'onboardingPhotoSection',
      'onboardingIdentitySection',
      'onboardingBioSection',
      'onboardingLanguagesSection',
      'onboardingCountrySection',
    ]);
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

    expect(root.textContent).not.toContain('Add a display name to continue.');
    expect(root.querySelector('.mat-form-field-invalid')).toBeNull();
    expect(document.activeElement).not.toBe(root.querySelector('#onboardingDisplayName'));
    expect(root.querySelector('#onboardingDisplayName')?.getAttribute('aria-required')).toBe(
      'true',
    );
    expect(
      root.querySelector('#onboardingIdentitySection .mat-mdc-form-field-required-marker'),
    ).not.toBeNull();

    comp.onSubmit(new Event('submit'));
    fixture.detectChanges();
    fixture.detectChanges();

    expect(root.textContent).toContain('Add a display name to continue.');
    expect(root.textContent).toContain(
      'Please add your display name and your gender and your native language to continue.',
    );
    expect(root.querySelector('.mat-form-field-invalid')).not.toBeNull();
    expect(document.activeElement).toBe(root.querySelector('#onboardingDisplayName'));
  });

  it('links language field validation attributes when native language is missing on submit', () => {
    const fixture = TestBed.createComponent(ProfileOnboardingForm);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;

    comp.onSubmit(new Event('submit'));
    fixture.detectChanges();

    const langControl = root.querySelector('#addLanguagePickerBtn, #addLanguageInput');
    expect(langControl?.getAttribute('aria-invalid')).toBe('true');
    expect(langControl?.getAttribute('aria-describedby')).toBe('onboardingLanguagesHint');
    expect(root.querySelector('#onboardingLanguagesSection')?.getAttribute('role')).toBe('group');
    expect(root.querySelector('#onboardingLanguagesSection')?.getAttribute('aria-labelledby')).toBe(
      'onboardingLanguagesTitle',
    );
  });

  it('focuses the language control when only the native language is missing', () => {
    const fixture = TestBed.createComponent(ProfileOnboardingForm);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;

    comp.model.set({ displayName: 'Nadia', countryCode: '', bio: '' });
    comp.selectedGender.set('FEMALE');
    comp.onSubmit(new Event('submit'));
    fixture.detectChanges();

    expect(root.textContent).toContain('Please add your native language to continue.');
    expect(document.activeElement).toBe(
      root.querySelector('#addLanguagePickerBtn, #addLanguageInput'),
    );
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

    fixture.componentRef.setInput('saving', true);
    fixture.componentRef.setInput('saveError', "Couldn't create profile.");
    fixture.detectChanges();
    expect(root.querySelector('#createProfileBtn')?.textContent).toContain('Saving…');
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

    expect(comp.model()).toEqual({ displayName: 'Nadia', countryCode: 'MA', bio: 'Hello!' });
    expect(comp.languageDrafts()).toEqual([
      { code: 'ar', role: 'NATIVE', isPrimaryNative: true, level: null },
      { code: 'en', role: 'LEARNING', isPrimaryNative: false, level: 'INTERMEDIATE' },
    ]);

    const alert = root.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Couldn't create profile.");
    expect(alert?.textContent).toContain('Your details are still here');
    expect(comp.canSubmit()).toBe(true);
    expect(root.querySelector<HTMLButtonElement>('#createProfileBtn')?.disabled).toBe(false);
    expect(root.querySelector('#createProfileBtn')?.textContent).toContain('Try again');
  });

  it('lets users click Submit while invalid, reveals validation feedback, and clears it live when completed', () => {
    const fixture = TestBed.createComponent(ProfileOnboardingForm);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const submitBtn = root.querySelector<HTMLButtonElement>('#createProfileBtn');

    expect(submitBtn?.disabled).toBe(false);

    submitBtn?.click();
    fixture.detectChanges();
    fixture.detectChanges();

    expect(root.querySelector('#onboardingValidationAlert')?.textContent).toContain(
      'Please add your display name and your gender and your native language to continue.',
    );
    expect(document.activeElement).toBe(root.querySelector('#onboardingDisplayName'));

    comp.model.update((m) => ({ ...m, displayName: 'Nadia' }));
    comp.selectedGender.set('FEMALE');
    comp.onLanguagesChange([{ code: 'ar', role: 'NATIVE', isPrimaryNative: true, level: null }]);
    fixture.detectChanges();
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
    comp.selectedGender.set('FEMALE');
    comp.onLanguagesChange([{ code: 'ar', role: 'NATIVE', isPrimaryNative: true, level: null }]);
    fixture.detectChanges();

    (root.querySelector('#createProfileBtn') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(savedSpy).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(root.querySelector('#onboardingBio'));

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
