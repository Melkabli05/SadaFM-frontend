import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import type { RoomSessionRecap } from '../../models/live-room.model';
import { RoomRecapDialog, type RoomRecapDialogData } from './room-recap-dialog';

describe('RoomRecapDialog', () => {
  const baseRecap: RoomSessionRecap = {
    roomId: 'room-1',
    roomTitle: 'Morning Arabic Café',
    practiseLang: 'Arabic',
    startedAtMs: Date.now() - 125_000,
    durationSeconds: 125,
    correctionsReceived: [
      {
        id: 'corr-1',
        author: 'Salma',
        original: 'Ana yimshi',
        corrected: 'Ana bamshi',
        tip: 'Use b- prefix for present habitual.',
      },
      {
        id: 'saved-1',
        author: 'Tariq',
        original: '',
        corrected: 'Yalla bina!',
        savedManually: true,
      },
    ],
    personalNotes: [{ id: 'n-1', text: 'Practice sun letters', createdAtMs: Date.now() }],
    pollHighlights: [
      {
        id: 'p-1',
        question: 'Tea or coffee?',
        optionA: 'Mint tea',
        optionB: 'Turkish coffee',
        countA: 7,
        countB: 3,
        closed: true,
        myVote: 'A',
      },
    ],
    gameHighlights: [
      {
        id: 'g-1',
        type: 'QUIZ_ROUND',
        prompt: 'Capital of Morocco?',
        answer: 'Rabat',
      },
    ],
    storyLines: [{ id: 's-1', author: 'Laila', text: 'The café ran out of cardamom.' }],
    pollsVoted: 1,
    activitiesPlayed: 1,
    reactionsSent: 2,
    storyLinesAdded: 1,
  };

  let onCopySuccess: ReturnType<typeof vi.fn<() => void>>;
  let onCopyError: ReturnType<typeof vi.fn<() => void>>;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    onCopySuccess = vi.fn<() => void>();
    onCopyError = vi.fn<() => void>();
  });

  function createDialog(recap: RoomSessionRecap = baseRecap, isLive = false) {
    const data: RoomRecapDialogData = {
      recap,
      isLive,
      onCopySuccess,
      onCopyError,
    };
    TestBed.configureTestingModule({
      imports: [RoomRecapDialog],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(RoomRecapDialog);
    fixture.detectChanges();
    return fixture;
  }

  it('renders corrections, personal notes, closed poll results, games, and story chain highlights', () => {
    const fixture = createDialog();
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Session notes');
    expect(text).toContain('Morning Arabic Café · Arabic · 2 min');
    expect(text).toContain('Ana yimshi');
    expect(text).toContain('Ana bamshi');
    expect(text).toContain('Saved from Tariq');
    expect(text).toContain('Practice sun letters');
    expect(text).toContain('Tea or coffee?');
    expect(text).toContain('7 (70%)');
    expect(text).toContain('Capital of Morocco?');
    expect(text).toContain('Answer: Rabat');
    expect(text).toContain('The café ran out of cardamom.');
  });

  it('lets users add and delete quick personal notes right from the dialog', () => {
    const fixture = createDialog({
      ...baseRecap,
      correctionsReceived: [],
      personalNotes: [],
      pollHighlights: [],
      gameHighlights: [],
      storyLines: [],
      pollsVoted: 0,
      activitiesPlayed: 0,
      storyLinesAdded: 0,
    });

    expect(fixture.nativeElement.textContent).toContain('Corrections shared with you');

    const input = fixture.nativeElement.querySelector('#recapQuickNoteInput') as HTMLInputElement;
    input.value = 'Shukran jazilan';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form.recap-quick-note') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Shukran jazilan');
    expect(fixture.nativeElement.textContent).not.toContain('Corrections shared with you');

    const deleteBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Delete note"]',
    ) as HTMLButtonElement;
    deleteBtn.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Shukran jazilan');
  });

  it('copies formatted notes and shows inline Copied state', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const fixture = createDialog();
    const copyBtn = fixture.nativeElement.querySelector('#copyRecapNotesBtn') as HTMLButtonElement;
    expect(copyBtn.textContent).toContain('Copy notes');

    copyBtn.click();
    await vi.waitFor(() => expect(onCopySuccess).toHaveBeenCalledTimes(1));
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0]?.[0]).toContain('Practice sun letters');
    expect(copyBtn.textContent).toContain('Copied');
  });
});
