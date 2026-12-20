import { BreakpointObserver } from '@angular/cdk/layout';
import { OverlayContainer } from '@angular/cdk/overlay';
import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { indexPickerOptions } from '../../../core/utils/picker-search.utils';
import { openSearchablePicker, SearchablePickerDialog } from './searchable-picker-dialog';

@Component({ template: '<button type="button">Choose a language</button>' })
class PickerHost {
  private readonly dialog = inject(MatDialog);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly bottomSheet = inject(MatBottomSheet);

  open() {
    return firstValueFrom(
      openSearchablePicker(
        this.dialog,
        this.breakpoints,
        {
          title: 'Choose a language',
          options: indexPickerOptions([
            { value: 'en', label: 'English', searchTerms: [], popularRank: 1 },
            { value: 'fr', label: 'French', searchTerms: [] },
            { value: 'ar', label: 'Arabic', searchTerms: [] },
          ]),
          excludedValues: new Set(['ar']),
          selectedValue: 'fr',
          allowClear: true,
        },
        this.bottomSheet,
      ),
    );
  }
}

describe('SearchablePickerDialog', () => {
  it('keeps Clear search outside listbox semantics when no options match', () => {
    TestBed.configureTestingModule({
      imports: [SearchablePickerDialog],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            title: 'Choose a language',
            options: indexPickerOptions([{ value: 'en', label: 'English', searchTerms: [] }]),
          },
        },
        { provide: MatDialogRef, useValue: { close: () => undefined } },
      ],
    });
    const fixture = TestBed.createComponent(SearchablePickerDialog);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector<HTMLInputElement>('#pickerSearchInput')!;
    input.value = 'No matching language xyz';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(root.querySelector('[role="listbox"]')).toBeNull();

    const clear = root.querySelector<HTMLButtonElement>('#pickerEmptyState button')!;
    clear.click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(input);
    expect(root.querySelector('[role="listbox"] [role="option"]')?.textContent).toContain(
      'English',
    );

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(root.querySelector('[role="option"]'));
  });
  it.each([false, true])(
    'uses one roving option stop in a real picker overlay (mobile: %s)',
    async (mobile) => {
      TestBed.configureTestingModule({
        imports: [PickerHost],
        providers: [{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }],
      });
      vi.spyOn(TestBed.inject(BreakpointObserver), 'isMatched').mockReturnValue(mobile);
      const fixture = TestBed.createComponent(PickerHost);
      fixture.detectChanges();
      const trigger = (fixture.nativeElement as HTMLElement).querySelector('button')!;
      trigger.focus();
      const closed = fixture.componentInstance.open();
      await fixture.whenStable();

      const overlay = TestBed.inject(OverlayContainer).getContainerElement();
      expect(
        overlay.querySelector(mobile ? 'mat-bottom-sheet-container' : 'mat-dialog-container'),
      ).not.toBeNull();
      const input = overlay.querySelector<HTMLInputElement>('#pickerSearchInput')!;
      const renderedOptions = () =>
        Array.from(overlay.querySelectorAll<HTMLButtonElement>('button[role="option"]'));
      const tabStops = () =>
        renderedOptions()
          .filter((option) => option.tabIndex === 0)
          .map((option) => option.dataset['pickerValue']);
      const press = async (key: string) => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
        );
        await fixture.whenStable();
      };
      const search = async (value: string) => {
        input.focus();
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await fixture.whenStable();
        expect(document.activeElement).toBe(input);
      };

      expect(renderedOptions().map((option) => option.dataset['pickerValue'])).toEqual([
        '',
        'en',
        'fr',
      ]);
      expect(tabStops()).toEqual(['fr']);
      input.focus();
      await press('ArrowDown');
      expect(document.activeElement).toBe(renderedOptions()[2]);
      await press('Home');
      expect(tabStops()).toEqual(['']);
      await press('ArrowDown');
      expect(tabStops()).toEqual(['en']);
      await press('End');
      expect(tabStops()).toEqual(['fr']);
      await press('ArrowUp');
      expect(tabStops()).toEqual(['en']);
      await press('Home');
      await press('ArrowUp');
      expect(document.activeElement).toBe(input);
      expect(tabStops()).toEqual(['']);

      await search('English');
      expect(tabStops()).toEqual(['en']);
      await search('no matching language');
      expect(tabStops()).toEqual([]);
      await search('');
      expect(tabStops()).toEqual(['fr']);

      await press('ArrowDown');
      expect(document.activeElement).toBe(renderedOptions()[2]);
      renderedOptions()[2]!.click();
      await expect(closed).resolves.toBe('fr');
      await fixture.whenStable();
      expect(document.activeElement).toBe(trigger);
    },
  );
});
