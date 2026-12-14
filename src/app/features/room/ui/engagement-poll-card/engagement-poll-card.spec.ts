import { TestBed } from '@angular/core/testing';
import type { RoomPoll } from '../../../../shared/models/voice-room.model';
import { EngagementPollCard } from './engagement-poll-card';

describe('EngagementPollCard accessibility', () => {
  it('shows vote feedback and privacy once without exposing hidden counts', () => {
    TestBed.configureTestingModule({ imports: [EngagementPollCard] });
    const fixture = TestBed.createComponent(EngagementPollCard);
    fixture.componentRef.setInput('poll', {
      id: 'p', status: 'OPEN', question: 'Tea or coffee?', optionA: 'Tea', optionB: 'Coffee',
      countA: 4, countB: 2, resultsHidden: true,
    } satisfies RoomPoll);
    fixture.componentRef.setInput('myPollVote', 'A');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#pollStatusBar')?.textContent).toContain('Vote saved.');
    expect(root.querySelector('#pollPrivacyNote')).not.toBeNull();
    expect(root.querySelectorAll('.poll-choice-stat')).toHaveLength(0);
    expect(root.querySelector('.poll-result-line')).toBeNull();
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
    expect(root.querySelector('.poll-result-line')).toBeNull();
    button.click();
    expect(votes).toEqual(['A']);
  });
});
