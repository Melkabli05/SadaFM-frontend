import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { AvatarCropDialog } from './avatar-crop-dialog';

describe('AvatarCropDialog keyboard nudging', () => {
  it('exposes a focusable stage and nudges the crop with arrow keys', async () => {
    await TestBed.configureTestingModule({
      imports: [AvatarCropDialog],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: { file: new File(['x'], 'photo.jpg', { type: 'image/jpeg' }) },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(AvatarCropDialog);
    fixture.detectChanges();
    const stage = fixture.nativeElement.querySelector('.crop-stage') as HTMLElement;
    expect(stage.tabIndex).toBe(0);
    expect(stage.getAttribute('aria-label')).toBe('Photo position');
    expect(fixture.nativeElement.textContent).toContain('arrow keys');

    const dialog = fixture.componentInstance as unknown as {
      sourceImage: unknown;
      offsetX: number;
      offsetY: number;
      redraw: () => void;
    };
    dialog.sourceImage = { naturalWidth: 512, naturalHeight: 256 };
    dialog.redraw = vi.fn();
    fixture.componentInstance.zoom.set(2);

    stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(dialog.offsetX).toBe(6);
    stage.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', shiftKey: true, bubbles: true }),
    );
    expect(dialog.offsetY).toBe(24);
    stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(dialog.offsetX).toBe(0);
    expect(dialog.offsetY).toBe(0);
  });
});
