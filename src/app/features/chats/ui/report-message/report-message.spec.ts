import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_BOTTOM_SHEET_DATA, MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { ReportMessagePicker } from './report-message';

describe('ReportMessagePicker', () => {
  it.each(['dialog', 'sheet'] as const)(
    'submits an authorized backend report reason from the %s',
    (surface) => {
      const close = vi.fn();
      const data = { preview: 'A sample message' };
      TestBed.configureTestingModule({
        imports: [ReportMessagePicker],
        providers: [
          provideZonelessChangeDetection(),
          ...(surface === 'sheet'
            ? [
                { provide: MAT_BOTTOM_SHEET_DATA, useValue: data },
                { provide: MatBottomSheetRef, useValue: { dismiss: close } },
              ]
            : [
                { provide: MAT_DIALOG_DATA, useValue: data },
                { provide: MatDialogRef, useValue: { close } },
              ]),
        ],
      });
      const fixture = TestBed.createComponent(ReportMessagePicker);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const submit = host.querySelector<HTMLButtonElement>('button[type=submit]')!;
      expect(submit.disabled).toBe(true);
      host.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      expect(close).not.toHaveBeenCalled();
      const options = [...host.querySelectorAll<HTMLInputElement>('input[type=radio]')];
      expect(options.map((option) => option.value)).toEqual([
        'SPAM',
        'HARASSMENT',
        'UNSAFE_CONTENT',
        'OTHER',
      ]);
      options[2]?.click();
      fixture.detectChanges();
      expect(submit.disabled).toBe(false);
      host.querySelector<HTMLButtonElement>('button[type=button]')?.click();
      expect(close).toHaveBeenCalledExactlyOnceWith(undefined);
      host.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      expect(close).toHaveBeenLastCalledWith('UNSAFE_CONTENT');
    },
  );
});
