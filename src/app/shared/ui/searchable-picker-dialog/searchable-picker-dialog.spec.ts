import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { indexPickerOptions } from '../../../core/utils/picker-search.utils';
import { SearchablePickerDialog } from './searchable-picker-dialog';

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
    expect(root.querySelector('[role="listbox"] [role="option"]')?.textContent).toContain('English');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(root.querySelector('[role="option"]'));
  });
});
