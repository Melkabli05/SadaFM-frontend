import { TestBed } from '@angular/core/testing';
import type { RoomActivity } from '../../../../shared/models/voice-room.model';
import { EngagementChoiceCard } from './engagement-choice-card';

describe('EngagementChoiceCard focus', () => {
  const base = { id: 'activity', authorId: 'host', startedAt: 0 };
  const activities = [
    { ...base, type: 'QUIZ_ROUND', prompt: 'What is the capital?', options: ['Rabat', 'Casablanca'], answerIndex: 0 },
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
