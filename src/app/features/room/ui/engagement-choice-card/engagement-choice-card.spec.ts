import { TestBed } from '@angular/core/testing';
import type { RoomActivity } from '../../../../shared/models/voice-room.model';
import { EngagementChoiceCard } from './engagement-choice-card';

describe('EngagementChoiceCard focus', () => {
  const base = { id: 'activity', authorId: 'host', startedAt: 0 };
  const activities = [
    {
      ...base,
      type: 'QUIZ_ROUND',
      prompt: 'What is the capital?',
      options: ['Rabat', 'Casablanca'],
      answerIndex: 0,
    },
    { ...base, type: 'TWO_TRUTHS', statements: ['One', 'Two', 'Three'], oddIndex: 0 },
  ] as const satisfies readonly RoomActivity[];

  it.each(activities)('preserves local keyboard focus as $type reveals', async (activity) => {
    TestBed.configureTestingModule({ imports: [EngagementChoiceCard] });
    const fixture = TestBed.createComponent(EngagementChoiceCard);
    fixture.componentRef.setInput('activity', activity);
    fixture.detectChanges();

    const list = fixture.nativeElement.querySelector('.truth-options') as HTMLElement;
    const answer = list.querySelector<HTMLButtonElement>('button')!;
    answer.focus();
    fixture.componentRef.setInput('revealed', true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(answer.isConnected).toBe(false);
    expect(list.getAttribute('role')).toBe('list');
    expect(document.activeElement).toBe(list);
  });

  it('numbers two-truths statements in text and accessible names', () => {
    TestBed.configureTestingModule({ imports: [EngagementChoiceCard] });
    const fixture = TestBed.createComponent(EngagementChoiceCard);
    fixture.componentRef.setInput('activity', activities[1]);
    fixture.detectChanges();
    const options = fixture.nativeElement.querySelectorAll('button.truth-option');
    expect(options).toHaveLength(3);
    expect(options[1]?.getAttribute('aria-label')).toBe('Statement 2: Two');
    expect(options[1]?.querySelector('.truth-index')?.textContent?.trim()).toBe('2');
    fixture.componentRef.setInput('revealed', true);
    fixture.detectChanges();
    const revealed = fixture.nativeElement.querySelectorAll('.truth-option.is-revealed');
    expect(revealed[2]?.querySelector('.truth-index')?.textContent?.trim()).toBe('3');
    expect(revealed[2]?.textContent).toContain('Statement 3:');
  });

  it.each([false, null])(
    'marks the answer without a redundant banner when outcome is %s',
    (isCorrect) => {
      TestBed.configureTestingModule({ imports: [EngagementChoiceCard] });
      const fixture = TestBed.createComponent(EngagementChoiceCard);
      fixture.componentRef.setInput('activity', {
        ...activities[0],
        explanation: 'Rabat is the capital.',
        counts: [0, 1],
      });
      fixture.componentRef.setInput('myGuess', 1);
      fixture.componentRef.setInput('totalVotes', 1);
      fixture.componentRef.setInput('revealed', true);
      fixture.componentRef.setInput('quizOutcome', {
        answerIndex: 0,
        answerText: 'Rabat',
        stats: { totalVotes: 1, correctCount: 0, wrongCount: 1, accuracyPercent: 0 },
        myGuess: 1,
        isCorrect,
        elapsedSec: null,
        basePoints: 0,
        streakBonus: 0,
        points: 0,
        streak: 0,
      });
      fixture.detectChanges();

      const root = fixture.nativeElement as HTMLElement;
      expect(root.textContent).not.toContain('Not this time');
      expect(root.textContent).not.toContain('The answer was');
      expect(root.querySelector('.quiz-feedback.sr-only')).toBeNull();
      expect(root.querySelector('.quiz-feedback[role="status"]')?.textContent).toContain(
        'Correct answer: Rabat',
      );
      expect(root.querySelector('.quiz-is-correct')?.textContent).toContain('Rabat');
      expect(root.querySelector('.quiz-is-incorrect')?.textContent).toContain(
        'Your answer, incorrect',
      );
      expect(root.querySelector('.quiz-is-correct mat-icon')?.textContent?.trim()).toBe('check');
      expect(root.querySelector('.quiz-is-incorrect mat-icon')?.textContent?.trim()).toBe('close');
      expect(root.textContent).not.toMatch(/\b(?:0|100)%/);
      expect(root.querySelector('.truth-fill-bar, .truth-outcome')).toBeNull();
      expect(root.querySelector('.truth-explanation')?.textContent).toContain(
        'Rabat is the capital.',
      );
      expect(root.querySelector('button')).toBeNull();
    },
  );

  it('does not take focus from outside the activity when a result arrives', async () => {
    TestBed.configureTestingModule({ imports: [EngagementChoiceCard] });
    const fixture = TestBed.createComponent(EngagementChoiceCard);
    fixture.componentRef.setInput('activity', activities[0]);
    fixture.detectChanges();
    const outside = document.createElement('button');
    document.body.append(outside);
    try {
      outside.focus();
      fixture.componentRef.setInput('revealed', true);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(document.activeElement).toBe(outside);
    } finally {
      outside.remove();
    }
  });
});
