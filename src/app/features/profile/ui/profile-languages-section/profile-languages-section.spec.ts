import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ProfileLanguageRow } from '../../utils/profile-format.utils';
import { ProfileLanguagesSection } from './profile-languages-section';

describe('ProfileLanguagesSection', () => {
  const sampleRows: readonly ProfileLanguageRow[] = [
    {
      code: 'ar',
      displayName: 'Arabic',
      nativeName: 'العربية',
      flagCountryCode: 'sa',
      role: 'NATIVE',
      isPrimaryNative: true,
      level: null,
    },
    {
      code: 'en',
      displayName: 'English',
      nativeName: null,
      flagCountryCode: 'gb',
      role: 'LEARNING',
      isPrimaryNative: false,
      level: 'INTERMEDIATE',
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfileLanguagesSection],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('supports unified view mode and inline add/edit/make-primary/remove/reset in edit mode', () => {
    const fixture = TestBed.createComponent(ProfileLanguagesSection);
    fixture.componentRef.setInput('rows', sampleRows);
    fixture.componentRef.setInput('editing', false);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#addLanguageRow')).toBeNull();
    expect(host.textContent).toContain('Arabic');
    expect(host.textContent).toContain('English');

    fixture.componentRef.setInput('editing', true);
    fixture.detectChanges();
    expect(host.querySelector('#addLanguageRow')).toBeTruthy();

    // Add Japanese as learning
    comp.onAddOptionSelected('ja');
    comp.addLevel.set('BEGINNER');
    comp.addSelectedLanguage();
    fixture.detectChanges();
    expect(comp.dirty()).toBe(true);
    expect(comp.canSave()).toBe(true);
    expect(comp.draftRows().map((r) => r.code)).toEqual(['ar', 'en', 'ja']);

    // Switch English to Native and make it primary
    comp.changeRowRole('en', 'NATIVE');
    comp.makePrimary('en');
    fixture.detectChanges();
    expect(comp.draftRows()[0]).toEqual({
      code: 'en',
      role: 'NATIVE',
      isPrimaryNative: true,
      level: null,
    });

    // Primary native cannot be removed
    comp.removeRow('en');
    expect(comp.draftRows().some((r) => r.code === 'en')).toBe(true);

    // Reset restores original rows
    comp.reset();
    fixture.detectChanges();
    expect(comp.dirty()).toBe(false);
    expect(comp.draftRows().map((r) => r.code)).toEqual(['ar', 'en']);

    // Selecting an option from autocomplete in UI mode auto-adds immediately
    comp.onAddOptionSelected('es', true);
    fixture.detectChanges();
    expect(comp.draftRows().map((r) => r.code)).toEqual(['ar', 'en', 'es']);
  });
});
