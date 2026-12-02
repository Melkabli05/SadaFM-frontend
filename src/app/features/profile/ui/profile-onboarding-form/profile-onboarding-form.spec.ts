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

  it('requires display name and primary native language, accepts optional blank username, and validates image signatures', () => {
    const fixture = TestBed.createComponent(ProfileOnboardingForm);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const savedSpy = vi.fn();
    comp.saved.subscribe(savedSpy);

    expect(comp.canSubmit()).toBe(false);
    expect(comp.hasPrimaryNative()).toBe(true);

    comp.model.set({
      displayName: 'Nadia',
      username: '',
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
        username: '',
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
});
