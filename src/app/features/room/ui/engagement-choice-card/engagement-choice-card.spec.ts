import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WordNotebookStorage } from '../../../../shared/data-access/word-notebook-storage';
import type { RoomActivity } from '../../../../shared/models/voice-room.model';
import { EngagementChoiceCard } from './engagement-choice-card';

describe('EngagementChoiceCard', () => {
  const userId = 'quiz-notebook-test-user';
  const key = `sadafm:word_notebook:v1:${encodeURIComponent(userId)}`;

  beforeEach(async () => {
    localStorage.removeItem(key);
    await TestBed.configureTestingModule({
      imports: [EngagementChoiceCard],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.removeItem(key);
  });

  it('saves the revealed quiz answer with its question, explanation and language', async () => {
    const activity: RoomActivity = {
      id: 'quiz-1',
      type: 'QUIZ_ROUND',
      authorId: 'host-1',
      startedAt: 1,
      prompt: 'What does “bonjour” mean?',
      options: ['Hello', 'Goodbye'],
      answerIndex: 0,
      explanation: 'It is a French greeting used during the day.',
    };
    const fixture = TestBed.createComponent(EngagementChoiceCard);
    fixture.componentRef.setInput('activity', activity);
    fixture.componentRef.setInput('currentUserId', userId);
    fixture.componentRef.setInput('languageCode', 'fr');
    fixture.componentRef.setInput('revealed', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const button = [...fixture.nativeElement.querySelectorAll('button')].find((item) =>
      item.textContent?.includes('Save explanation'),
    ) as HTMLButtonElement;
    expect(button).toBeDefined();
    button.click();
    fixture.detectChanges();

    expect(TestBed.inject(WordNotebookStorage).read(userId)[0]).toMatchObject({
      word: 'Hello',
      clue: 'Question: What does “bonjour” mean?',
      categoryLabel: 'Quiz explanation',
      personalNote: 'It is a French greeting used during the day.',
      languageCode: 'fr',
    });
  });
});
