import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EngagementHotSeatView } from './engagement-hot-seat-view';

describe('EngagementHotSeatView', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EngagementHotSeatView],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('keeps optional prompts collapsed and shows the turn count without repeating the active speaker', () => {
    const fixture = TestBed.createComponent(EngagementHotSeatView);
    fixture.componentRef.setInput('prompt', 'What small moment can turn an ordinary day around?');
    fixture.componentRef.setInput('categoryLabel', 'Daily Life');
    fixture.componentRef.setInput('difficulty', 'easy');
    fixture.componentRef.setInput('followUps', ['When did that last happen to you?']);
    fixture.componentRef.setInput('vocabHint', 'ordinary = everyday');
    fixture.componentRef.setInput('queuePosition', { index: 1, total: 4 });
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const details = element.querySelector('details');
    expect(details?.open).toBe(false);
    expect(element.textContent).toContain('More help');
    expect(details?.querySelector('ul')?.textContent).toContain('When did that last happen to you?');
    expect(details?.querySelector('.engage-hot-seat-vocab')?.textContent).toContain(
      'ordinary = everyday',
    );
    expect(element.textContent).toContain('Turn 1 of 4');
    expect(element.textContent).not.toContain('On mic');
  });

  it('reveals follow-up prompts and vocabulary when More help is opened', () => {
    const fixture = TestBed.createComponent(EngagementHotSeatView);
    fixture.componentRef.setInput('followUps', ['When did that last happen to you?']);
    fixture.componentRef.setInput('vocabHint', 'ordinary = everyday');
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const summary = element.querySelector('summary');
    summary?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();

    expect(element.querySelector('details')?.open).toBe(true);
    expect(element.textContent).toContain('When did that last happen to you?');
    expect(element.textContent).toContain('ordinary = everyday');
  });
});
