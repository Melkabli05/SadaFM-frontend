import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { EngagementSnapshot, PollChoice } from '../../../../shared/models/voice-room.model';
import { RoomEngagementPeek } from './room-engagement-peek';

describe('RoomEngagementPeek', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RoomEngagementPeek],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('renders 1-tap A/B buttons for open polls, keeps focus on mousedown, and switches/expands cleanly', () => {
    const now = Date.now();
    const snapshot: EngagementSnapshot = {
      revision: 1,
      serverNow: now,
      microMicEnabled: false,
      myPollVote: 'A',
      activity: {
        id: 'act-1',
        type: 'HOT_SEAT',
        authorId: 'host-1',
        prompt: 'What coffee order never fails?',
        startedAt: now - 5_000,
        endsAt: now + 8_000,
      },
      poll: {
        id: 'poll-1',
        question: 'Morning or night practice?',
        optionA: 'Morning',
        optionB: 'Night',
        status: 'OPEN',
        countA: 2,
        countB: 1,
      },
    };

    const fixture = TestBed.createComponent(RoomEngagementPeek);
    const votes: { pollId: string; choice: PollChoice }[] = [];
    const focuses: ('activity' | 'poll')[] = [];
    let expanded = 0;

    fixture.componentInstance.votePoll.subscribe((v) => votes.push(v));
    fixture.componentInstance.focusChange.subscribe((f) => focuses.push(f));
    fixture.componentInstance.expand.subscribe(() => {
      expanded += 1;
    });

    fixture.componentRef.setInput('snapshot', snapshot);
    fixture.componentRef.setInput('visiblePoll', snapshot.poll);
    fixture.componentRef.setInput('focus', 'poll');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Morning or night practice?');
    expect(fixture.nativeElement.querySelector('.live-peek-hint')?.textContent?.trim()).toBe(
      'A: Morning · B: Night',
    );
    const choiceBtns = Array.from(
      fixture.nativeElement.querySelectorAll('.live-peek-choice-btn'),
    ) as HTMLButtonElement[];
    expect(choiceBtns.map((b) => b.textContent?.trim())).toEqual(['check A', 'B']);
    expect(choiceBtns[0]?.classList.contains('is-picked')).toBe(true);

    const mousedown = new MouseEvent('mousedown', { cancelable: true });
    choiceBtns[1]?.dispatchEvent(mousedown);
    expect(mousedown.defaultPrevented).toBe(true);
    choiceBtns[1]?.click();
    expect(votes).toEqual([{ pollId: 'poll-1', choice: 'B' }]);

    const switchBtn = fixture.nativeElement.querySelector('.live-peek-switch') as HTMLButtonElement;
    expect(switchBtn.textContent?.trim()).toBe('Hot seat');
    switchBtn.click();
    expect(focuses).toEqual(['activity']);

    (fixture.nativeElement.querySelector('.live-peek-expand-btn') as HTMLButtonElement).click();
    expect(expanded).toBe(1);

    // Switching focus to Hot seat shows timer and urgent styling when <= 10s remain.
    fixture.componentRef.setInput('focus', 'activity');
    fixture.detectChanges();
    const timerEl = fixture.nativeElement.querySelector(
      '.live-peek-progress[role=progressbar]',
    ) as HTMLElement;
    expect(fixture.nativeElement.querySelector('.live-peek-timer')).toBeNull();
    expect(timerEl.classList.contains('is-ending')).toBe(true);
    expect(timerEl.getAttribute('aria-valuetext')).toMatch(/^(?:[1-9]|10)s$/);
  });

  it('renders 1/2/3 buttons for Two truths and emits guess without collapsing focus', () => {
    const now = Date.now();
    const fixture = TestBed.createComponent(RoomEngagementPeek);
    const guesses: { activityId: string; choice: number }[] = [];
    fixture.componentInstance.guess.subscribe((g) => guesses.push(g));

    fixture.componentRef.setInput('snapshot', {
      revision: 2,
      serverNow: now,
      microMicEnabled: false,
      myGuess: 2,
      activity: {
        id: 'truth-1',
        type: 'TWO_TRUTHS',
        authorId: 'sp-1',
        startedAt: now,
        statements: ['S1', 'S2', 'S3'],
        oddIndex: null,
      },
    } satisfies EngagementSnapshot);
    fixture.detectChanges();

    const choiceBtns = Array.from(
      fixture.nativeElement.querySelectorAll('.live-peek-choice-btn'),
    ) as HTMLButtonElement[];
    expect(choiceBtns.map((b) => b.textContent?.trim())).toEqual(['1', '2', 'check 3']);
    expect(choiceBtns[2]?.getAttribute('aria-pressed')).toBe('true');
    expect(fixture.nativeElement.querySelector('.live-peek-hint')?.textContent?.trim()).toBe(
      'Your guess #3: S3',
    );

    choiceBtns[0]?.click();
    expect(guesses).toEqual([{ activityId: 'truth-1', choice: 0 }]);
  });
  it('switches the mobile workspace and keeps only one compact game action', () => {
    const now = Date.now();
    const snapshot: EngagementSnapshot = {
      revision: 1,
      serverNow: now,
      microMicEnabled: false,
      activity: {
        id: 'act-1',
        type: 'HOT_SEAT',
        authorId: 'host-1',
        prompt: 'What coffee order never fails?',
        startedAt: now,
      },
      poll: {
        id: 'poll-1',
        question: 'Morning or night practice?',
        optionA: 'Morning',
        optionB: 'Night',
        status: 'OPEN',
        countA: 0,
        countB: 0,
      },
    };
    const fixture = TestBed.createComponent(RoomEngagementPeek);
    const focus: ('activity' | 'poll')[] = [];
    let expanded = 0;
    fixture.componentInstance.focusChange.subscribe((value) => focus.push(value));
    fixture.componentInstance.expand.subscribe(() => {
      expanded += 1;
    });
    fixture.componentRef.setInput('workspace', true);
    fixture.componentRef.setInput('snapshot', snapshot);
    fixture.componentRef.setInput('visiblePoll', snapshot.poll);
    fixture.componentRef.setInput('focus', 'poll');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const find = (selector: string) => host.querySelector<HTMLButtonElement>(selector);
    expect(host.querySelectorAll('.live-peek-switch')).toHaveLength(1);
    expect(find('.live-peek-choice-btn')).toBeNull();
    find('.live-peek-switch')?.click();
    expect(focus).toEqual(['activity']);
    find('.live-peek-open-action')?.click();
    expect(expanded).toBe(1);

    find('[aria-label="Minimize activity preview"]')?.click();
    fixture.detectChanges();
    expect(host.querySelector('.live-peek-prompt')).toBeNull();
    expect(find('.live-peek-open-action')).toBeNull();
    find('[aria-label="Show activity preview"]')?.click();
    fixture.detectChanges();
    expect(host.querySelector('.live-peek-prompt')).not.toBeNull();

    fixture.componentRef.setInput('forceMinimized', true);
    fixture.componentRef.setInput('canExpand', false);
    fixture.detectChanges();
    expect(find('.live-peek-expand-btn')).toBeNull();
    expect(find('.live-peek-open-action')).toBeNull();
    expect(host.querySelectorAll('.live-peek-switch')).toHaveLength(1);
  });
});
