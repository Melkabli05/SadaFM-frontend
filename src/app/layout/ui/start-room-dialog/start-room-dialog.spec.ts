import { OverlayContainer } from '@angular/cdk/overlay';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatBottomSheetRef } from '@angular/material/bottom-sheet';
import {
  MAT_DIALOG_DATA,
  MAT_DIALOG_DEFAULT_OPTIONS,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { vi } from 'vitest';
import { StartRoomDialog, type StartRoomDialogData } from './start-room-dialog';

function selectSeat(element: HTMLElement, seats: number): void {
  const select = element.querySelector<HTMLSelectElement>('#srSeatSelect')!;
  select.value = String(seats);
  select.dispatchEvent(new Event('change'));
}

describe('StartRoomDialog', () => {
  const closeSpy = vi.fn();

  beforeEach(() => {
    closeSpy.mockReset();
    TestBed.configureTestingModule({
      imports: [StartRoomDialog],
      providers: [
        { provide: MatDialogRef, useValue: { close: closeSpy } },
        {
          provide: MAT_DIALOG_DEFAULT_OPTIONS,
          useValue: {
            enterAnimationDuration: '0ms',
            exitAnimationDuration: '0ms',
          },
        },
      ],
    });
  });

  afterEach(() => {
    TestBed.inject(OverlayContainer).ngOnDestroy();
  });

  it('moves the mobile sheet only while the software keyboard reduces the viewport', () => {
    const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 });
    vi.stubGlobal('visualViewport', viewport);
    const height = vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
    TestBed.overrideProvider(MatBottomSheetRef, { useValue: { dismiss: vi.fn() } });
    const pane = document.createElement('div');
    pane.className = 'sada-room-creation-sheet';
    document.body.append(pane);
    try {
      const fixture = TestBed.createComponent(StartRoomDialog);
      pane.append(fixture.nativeElement);
      fixture.detectChanges();
      TestBed.tick();
      expect(pane.style.getPropertyValue('--sheet-keyboard-inset')).toBe('0px');

      viewport.height = 420;
      viewport.offsetTop = 20;
      viewport.dispatchEvent(new Event('resize'));
      expect(pane.style.getPropertyValue('--sheet-keyboard-inset')).toBe('360px');
      expect(pane.style.getPropertyValue('--sheet-visible-height')).toBe('420px');

      viewport.height = 800;
      viewport.offsetTop = 0;
      viewport.dispatchEvent(new Event('resize'));
      expect(pane.style.getPropertyValue('--sheet-keyboard-inset')).toBe('0px');
      fixture.destroy();
    } finally {
      pane.remove();
      height.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('submits trimmed room settings from the Material controls', async () => {
    const fixture = TestBed.createComponent(StartRoomDialog);
    const loader = TestbedHarnessEnvironment.loader(fixture);
    await (
      await loader.getHarness(
        MatInputHarness.with({ selector: '#srTitleInput' }),
      )
    ).setValue('  Evening Spanish  ');
    await (
      await loader.getHarness(
        MatButtonHarness.with({ selector: '#srMoreOptionsBtn' }),
      )
    ).click();
    await (
      await loader.getHarness(
        MatInputHarness.with({ selector: '#srTopicInput' }),
      )
    ).setValue('  Travel stories  ');
    selectSeat(fixture.nativeElement, 4);
    await (
      await loader.getHarness(
        MatButtonHarness.with({ selector: '#srOpenRoomBtn' }),
      )
    ).click();

    expect(closeSpy).toHaveBeenCalledWith({
      title: 'Evening Spanish',
      topic: 'Travel stories',
      targetLanguage: 'es',
      nativeLanguage: 'en',
      maxStageSeats: 4,
    });
  });

  it('auto-updates title with language selection and swaps languages in one tap', async () => {
    const loader = TestbedHarnessEnvironment.loader(
      TestBed.createComponent(StartRoomDialog),
    );
    const title = await loader.getHarness(
      MatInputHarness.with({ selector: '#srTitleInput' }),
    );

    expect(await title.getValue()).toBe('Spanish practice');

    await (
      await loader.getHarness(
        MatButtonHarness.with({ selector: '#srSwapLangsBtn' }),
      )
    ).click();
    expect(await title.getValue()).toBe('English practice');

    await (
      await loader.getHarness(
        MatButtonHarness.with({ selector: '#srOpenRoomBtn' }),
      )
    ).click();
    expect(closeSpy).toHaveBeenCalledWith({
      title: 'English practice',
      topic: 'Just chatting',
      targetLanguage: 'en',
      nativeLanguage: 'es',
      maxStageSeats: 8,
    });
  });

  it('keeps a saved title when the practice language changes', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [StartRoomDialog],
      providers: [
        { provide: MatDialogRef, useValue: { close: closeSpy } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            defaults: {
              title: 'Coffee & travel',
              targetLanguage: 'fr',
              nativeLanguage: 'en',
            },
          } satisfies StartRoomDialogData,
        },
      ],
    });

    const fixture = TestBed.createComponent(StartRoomDialog);
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const title = await loader.getHarness(
      MatInputHarness.with({ selector: '#srTitleInput' }),
    );

    expect(await title.getValue()).toBe('Coffee & travel');
    fixture.componentInstance.onTargetLanguageChange('ja');
    fixture.detectChanges();
    expect(await title.getValue()).toBe('Coffee & travel');
  });

  it('opens a popular-first searchable picker for room languages and searches aliases', async () => {
    const fixture = TestBed.createComponent(StartRoomDialog);
    fixture.detectChanges();
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const targetBtn = fixture.nativeElement.querySelector(
      '#srTargetLanguageBtn',
    ) as HTMLButtonElement;
    targetBtn.click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 30));

    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const popularHeading = overlay.querySelector('#spdPopularHeading');
    expect(popularHeading?.textContent?.trim()).toBe('Popular');

    const firstOptions = Array.from(
      overlay.querySelectorAll('button[role="option"]'),
    ).map((el) => el.getAttribute('data-picker-value'));
    expect(firstOptions.slice(0, 4)).toEqual(['en', 'es', 'fr', 'ar']);

    const searchInput = overlay.querySelector(
      '#pickerSearchInput',
    ) as HTMLInputElement;
    searchInput.value = 'nihongo';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const jpOption = overlay.querySelector(
      'button[data-picker-value="ja"]',
    ) as HTMLButtonElement;
    expect(jpOption).toBeTruthy();
    jpOption.click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 50));
    fixture.detectChanges();

    const title = await loader.getHarness(
      MatInputHarness.with({ selector: '#srTitleInput' }),
    );
    expect(await title.getValue()).toBe('Japanese practice');
    expect(
      fixture.nativeElement.querySelector('#srTargetLanguageBtn')?.textContent,
    ).toContain('Japanese');
  });

  it('shows which text field exceeds the limit and blocks submission', async () => {
    const loader = TestbedHarnessEnvironment.loader(
      TestBed.createComponent(StartRoomDialog),
    );
    const title = await loader.getHarness(
      MatInputHarness.with({ selector: '#srTitleInput' }),
    );
    const open = await loader.getHarness(
      MatButtonHarness.with({ selector: '#srOpenRoomBtn' }),
    );

    await title.focus();
    await title.setValue('x'.repeat(81));
    await title.blur();
    expect(await open.isDisabled()).toBe(true);
    expect(
      await (
        await loader.getHarness(
          MatFormFieldHarness.with({ floatingLabelText: 'Room title' }),
        )
      ).getTextErrors(),
    ).toContain('Max 80 characters.');

    await title.setValue('Practice');
    await (
      await loader.getHarness(
        MatButtonHarness.with({ selector: '#srMoreOptionsBtn' }),
      )
    ).click();
    const topic = await loader.getHarness(
      MatInputHarness.with({ selector: '#srTopicInput' }),
    );
    await topic.focus();
    await topic.setValue('x'.repeat(256));
    await topic.blur();
    expect(await open.isDisabled()).toBe(true);
    expect(
      await (
        await loader.getHarness(
          MatFormFieldHarness.with({ selector: '.sr-topic mat-form-field' }),
        )
      ).getTextErrors(),
    ).toContain('Max 255 characters.');
    expect(closeSpy).not.toHaveBeenCalled();
  });

  it('defaults to 8 stage seats and preserves input with an inline error when submit fails', async () => {
    const submit = vi
      .fn()
      .mockResolvedValueOnce("Can't reach SadaFM right now.");
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [StartRoomDialog],
      providers: [
        { provide: MatDialogRef, useValue: { close: closeSpy } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            defaults: { targetLanguage: 'ja', nativeLanguage: 'fr' },
            submit,
          } satisfies StartRoomDialogData,
        },
      ],
    });

    const fixture = TestBed.createComponent(StartRoomDialog);
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const title = await loader.getHarness(
      MatInputHarness.with({ selector: '#srTitleInput' }),
    );
    expect(await title.getValue()).toBe('Japanese practice');
    await title.setValue('Tokyo Tea Chat');
    await (
      await loader.getHarness(
        MatButtonHarness.with({ selector: '#srOpenRoomBtn' }),
      )
    ).click();
    fixture.detectChanges();

    expect(submit).toHaveBeenCalledWith({
      title: 'Tokyo Tea Chat',
      topic: 'Just chatting',
      targetLanguage: 'ja',
      nativeLanguage: 'fr',
      maxStageSeats: 8,
    });
    expect(closeSpy).not.toHaveBeenCalled();
    expect(
      fixture.nativeElement.querySelector('[role="alert"]')?.textContent,
    ).toContain("Can't reach SadaFM right now.");
    expect(await title.getValue()).toBe('Tokyo Tea Chat');
  });

  it('keeps all seat values available and clamps step controls', async () => {
    const fixture = TestBed.createComponent(StartRoomDialog);
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const expand = await loader.getHarness(
      MatButtonHarness.with({ selector: '#srMoreOptionsBtn' }),
    );
    await expand.click();
    const remove = await loader.getHarness(
      MatButtonHarness.with({ selector: '[aria-label="Remove a stage seat"]' }),
    );
    const add = await loader.getHarness(
      MatButtonHarness.with({ selector: '[aria-label="Add a stage seat"]' }),
    );
    for (let index = 0; index < 6; index++) await remove.click();
    expect(fixture.componentInstance.model().maxStageSeats).toBe(2);
    expect(await remove.isDisabled()).toBe(true);
    await (
      await loader.getHarness(
        MatButtonHarness.with({ selector: '[aria-label="12 stage seats"]' }),
      )
    ).click();
    expect(fixture.componentInstance.model().maxStageSeats).toBe(12);
    expect(await add.isDisabled()).toBe(true);
    const select = fixture.nativeElement.querySelector(
      '#srSeatSelect',
    ) as HTMLSelectElement;
    expect(Array.from(select.options, (option) => +option.value)).toEqual([
      2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
    selectSeat(fixture.nativeElement, 11);
    expect(fixture.componentInstance.model().maxStageSeats).toBe(11);
  });

  it('swaps role values without overwriting a manually edited title', async () => {
    const fixture = TestBed.createComponent(StartRoomDialog);
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const title = await loader.getHarness(
      MatInputHarness.with({ selector: '#srTitleInput' }),
    );
    await title.setValue('A better conversation');
    await (
      await loader.getHarness(
        MatButtonHarness.with({ selector: '#srSwapLangsBtn' }),
      )
    ).click();
    expect(await title.getValue()).toBe('A better conversation');
    const element = fixture.nativeElement as HTMLElement;
    expect(
      element.querySelector('#srTargetLanguageBtn.is-practice')?.textContent,
    ).toContain('English');
    expect(
      element.querySelector('#srNativeLanguageBtn.is-speaker')?.textContent,
    ).toContain('Spanish');
    expect(
      element
        .querySelector('#srTargetLanguageBtn .lpt-language-code')
        ?.textContent?.trim(),
    ).toBe('EN');
    expect(
      element
        .querySelector('#srNativeLanguageBtn .lpt-language-code')
        ?.textContent?.trim(),
    ).toBe('ES');
    expect(
      element
        .querySelector('.sr-language-summary')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim(),
    ).toBe('Practise English with Spanish speakers');
  });
});
