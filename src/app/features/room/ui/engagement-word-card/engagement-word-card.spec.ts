import { TestBed } from '@angular/core/testing';
import { WordNotebookStorage } from '../../../../shared/data-access/word-notebook-storage';
import { EngagementWordCard } from './engagement-word-card';

describe('EngagementWordCard draft', () => {
  it('keeps the submitted text until authoritative state changes and respects eligibility', () => {
    TestBed.configureTestingModule({
      imports: [EngagementWordCard],
      providers: [{ provide: WordNotebookStorage, useValue: { has: () => false } }],
    });
    const fixture = TestBed.createComponent(EngagementWordCard);
    const card = fixture.componentInstance;
    const guesses: string[] = [];
    card.submitGuess.subscribe((guess) => guesses.push(guess));
    fixture.componentRef.setInput('activityId', 'round-1');
    fixture.componentRef.setInput('prompt', 'A place to borrow books');
    fixture.componentRef.setInput('draft', 'library');
    fixture.detectChanges();

    card.submitGuessDraft();
    expect(guesses).toEqual(['library']);
    expect(card.draft()).toBe('library');

    fixture.componentRef.setInput('isAuthor', true);
    fixture.detectChanges();
    card.submitGuessDraft();
    expect(guesses).toEqual(['library']);
    expect(card.draft()).toBe('library');
  });
});
