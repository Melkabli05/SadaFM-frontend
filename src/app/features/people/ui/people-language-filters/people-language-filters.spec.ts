import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogState } from '@angular/material/dialog';
import { vi } from 'vitest';
import { PeopleLanguageFilters, type PeopleLanguageFiltersData } from './people-language-filters';

describe('PeopleLanguageFilters', () => {
  const data: PeopleLanguageFiltersData = {
    value: { spoken: 'en', learning: null },
    spokenOptions: [
      { code: 'en', label: 'English' },
      { code: 'ar', label: 'Arabic' },
    ],
    learningOptions: [{ code: 'fr', label: 'French' }],
  };
  const close = vi.fn();

  function setup() {
    close.mockReset();
    TestBed.configureTestingModule({
      imports: [PeopleLanguageFilters],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close, getState: () => MatDialogState.CLOSING } },
      ],
    });
    const fixture = TestBed.createComponent(PeopleLanguageFilters);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('hydrates the choices and applies both language roles together', () => {
    const { fixture, el } = setup();
    const spoken = el.querySelectorAll<HTMLInputElement>('input[name="spoken"]');
    const learning = el.querySelectorAll<HTMLInputElement>('input[name="learning"]');
    expect(spoken[1]?.checked).toBe(true);
    expect(learning[0]?.checked).toBe(true);
    spoken[2]?.click();
    learning[1]?.click();
    fixture.detectChanges();
    expect(close).not.toHaveBeenCalled();
    el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(close).toHaveBeenCalledExactlyOnceWith({ spoken: 'ar', learning: 'fr' });
  });

  it('resets the draft without applying, and close returns no change', () => {
    const { fixture, el } = setup();
    Array.from(el.querySelectorAll('button'))
      .find((button) => button.textContent.trim() === 'Reset')!
      .click();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('input[name="spoken"]')?.checked).toBe(true);
    expect(close).not.toHaveBeenCalled();
    el.querySelector<HTMLButtonElement>('app-dialog-header button')!.click();
    expect(close).toHaveBeenCalledExactlyOnceWith(undefined);
  });
});
