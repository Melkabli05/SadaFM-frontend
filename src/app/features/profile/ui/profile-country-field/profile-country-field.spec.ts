import { OverlayContainer } from '@angular/cdk/overlay';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MAT_DIALOG_DEFAULT_OPTIONS } from '@angular/material/dialog';
import { vi } from 'vitest';
import { POPULAR_COUNTRY_CODES } from '../../../../core/utils/language-codes';
import { ProfileCountryField } from './profile-country-field';

describe('ProfileCountryField', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfileCountryField],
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

  it('orders popular countries before the alphabetical catalog in browse mode', () => {
    const fixture = TestBed.createComponent(ProfileCountryField);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const part = comp.partition();
    expect(part.mode).toBe('browse');
    expect(part.popular.slice(0, POPULAR_COUNTRY_CODES.length).map((c) => c.value)).toEqual([
      ...POPULAR_COUNTRY_CODES,
    ]);
    expect(part.popular[0]?.value).toBe('US');
    expect(part.rest.length).toBeGreaterThan(150);
    expect(part.rest.some((c) => c.value === 'ZW')).toBe(true);
  });

  it('matches aliases, diacritics, and native country names during search', () => {
    const fixture = TestBed.createComponent(ProfileCountryField);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const input = fixture.nativeElement.querySelector('#profileCountryInput') as HTMLInputElement;

    const search = (value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      return comp.partition();
    };

    expect(search('usa').results[0]?.value).toBe('US');
    expect(search('uk').results[0]?.value).toBe('GB');
    expect(search('turkiye').results[0]?.value).toBe('TR');
    expect(search('cote divoire').results[0]?.value).toBe('CI');
    expect(search('المغرب').results[0]?.value).toBe('MA');

    expect(search('xyznonexistent').results).toEqual([]);
    expect(comp.searchStatus()).toBe('No matching countries');
  });

  it('clears selection and opens the accessible searchable picker dialog on browse tap', async () => {
    const fixture = TestBed.createComponent(ProfileCountryField);
    const comp = fixture.componentInstance;
    comp.countryCode.set('MA');
    fixture.detectChanges();

    const clearBtn = fixture.nativeElement.querySelector('#clearCountryBtn') as HTMLButtonElement;
    expect(clearBtn).toBeTruthy();
    clearBtn.click();
    fixture.detectChanges();
    expect(comp.countryCode()).toBe('');

    const browseBtn = fixture.nativeElement.querySelector(
      '#browseCountriesBtn',
    ) as HTMLButtonElement;
    browseBtn.click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 30));

    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const pickerInput = overlay.querySelector('#pickerSearchInput') as HTMLInputElement;
    expect(pickerInput).toBeTruthy();

    pickerInput.value = 'nihon';
    pickerInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const jpOption = overlay.querySelector(
      'button[data-picker-value="JP"]',
    ) as HTMLButtonElement;
    expect(jpOption).toBeTruthy();
    jpOption.click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 50));
    fixture.detectChanges();

    expect(comp.countryCode()).toBe('JP');
  });

  it('commits unambiguous search match on Enter and omits region codes from lang attribute in picker', async () => {
    const fixture = TestBed.createComponent(ProfileCountryField);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const input = fixture.nativeElement.querySelector('#profileCountryInput') as HTMLInputElement;

    input.value = 'brasil';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    fixture.detectChanges();
    expect(comp.countryCode()).toBe('BR');

    const browseBtn = fixture.nativeElement.querySelector(
      '#browseCountriesBtn',
    ) as HTMLButtonElement;
    browseBtn.click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 30));

    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const maSub = overlay.querySelector(
      'button[data-picker-value="MA"] .spd-option-sub',
    ) as HTMLElement;
    expect(maSub).toBeTruthy();
    expect(maSub.getAttribute('dir')).toBe('rtl');
    expect(maSub.hasAttribute('lang')).toBe(false);
  });

  it('renders an accessible touch trigger that opens the mobile bottom-sheet picker', async () => {
    TestBed.resetTestingModule();
    const { BreakpointObserver } = await import('@angular/cdk/layout');
    const { of } = await import('rxjs');

    await TestBed.configureTestingModule({
      imports: [ProfileCountryField],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        {
          provide: MAT_DIALOG_DEFAULT_OPTIONS,
          useValue: { enterAnimationDuration: '0ms', exitAnimationDuration: '0ms' },
        },
        {
          provide: BreakpointObserver,
          useValue: {
            observe: () => of({ matches: true, breakpoints: {} }),
            isMatched: () => true,
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ProfileCountryField);
    const comp = fixture.componentInstance;
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#profileCountryInput')).toBeNull();
    const pickerBtn = fixture.nativeElement.querySelector(
      '#profileCountryPickerBtn',
    ) as HTMLButtonElement;
    expect(pickerBtn).toBeTruthy();
    expect(pickerBtn.getAttribute('aria-haspopup')).toBe('dialog');

    pickerBtn.click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 30));

    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const sheet = overlay.querySelector('mat-bottom-sheet-container[aria-label="Choose country"]');
    expect(sheet?.closest('.sada-searchable-picker-sheet')).toBeTruthy();
    expect(overlay.querySelector('mat-dialog-container')).toBeNull();
    expect(document.activeElement?.id).not.toBe('pickerSearchInput');

    sheet?.querySelector<HTMLButtonElement>('app-dialog-header button')?.click();
    fixture.detectChanges();
    await vi.waitFor(() => expect(overlay.querySelector('mat-bottom-sheet-container')).toBeNull());
    expect(document.activeElement).toBe(pickerBtn);

    pickerBtn.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const pickerInput = overlay.querySelector('#pickerSearchInput') as HTMLInputElement;
    pickerInput.value = 'الامارات';
    pickerInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const aeOption = overlay.querySelector(
      'button[data-picker-value="AE"]',
    ) as HTMLButtonElement;
    expect(aeOption).toBeTruthy();
    aeOption.click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 50));
    fixture.detectChanges();

    expect(comp.countryCode()).toBe('AE');

    const clearBtn = fixture.nativeElement.querySelector('#clearCountryBtn') as HTMLButtonElement;
    expect(clearBtn).toBeTruthy();
    clearBtn.click();
    fixture.detectChanges();
    expect(comp.countryCode()).toBe('');
  });
});

