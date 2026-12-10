import { OverlayContainer } from '@angular/cdk/overlay';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import {
  MAT_DIALOG_DATA,
  MAT_DIALOG_DEFAULT_OPTIONS,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { vi } from 'vitest';
import { StartRoomDialog, type StartRoomDialogData } from './start-room-dialog';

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
          useValue: { enterAnimationDuration: '0ms', exitAnimationDuration: '0ms' },
        },
      ],
    });
  });

  afterEach(() => {
    TestBed.inject(OverlayContainer).ngOnDestroy();
  });

  it('submits trimmed room settings from the Material controls', async () => {
    const loader = TestbedHarnessEnvironment.loader(TestBed.createComponent(StartRoomDialog));
    await (
      await loader.getHarness(MatInputHarness.with({ selector: '#srTitleInput' }))
    ).setValue('  Evening Spanish  ');
    await (
      await loader.getHarness(MatButtonHarness.with({ selector: '#srMoreOptionsBtn' }))
    ).click();
    await (
      await loader.getHarness(MatInputHarness.with({ selector: '#srTopicInput' }))
    ).setValue('  Travel stories  ');
    const seats = await loader.getHarness(
      MatSelectHarness.with({ selector: '[aria-label="Stage seats (including you)"]' }),
    );
    await seats.clickOptions({ text: '4' });
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Open room' }))).click();

    expect(closeSpy).toHaveBeenCalledWith({
      title: 'Evening Spanish',
      topic: 'Travel stories',
      targetLanguage: 'es',
      nativeLanguage: 'en',
      maxStageSeats: 4,
    });
  });

  it('auto-updates title with language selection and swaps languages in one tap', async () => {
    const loader = TestbedHarnessEnvironment.loader(TestBed.createComponent(StartRoomDialog));
    const title = await loader.getHarness(MatInputHarness.with({ selector: '#srTitleInput' }));

    expect(await title.getValue()).toBe('Spanish practice');

    await (await loader.getHarness(MatButtonHarness.with({ selector: '#srSwapLangsBtn' }))).click();
    expect(await title.getValue()).toBe('English practice');

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Open room' }))).click();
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
            defaults: { title: 'Coffee & travel', targetLanguage: 'fr', nativeLanguage: 'en' },
          } satisfies StartRoomDialogData,
        },
      ],
    });

    const fixture = TestBed.createComponent(StartRoomDialog);
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const title = await loader.getHarness(MatInputHarness.with({ selector: '#srTitleInput' }));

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

    const firstOptions = Array.from(overlay.querySelectorAll('button[role="option"]')).map((el) =>
      el.getAttribute('data-picker-value'),
    );
    expect(firstOptions.slice(0, 4)).toEqual(['en', 'es', 'fr', 'ar']);

    const searchInput = overlay.querySelector('#pickerSearchInput') as HTMLInputElement;
    searchInput.value = 'nihongo';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const jpOption = overlay.querySelector('button[data-picker-value="ja"]') as HTMLButtonElement;
    expect(jpOption).toBeTruthy();
    jpOption.click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 50));
    fixture.detectChanges();

    const title = await loader.getHarness(MatInputHarness.with({ selector: '#srTitleInput' }));
    expect(await title.getValue()).toBe('Japanese practice');
    expect(fixture.nativeElement.querySelector('#srTargetLanguageBtn')?.textContent).toContain(
      'Japanese',
    );
  });

  it('shows which text field exceeds the limit and blocks submission', async () => {
    const loader = TestbedHarnessEnvironment.loader(TestBed.createComponent(StartRoomDialog));
    const title = await loader.getHarness(MatInputHarness.with({ selector: '#srTitleInput' }));
    const open = await loader.getHarness(MatButtonHarness.with({ text: 'Open room' }));

    await title.focus();
    await title.setValue('x'.repeat(81));
    await title.blur();
    expect(await open.isDisabled()).toBe(true);
    expect(
      await (
        await loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: 'Title' }))
      ).getTextErrors(),
    ).toContain('Max 80 characters.');

    await title.setValue('Practice');
    await (
      await loader.getHarness(MatButtonHarness.with({ selector: '#srMoreOptionsBtn' }))
    ).click();
    const topic = await loader.getHarness(MatInputHarness.with({ selector: '#srTopicInput' }));
    await topic.focus();
    await topic.setValue('x'.repeat(256));
    await topic.blur();
    expect(await open.isDisabled()).toBe(true);
    expect(
      await (
        await loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: 'Topic' }))
      ).getTextErrors(),
    ).toContain('Max 255 characters.');
    expect(closeSpy).not.toHaveBeenCalled();
  });

  it('defaults to 8 stage seats and preserves input with an inline error when submit fails', async () => {
    const submit = vi.fn().mockResolvedValueOnce("Can't reach SadaFM right now.");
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
    const title = await loader.getHarness(MatInputHarness.with({ selector: '#srTitleInput' }));
    expect(await title.getValue()).toBe('Japanese practice');
    await title.setValue('Tokyo Tea Chat');
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Open room' }))).click();
    fixture.detectChanges();

    expect(submit).toHaveBeenCalledWith({
      title: 'Tokyo Tea Chat',
      topic: 'Just chatting',
      targetLanguage: 'ja',
      nativeLanguage: 'fr',
      maxStageSeats: 8,
    });
    expect(closeSpy).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      "Can't reach SadaFM right now.",
    );
    expect(await title.getValue()).toBe('Tokyo Tea Chat');
  });
});
