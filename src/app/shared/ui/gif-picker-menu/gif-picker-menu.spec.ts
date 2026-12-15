import { BreakpointObserver } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GifPickerMenu } from './gif-picker-menu';

describe('GifPickerMenu', () => {
  afterEach(() => TestBed.resetTestingModule());

  it.each([true, false])('opens the accessible picker and selects a GIF (sheet=%s)', (sheet) => {
    TestBed.configureTestingModule({
      imports: [GifPickerMenu],
      providers: [
        {
          provide: BreakpointObserver,
          useValue: {
            isMatched: () => sheet,
            observe: () => of({ matches: true }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(GifPickerMenu);
    const gif = {
      id: '18',
      providerId: 'wave',
      previewUrl: 'https://static.klipy.com/wave.gif',
      stillUrl: 'https://static.klipy.com/wave.jpg',
      url: 'https://static.klipy.com/wave.gif',
      title: 'Wave',
    };
    fixture.componentRef.setInput('results', [
      gif,
      { ...gif, id: '19', title: 'Smile', stillUrl: undefined },
    ]);
    const select = vi.fn();
    fixture.componentInstance.selectGif.subscribe(select);
    fixture.detectChanges();

    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.getAttribute('aria-label')).toBe('Choose a GIF');
    expect(dialog?.querySelector('.gif-picker')?.classList.contains('is-sheet')).toBe(sheet);
    const tile = dialog?.querySelector<HTMLButtonElement>('[aria-label="Wave"]');
    expect(tile?.querySelector('img')?.src).toBe(gif.stillUrl);
    expect(dialog?.querySelector('[aria-label="Smile"] img')).toBeNull();
    tile?.click();
    expect(select).toHaveBeenCalledWith(gif);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
