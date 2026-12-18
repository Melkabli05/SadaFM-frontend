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
  it('keeps recents separate and starts a quick search without playing an animated thumbnail', () => {
    const fixture = TestBed.configureTestingModule({ imports: [GifPickerMenu] }).createComponent(
      GifPickerMenu,
    );
    const gif = {
      id: '1',
      title: 'Wave',
      url: 'https://static.klipy.com/full.gif',
      previewUrl: 'https://static.klipy.com/preview.gif',
    };
    const fresh = {
      ...gif,
      id: '2',
      title: 'Laugh',
      stillUrl: 'https://static.klipy.com/laugh.jpg',
    };
    fixture.componentRef.setInput('recent', [gif]);
    fixture.componentRef.setInput('results', [gif, fresh]);
    const search = vi.fn();
    fixture.componentInstance.queryChange.subscribe(search);
    fixture.detectChanges();
    fixture.componentInstance.open();
    fixture.detectChanges();
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.querySelector('.gif-recents [aria-label="Wave"]')).not.toBeNull();
    expect(dialog.querySelectorAll('[aria-label="Wave"]')).toHaveLength(1);
    expect(dialog.querySelectorAll('img')).toHaveLength(1);
    const quickSearch = dialog.querySelector<HTMLButtonElement>('.gif-shortcuts button')!;
    quickSearch.click();
    fixture.detectChanges();
    expect(search).toHaveBeenLastCalledWith('Laugh');
    expect(quickSearch.getAttribute('aria-pressed')).toBe('true');
    expect(dialog.querySelector('.gif-recents')).toBeNull();
    expect(dialog.querySelector('input')?.value).toBe('Laugh');
  });
});
