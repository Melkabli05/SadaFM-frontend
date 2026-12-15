import { TestBed } from '@angular/core/testing';
import { EngagementStudioTruthsSection } from './engagement-studio-truths-section';

describe('EngagementStudioTruthsSection', () => {
  it('associates the lie action with its statement and emits its index', () => {
    const fixture = TestBed.createComponent(EngagementStudioTruthsSection);
    fixture.componentRef.setInput('statements', ['I swim', 'I fly', 'I read']);
    fixture.componentRef.setInput('lieIndex', 1);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const rows = [...root.querySelectorAll('.truth-row')];
    expect(rows.length).toBe(3);
    expect(rows[1]?.querySelector('textarea[maxlength]')?.getAttribute('maxlength')).toBe('140');
    expect(rows[1]?.textContent).toContain('Selected as the lie');

    const radio = rows[2]?.querySelector<HTMLInputElement>('input[type="radio"]');
    expect(radio?.getAttribute('aria-label')).toBe('Statement 3 is the lie');
    const chosen: number[] = [];
    fixture.componentInstance.lieIndexChange.subscribe((index) => chosen.push(index));
    radio?.click();
    expect(chosen).toEqual([2]);
  });

  it('keeps the explanation optional and closed by default', () => {
    const fixture = TestBed.createComponent(EngagementStudioTruthsSection);
    fixture.componentRef.setInput('statements', ['', '', '']);
    fixture.componentRef.setInput('lieIndex', 1);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('details')?.open).toBe(false);
    expect(root.querySelector('#oddExplanationInput')?.getAttribute('maxlength')).toBe('160');
  });
});
