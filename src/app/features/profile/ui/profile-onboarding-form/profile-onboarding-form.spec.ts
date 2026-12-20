import { By } from '@angular/platform-browser';
import { ProfileDetailsForm } from '../profile-details-form/profile-details-form';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { isValidImageSignature } from '../../utils/avatar-file.utils';
import { ProfileOnboardingForm } from './profile-onboarding-form';

describe('ProfileOnboardingForm', () => {
  const native = { code: 'ar', role: 'NATIVE', isPrimaryNative: true, level: null } as const;
  const learning = {
    code: 'fr',
    role: 'LEARNING',
    isPrimaryNative: false,
    level: 'INTERMEDIATE',
  } as const;

  function setup() {
    const fixture = TestBed.createComponent(ProfileOnboardingForm);
    fixture.detectChanges();
    const form = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const submit = () => {
      root.querySelector<HTMLButtonElement>('#createProfileBtn')!.click();
      fixture.detectChanges();
    };
    const validIdentity = () => {
      form.model.set({ displayName: 'Amina' });
      form.selectedGender.set('FEMALE');
      fixture.detectChanges();
    };
    return { fixture, form, root, submit, validIdentity };
  }

  it('starts neutral, prefills display name, and never preselects gender or native language', () => {
    const { fixture, form, root } = setup();
    fixture.componentRef.setInput('initialDisplayName', 'Amina');
    fixture.detectChanges();
    expect(form.model().displayName).toBe('Amina');
    expect(form.selectedGender()).toBeNull();
    expect(form.hasPrimaryNative()).toBe(false);
    expect(root.querySelector('h1')?.textContent).toContain('About you');
    expect(root.querySelector('#onboardingProgress')?.textContent).toContain('Step 1 of 3');
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.querySelector('#onboardingBio')).not.toBeNull();
    expect(root.querySelector('app-profile-country-field')).not.toBeNull();
    expect(form.countryCode()).toBe('');
  });

  it('focuses the first invalid identity field and does not proceed', () => {
    const { form, root, submit, fixture } = setup();
    submit();
    expect(document.activeElement).toBe(root.querySelector('#onboardingDisplayName'));
    expect(root.textContent).toContain('Add a display name to continue.');
    expect(form.step()).toBe(1);

    form.model.set({ displayName: 'Amina' });
    fixture.detectChanges();
    submit();
    expect(document.activeElement).toBe(root.querySelector('#onboardingGenderMale button'));
    expect(form.step()).toBe(1);
  });

  it('moves focus to the next heading, then guides missing-native submission to the picker', async () => {
    const { form, root, submit, fixture, validIdentity } = setup();
    const saved = vi.fn();
    form.saved.subscribe(saved);
    validIdentity();
    submit();
    await fixture.whenStable();
    expect(document.activeElement).toBe(root.querySelector('h1'));
    expect(root.querySelector('h1')?.textContent).toContain('Your languages');
    expect(root.querySelector('#onboardingProgress')?.textContent).toContain('Step 2 of 3');
    expect(root.querySelector('.pof-progress-track span:nth-child(1).is-complete')).toBeTruthy();
    expect(root.querySelector('.pof-progress-track span:nth-child(2).is-current')).toBeTruthy();
    expect(
      root.querySelector('.pof-progress-track span:nth-child(3)[class]')?.className,
    ).toBeFalsy();
    expect(saved).not.toHaveBeenCalled();
    expect(root.querySelector('#onboardingLanguagesHint')).toBeNull();
    submit();
    expect(root.querySelector('#onboardingLanguagesHint')?.textContent).toContain(
      'Choose your native language.',
    );
    expect(document.activeElement).toBe(root.querySelector('#addLanguagePickerBtn'));
    expect(root.querySelector('#addLanguagePickerBtn')?.getAttribute('aria-describedby')).toBe(
      'onboardingLanguagesHint',
    );
  });

  it('retains inputs when going back and makes learning language and photo optional', () => {
    const { form, root, submit, fixture, validIdentity } = setup();
    const saved = vi.fn();
    form.saved.subscribe(saved);
    validIdentity();
    submit();
    form.onLanguagesChange([native]);
    root.querySelector<HTMLButtonElement>('#onboardingBackBtn')!.click();
    fixture.detectChanges();
    expect(form.step()).toBe(1);
    expect(form.model().displayName).toBe('Amina');
    expect(form.selectedGender()).toBe('FEMALE');
    // Selected gender carries a check cue, not color alone.
    expect(root.querySelector('#onboardingGenderFemale .pof-gender-check')).toBeTruthy();
    expect(root.querySelector('#onboardingGenderMale .pof-gender-check')).toBeNull();
    submit();
    expect(form.hasPrimaryNative()).toBe(true);
    submit();
    expect(form.step()).toBe(3);
    root.querySelector<HTMLButtonElement>('#onboardingSkipBtn')!.click();
    expect(saved).toHaveBeenCalledExactlyOnceWith({
      input: {
        displayName: 'Amina',
        gender: 'FEMALE',
        nativeLanguage: 'ar',
        learningLanguage: null,
        countryCode: null,
        bio: '',
      },
      avatarBlob: null,
    });
  });

  it('saves optional learning languages, prevents double submits, and retains inputs after network failure', () => {
    const { form, root, submit, fixture, validIdentity } = setup();
    const saved = vi.fn();
    form.saved.subscribe(saved);
    validIdentity();
    submit();
    form.onLanguagesChange([native, learning]);
    submit();
    submit();
    submit();
    expect(saved).toHaveBeenCalledTimes(1);
    expect(saved.mock.calls[0]?.[0]?.input.learningLanguages).toEqual([
      { languageCode: 'fr', proficiencyLevel: 'INTERMEDIATE' },
    ]);
    fixture.componentRef.setInput('saving', true);
    fixture.detectChanges();
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Creating your profile');
    fixture.componentRef.setInput('saveError', "Couldn't save your profile.");
    fixture.componentRef.setInput('saving', false);
    fixture.detectChanges();
    expect(root.querySelector('#onboardingSaveAlert')?.textContent).toContain(
      'Your details are still here',
    );
    expect(form.languageDrafts()).toEqual([native, learning]);
    submit();
    expect(saved).toHaveBeenCalledTimes(2);
  });

  it('persists supported details and preserves them across Back and Continue', async () => {
    const { form, root, submit, fixture, validIdentity } = setup();
    const saved = vi.fn();
    form.saved.subscribe(saved);
    validIdentity();
    form.changeCountry('MA');
    const bio = root.querySelector<HTMLTextAreaElement>('#onboardingBio')!;
    bio.value = 'I enjoy talking about food.';
    bio.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    submit();
    form.onLanguagesChange([native, learning]);
    submit();
    await fixture.whenStable();
    expect(document.activeElement).toBe(root.querySelector('h1'));
    expect(root.querySelector('h1')?.textContent).toContain('Make it yours');
    const details = fixture.debugElement.query(By.directive(ProfileDetailsForm))
      .componentInstance as ProfileDetailsForm;
    root.querySelector<HTMLButtonElement>('[data-interest="COOKING"]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('[data-interest="COOKING"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    details.toggleObjective('CONFIDENCE_SPEAKING');
    // Even a prefilled schedule must not be sent by signup.
    details.selectPreset('WEEKENDS');
    form.back();
    fixture.detectChanges();
    submit();
    expect(details.interests()).toEqual(['COOKING']);
    submit();
    expect(saved).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        input: expect.objectContaining({
          countryCode: 'MA',
          bio: 'I enjoy talking about food.',
          interests: ['COOKING'],
          learningObjectives: ['CONFIDENCE_SPEAKING'],
        }),
      }),
    );
    expect(saved.mock.calls[0]?.[0]?.input.availability).toBeUndefined();
    expect(saved.mock.calls[0]?.[0]?.input.timezone).toBeUndefined();
  });

  it('does not include conversation preferences on explicit skip', () => {
    const { form, root, submit, fixture, validIdentity } = setup();
    const saved = vi.fn();
    form.saved.subscribe(saved);
    validIdentity();
    form.changeCountry('MA');
    submit();
    form.onLanguagesChange([native]);
    submit();
    const details = fixture.debugElement.query(By.directive(ProfileDetailsForm))
      .componentInstance as ProfileDetailsForm;
    details.toggleInterest('SCIENCE');
    details.toggleObjective('WORK');
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('#onboardingSkipBtn')!.click();
    expect(saved.mock.calls[0]?.[0]?.input.countryCode).toBe('MA');
    expect(saved.mock.calls[0]?.[0]?.input.interests).toBeUndefined();
    expect(saved.mock.calls[0]?.[0]?.input.learningObjectives).toBeUndefined();
    expect(saved.mock.calls[0]?.[0]?.input.availability).toBeUndefined();
  });

  it('returns to About you when the server rejects a display name', async () => {
    const { form, root, submit, fixture, validIdentity } = setup();
    validIdentity();
    submit();
    fixture.componentRef.setInput('serverErrors', { displayName: 'Choose another display name.' });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(form.step()).toBe(1);
    expect(root.textContent).toContain('Choose another display name.');
    expect(document.activeElement).toBe(root.querySelector('#onboardingDisplayName'));
  });

  it('reuses image signature validation and emits sign out', () => {
    const { form, root } = setup();
    const logout = vi.fn();
    form.signOut.subscribe(logout);
    root.querySelector<HTMLButtonElement>('.pof-signout-btn button')!.click();
    expect(logout).toHaveBeenCalledOnce();
    expect(isValidImageSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg')).toBe(
      true,
    );
    expect(isValidImageSignature(new Uint8Array([0, 0, 0, 0]), 'image/jpeg')).toBe(false);
  });
});
