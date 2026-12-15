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
      'All',
      'Easy',
      'Medium',
      'Hard',
    ]);
    expect(toggles[2]?.querySelector('button')?.getAttribute('aria-checked')).toBe('true');
    expect(toggles[3]?.querySelector('button')?.disabled).toBe(true);
  });

  it('uses the connected labels without rendering a check in every Material toggle', () => {
    TestBed.configureTestingModule({ imports: [EngagementStudioDifficultyBar] });
    const fixture = TestBed.createComponent(EngagementStudioDifficultyBar);
    fixture.componentRef.setInput('selected', 'easy');
    fixture.componentRef.setInput('expressive', true);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.studio-connected-toggle .studio-option-label')).toHaveLength(4);
    expect(root.querySelectorAll('mat-pseudo-checkbox')).toHaveLength(0);
    expect(root.querySelectorAll('[role="radio"][aria-checked="true"]')).toHaveLength(1);
    expect(root.querySelector('[aria-checked="true"]')?.textContent?.trim()).toBe('Easy');
  });
});
