import { TestBed } from '@angular/core/testing';
import type { RoomPoll } from '../../../../shared/models/voice-room.model';
import { EngagementPollCard } from './engagement-poll-card';

describe('EngagementPollCard accessibility', () => {
  it('shows the selected option without the extra copy or hidden counts', () => {
    TestBed.configureTestingModule({ imports: [EngagementPollCard] });
    const fixture = TestBed.createComponent(EngagementPollCard);
    fixture.componentRef.setInput('poll', {
      id: 'p', status: 'OPEN', question: 'Tea or coffee?', optionA: 'Tea', optionB: 'Coffee',
      countA: 4, countB: 2, resultsHidden: true,
    } satisfies RoomPoll);
    fixture.componentRef.setInput('myPollVote', 'A');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#pollStatusBar')?.textContent).toContain('Results hidden until closing.');
    expect(root.querySelector('#pollPrivacyNote')).toBeNull();
    expect(root.querySelector('.poll-choice-list')?.hasAttribute('aria-describedby')).toBe(false);
    expect(root.querySelector('.poll-choice-btn[aria-pressed="true"] mat-icon')?.textContent).toContain('check_circle');
    expect(root.textContent).not.toContain('Vote saved');
    expect(root.querySelectorAll('.poll-choice-stat')).toHaveLength(0);
  });

  it('keeps counts and the selected option without a winner line on close', () => {
    TestBed.configureTestingModule({ imports: [EngagementPollCard] });
    const fixture = TestBed.createComponent(EngagementPollCard);
    fixture.componentRef.setInput('poll', {
      id: 'p',
      status: 'OPEN',
      question: 'Tea or coffee?',
      optionA: 'Tea',
      optionB: 'Coffee',
      countA: 3,
      countB: 1,
    } satisfies RoomPoll);
    fixture.componentRef.setInput('myPollVote', 'A');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#pollStatusBar')).toBeNull();
    expect(root.textContent).not.toContain('Anonymous voting');
    fixture.componentRef.setInput('poll', { ...fixture.componentInstance.poll(), status: 'CLOSED' });
    fixture.detectChanges();
    expect(root.querySelector('#poll-result-a')?.textContent).toContain('75% · 3');
    expect(root.querySelector('#poll-result-b')?.textContent).toContain('25% · 1');
    expect(root.querySelector('.poll-choice-btn[aria-pressed="true"]')).not.toBeNull();
    expect(root.textContent).not.toContain('Winner:');
  });

  it('keeps the disclosure when votes are not anonymous', () => {
    TestBed.configureTestingModule({ imports: [EngagementPollCard] });
    const fixture = TestBed.createComponent(EngagementPollCard);
    fixture.componentRef.setInput('poll', {
      id: 'p',
      status: 'OPEN',
      question: 'Tea or coffee?',
      optionA: 'Tea',
      optionB: 'Coffee',
      countA: 0,
      countB: 0,
      anonymous: false,
    } satisfies RoomPoll);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#pollPrivacyNote')?.textContent).toContain('Voter names are visible');
    expect(root.querySelector('.poll-choice-list')?.getAttribute('aria-describedby')).toBe('pollPrivacyNote');
  });

  it('keeps option name and keyboard focus stable at voting deadline', () => {
    TestBed.configureTestingModule({ imports: [EngagementPollCard] });
    const fixture = TestBed.createComponent(EngagementPollCard);
    const poll: RoomPoll = {
      id: 'p', status: 'OPEN', question: 'Tea or coffee?',
      optionA: 'Tea', optionB: 'Coffee', countA: 1, countB: 2, endsAt: 2000,
    };
    fixture.componentRef.setInput('poll', poll);
    fixture.componentRef.setInput('serverNowMs', 1000);
    const votes: string[] = [];
    fixture.componentInstance.vote.subscribe((choice) => votes.push(choice));
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const button = root.querySelector<HTMLButtonElement>('.poll-choice-btn')!;
    const progress = root.querySelector('[role="progressbar"]');
    expect(progress?.getAttribute('aria-valuenow')).toBe('100');
    expect(progress?.getAttribute('aria-valuetext')).toBe('1 second');
    expect(root.textContent).not.toContain('Closes in');
    fixture.componentRef.setInput('serverNowMs', 1500);
    fixture.detectChanges();
    expect(progress?.getAttribute('aria-valuenow')).toBe('50');
    button.focus();
    button.click();
    expect(votes).toEqual(['A']);
    const label = root.querySelector('#' + button.getAttribute('aria-labelledby'));
    expect(label?.textContent).toBe('Tea');

    fixture.componentRef.setInput('poll', { ...poll, countA: 3 });
    fixture.componentRef.setInput('serverNowMs', 2001);
    fixture.detectChanges();

    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(label?.textContent).toBe('Tea');
    expect(root.querySelector('#' + button.getAttribute('aria-describedby'))?.textContent).toContain('3');
    expect(root.querySelector('#pollStatusBar')?.textContent).toContain('Voting has ended.');
    button.click();
    expect(votes).toEqual(['A']);
  });
});
