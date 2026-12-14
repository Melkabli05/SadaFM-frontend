import { TestBed } from '@angular/core/testing';
import { EngagementStudioDifficultyBar } from './engagement-studio-difficulty-bar';

describe('EngagementStudioDifficultyBar', () => {
  it('shows only difficulty labels and still disables options without questions', () => {
    TestBed.configureTestingModule({ imports: [EngagementStudioDifficultyBar] });
    const fixture = TestBed.createComponent(EngagementStudioDifficultyBar);
    fixture.componentRef.setInput('selected', 'medium');
    fixture.componentRef.setInput('counts', { easy: 2, medium: 7, hard: 0 });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const toggles = Array.from(root.querySelectorAll('mat-button-toggle'));
    expect(toggles.map((toggle) => toggle.textContent?.trim())).toEqual([
      'All', 'Easy', 'Medium', 'Hard',
    ]);
    expect(toggles[2]?.querySelector('button')?.getAttribute('aria-checked')).toBe('true');
    expect(toggles[3]?.querySelector('button')?.disabled).toBe(true);
  });
});
