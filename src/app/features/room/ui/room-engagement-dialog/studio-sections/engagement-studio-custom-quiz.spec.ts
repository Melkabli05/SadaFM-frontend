import { TestBed } from '@angular/core/testing';
import { EngagementStudioCustomQuiz } from './engagement-studio-custom-quiz';

describe('EngagementStudioCustomQuiz', () => {
  it('associates the correct answer with its own editable row and keeps the existing limits', () => {
    TestBed.configureTestingModule({ imports: [EngagementStudioCustomQuiz] });
    const fixture = TestBed.createComponent(EngagementStudioCustomQuiz);
    const chosen: number[] = [];
    fixture.componentRef.setInput('question', 'Which answer fits?');
    fixture.componentRef.setInput('options', ['One', 'Two']);
    fixture.componentRef.setInput('answerIndex', 0);
    fixture.componentInstance.answerIndexChange.subscribe((index) => chosen.push(index));
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const rows = root.querySelectorAll('.answer-row');
    expect(rows).toHaveLength(2);
    expect(root.querySelector('#customQuizQuestionInput')?.getAttribute('maxlength')).toBe('180');
    expect(rows[1]?.querySelector('input[maxlength]')?.getAttribute('maxlength')).toBe('80');
    expect(rows[0]?.textContent).toContain('Correct answer');
    expect(root.querySelector('#removeCustomQuizOptionBtn')).toBeNull();

    rows[1]?.querySelector<HTMLInputElement>('input[type=radio]')?.click();
    expect(chosen).toEqual([1]);

    fixture.componentRef.setInput('options', ['One', 'Two', 'Three', 'Four']);
    fixture.detectChanges();
    expect(root.querySelector('#addCustomQuizOptionBtn')).toBeNull();
    expect(root.querySelector('#removeCustomQuizOptionBtn')).not.toBeNull();
  });
});
