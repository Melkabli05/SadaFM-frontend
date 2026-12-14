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

  it('shows the Hot seat prompt and turn count without extra prompt metadata or help', () => {
    const fixture = TestBed.createComponent(EngagementHotSeatView);
    fixture.componentRef.setInput('prompt', 'What small moment can turn an ordinary day around?');
    fixture.componentRef.setInput('queuePosition', { index: 1, total: 4 });
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h2')?.textContent).toContain('What small moment');
    expect(element.querySelector('#hotSeatQueueStat')?.textContent).toContain('Turn 1 of 4');
    expect(element.querySelector('details')).toBeNull();
    expect(element.querySelector('[aria-label="Prompt details"]')).toBeNull();
    expect(element.textContent).not.toContain('On mic');
  });
});
