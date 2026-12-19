import { BreakpointObserver } from '@angular/cdk/layout';
import { OverlayContainer } from '@angular/cdk/overlay';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MAT_DIALOG_DEFAULT_OPTIONS } from '@angular/material/dialog';
import { of } from 'rxjs';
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
    expect(host.querySelector('.pls-list')?.classList.contains('has-odd-count')).toBe(false);

    fixture.componentRef.setInput('editing', true);
    fixture.detectChanges();
    expect(host.querySelector('#addLanguageRow')).toBeTruthy();
    expect(host.querySelector('.pls-list.is-view-mode')).toBeNull();
    expect(host.querySelector('[data-lang-code="ar"].is-native .pls-glyph')).toBeTruthy();
    expect(host.querySelector('[data-lang-code="en"].is-learning .pls-glyph')).toBeTruthy();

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
    expect(host.querySelector('[data-lang-code="en"].is-native .pls-glyph')).toBeTruthy();
    expect(host.querySelector('[data-lang-code="en"].is-learning')).toBeNull();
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

    // Selecting an option in the compact picker auto-adds immediately
    comp.onAddOptionSelected('es', true);
    fixture.detectChanges();
    expect(comp.draftRows().map((r) => r.code)).toEqual(['ar', 'en', 'es']);
  });

  it('does not offer an additional spoken language during profile creation', () => {
    const fixture = TestBed.createComponent(ProfileLanguagesSection);
    fixture.componentRef.setInput('rows', sampleRows);
    fixture.componentRef.setInput('editing', true);
    fixture.componentRef.setInput('allowAdditionalNative', false);
    fixture.detectChanges();
    const comp = fixture.componentInstance;
    comp.onAddRoleChange('NATIVE');
    comp.onAddOptionSelected('fr', true);
    comp.changeRowRole('en', 'NATIVE');
    fixture.detectChanges();
    expect(comp.draftRows().filter(row => row.role === 'NATIVE').map(row => row.code)).toEqual(['ar']);
    expect(comp.draftRows().find(row => row.code === 'fr')?.role).toBe('LEARNING');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Change native language');
  });

  it('caps learning picks and role changes without blocking spoken languages or proficiency edits', () => {
    const fixture = TestBed.createComponent(ProfileLanguagesSection);
    fixture.componentRef.setInput('rows', sampleRows);
    fixture.componentRef.setInput('editing', true);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.onAddOptionSelected('fr', true);
    expect(component.learningCount()).toBe(2);
    component.onAddOptionSelected('de', true);
    expect(component.draftRows().find((row) => row.code === 'de')?.role).toBe('NATIVE');
    component.changeRowRole('de', 'LEARNING');
    component.changeRowLevel('fr', 'ADVANCED');
    expect(component.learningCount()).toBe(2);
    expect(component.draftRows().find((row) => row.code === 'fr')?.level).toBe('ADVANCED');

    component.removeRow('en');
    component.changeRowRole('de', 'LEARNING');
    expect(component.learningCount()).toBe(2);
    expect(component.draftRows().find((row) => row.code === 'de')?.role).toBe('LEARNING');
  });

  it('stops picking a third learning language in onboarding', () => {
    const fixture = TestBed.createComponent(ProfileLanguagesSection);
    fixture.componentRef.setInput('rows', sampleRows);
    fixture.componentRef.setInput('editing', true);
    fixture.componentRef.setInput('allowAdditionalNative', false);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.onAddOptionSelected('fr', true);
    component.onAddOptionSelected('de', true);
    fixture.detectChanges();
    expect(component.learningCount()).toBe(2);
    expect(component.draftRows().some((row) => row.code === 'de')).toBe(false);
    expect(fixture.nativeElement.querySelector('#addLanguagePickerBtn')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('You can learn up to two languages.');
  });

  it('includes the required native language state in the button name', () => {
    const fixture = TestBed.createComponent(ProfileLanguagesSection);
    fixture.componentRef.setInput('rows', []);
    fixture.componentRef.setInput('editing', true);
    fixture.componentRef.setInput('suggestBrowserLanguage', false);
    fixture.componentRef.setInput('primaryNativeRequired', true);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('#addLanguagePickerBtn') as HTMLButtonElement;
    expect(button.querySelector('.sr-only')?.textContent).toBe('Required');
    expect(button.hasAttribute('aria-label')).toBe(false);
    expect(button.hasAttribute('aria-required')).toBe(false);
  });

  it('uses the shared flagged picker on desktop and stages a selection before adding it', async () => {
    TestBed.overrideProvider(BreakpointObserver, {
      useValue: {
        observe: () => of({ matches: false, breakpoints: {} }),
        isMatched: () => false,
      },
    });

    const fixture = TestBed.createComponent(ProfileLanguagesSection);
    fixture.componentRef.setInput('rows', sampleRows);
    fixture.componentRef.setInput('editing', true);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const pickerBtn = fixture.nativeElement.querySelector(
      '#addLanguagePickerBtn',
    ) as HTMLButtonElement;
    expect(pickerBtn).toBeTruthy();
    pickerBtn.click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 30));

    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    expect(overlay.querySelector('mat-dialog-container')).toBeTruthy();
    const koOption = overlay.querySelector('button[data-picker-value="ko"]') as HTMLButtonElement;
    expect(koOption).toBeTruthy();
    expect(koOption.querySelector('.spd-flag')?.className).toContain('fi-');
    expect(koOption.querySelector('.spd-option-label')?.textContent?.trim()).toBeTruthy();
    expect(koOption.querySelector('.spd-option-sub')?.textContent?.trim()).toBeTruthy();
    koOption.click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 50));
    fixture.detectChanges();

    expect(comp.addCode()).toBe('ko');
    expect(comp.draftRows().map((r) => r.code)).toEqual(['ar', 'en']);
    expect(fixture.nativeElement.querySelector('#addLanguagePickerBtn')?.textContent).toContain(
      comp.selectedLanguageOption()?.label,
    );
    expect(
      fixture.nativeElement.querySelector('#addLanguagePickerBtn .lpt-flag')?.className,
    ).toContain('fi-');

    (fixture.nativeElement.querySelector('#addLanguageBtn') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(comp.draftRows().map((r) => r.code)).toEqual(['ar', 'en', 'ko']);
  });

  it('marks an odd language count so the native card can span both mobile columns', () => {
    const fixture = TestBed.createComponent(ProfileLanguagesSection);
    fixture.componentRef.setInput('rows', [
      ...sampleRows,
      {
        code: 'fr',
        displayName: 'French',
        nativeName: null,
        role: 'LEARNING',
        isPrimaryNative: false,
        level: 'BEGINNER',
      },
    ]);
    fixture.componentRef.setInput('editing', false);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.pls-list')?.classList.contains('has-odd-count')).toBe(true);
    expect(host.querySelector('.pls-list > :first-child')?.classList.contains('is-native')).toBe(
      true,
    );
  });

  it('uses the shared flagged picker on mobile and adds the first native language in one selection', async () => {
    TestBed.overrideProvider(MATERIAL_ANIMATIONS, { useValue: { animationsDisabled: true } });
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
    expect(pickerBtn.textContent).toContain('Choose your native language');

    pickerBtn.click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 30));

    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    expect(overlay.querySelector('.sada-searchable-picker-sheet mat-bottom-sheet-container')).toBeTruthy();
    const arOption = overlay.querySelector('button[data-picker-value="ar"]') as HTMLButtonElement;
    expect(arOption).toBeTruthy();
    expect(arOption.querySelector('.spd-flag')?.className).toContain('fi-');
    expect(arOption.querySelector('.spd-option-sub')?.getAttribute('dir')).toBe('rtl');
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
