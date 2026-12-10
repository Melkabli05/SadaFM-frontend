import { BreakpointObserver } from '@angular/cdk/layout';
import { OverlayContainer } from '@angular/cdk/overlay';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DEFAULT_OPTIONS } from '@angular/material/dialog';
import { of } from 'rxjs';
import { POPULAR_LANGUAGE_CODES } from '../../../../core/utils/language-codes';
import type { ProfileLanguageRow } from '../../utils/profile-format.utils';
import { ProfileLanguagesSection } from './profile-languages-section';

describe('ProfileLanguagesSection', () => {
  const sampleRows: readonly ProfileLanguageRow[] = [
    {
      code: 'ar',
      displayName: 'Arabic',
      nativeName: 'العربية',
      role: 'NATIVE',
      isPrimaryNative: true,
      level: null,
    },
    {
      code: 'en',
      displayName: 'English',
      nativeName: null,
      role: 'LEARNING',
      isPrimaryNative: false,
      level: 'INTERMEDIATE',
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfileLanguagesSection],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: MAT_DIALOG_DEFAULT_OPTIONS,
          useValue: { enterAnimationDuration: '0ms', exitAnimationDuration: '0ms' },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.inject(OverlayContainer).ngOnDestroy();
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
    expect(host.querySelector('.pls-view-glyph')?.textContent?.trim()).toBe('ع');
    expect(host.querySelector('.pls-flag')).toBeNull();
    expect(host.textContent).toContain('I speak');
    expect(host.textContent).toContain("I'm learning");
    expect(host.querySelector('[data-lang-code="ar"]')?.classList.contains('is-native')).toBe(true);
    expect(host.querySelector('[data-lang-code="en"]')?.classList.contains('is-learning')).toBe(
      true,
    );
    expect(host.querySelector('[data-lang-code="en"]')?.textContent).toContain('Intermediate');
    expect(host.querySelector('.pls-list.is-view-mode')).toBeTruthy();

    fixture.componentRef.setInput('editing', true);
    fixture.detectChanges();
    expect(host.querySelector('#addLanguageRow')).toBeTruthy();
    expect(host.querySelector('.pls-list.is-view-mode')).toBeNull();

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

  it('orders popular languages first, excludes already-added languages, and matches aliases', async () => {
    const fixture = TestBed.createComponent(ProfileLanguagesSection);
    fixture.componentRef.setInput('rows', sampleRows);
    fixture.componentRef.setInput('editing', true);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const browsePart = comp.partition();
    expect(browsePart.mode).toBe('browse');
    expect(browsePart.popular.map((l) => l.value)).toEqual(
      POPULAR_LANGUAGE_CODES.filter((code) => code !== 'ar' && code !== 'en'),
    );
    expect(browsePart.rest.some((l) => l.value === 'zu')).toBe(true);

    const input = fixture.nativeElement.querySelector('#addLanguageInput') as HTMLInputElement;
    input.value = 'mandarin';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(comp.partition().results[0]?.value).toBe('zh');

    input.value = 'espanol';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(comp.partition().results[0]?.value).toBe('es');

    const clearBtn = fixture.nativeElement.querySelector(
      '#clearAddLanguageBtn',
    ) as HTMLButtonElement;
    expect(clearBtn).toBeTruthy();
    clearBtn.click();
    fixture.detectChanges();
    expect(comp.addQuery()).toBe('');

    const browseBtn = fixture.nativeElement.querySelector(
      '#browseLanguagesBtn',
    ) as HTMLButtonElement;
    browseBtn.click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 30));

    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const koOption = overlay.querySelector('button[data-picker-value="ko"]') as HTMLButtonElement;
    expect(koOption).toBeTruthy();
    expect(overlay.querySelector('.spd-flag')).toBeNull();
    koOption.click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 50));
    fixture.detectChanges();

    expect(comp.draftRows().map((r) => r.code)).toEqual(['ar', 'en', 'ko']);
  });

  it('uses country-style mobile picker button on narrow/coarse screens and adds native language in one selection', async () => {
    TestBed.overrideProvider(BreakpointObserver, {
      useValue: {
        observe: () => of({ matches: true, breakpoints: {} }),
        isMatched: () => true,
      },
    });

    const fixture = TestBed.createComponent(ProfileLanguagesSection);
    fixture.componentRef.setInput('rows', []);
    fixture.componentRef.setInput('editing', true);
    fixture.componentRef.setInput('suggestBrowserLanguage', false);
    fixture.componentRef.setInput('primaryNativeRequired', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const pickerBtn = host.querySelector('#addLanguagePickerBtn') as HTMLButtonElement;
    expect(pickerBtn).toBeTruthy();
    expect(pickerBtn.textContent).toContain('Choose my native language');
    expect(host.querySelector('#addLanguageInput')).toBeNull();

    pickerBtn.click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 30));

    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const arOption = overlay.querySelector('button[data-picker-value="ar"]') as HTMLButtonElement;
    expect(arOption).toBeTruthy();
    arOption.click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 50));
    fixture.detectChanges();

    expect(fixture.componentInstance.draftRows()).toEqual([
      { code: 'ar', role: 'NATIVE', isPrimaryNative: true, level: null },
    ]);
    expect(host.querySelector('#addLanguagePickerBtn')?.textContent).toContain('Choose a language');
  });
});
