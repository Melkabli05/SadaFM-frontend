import { TestBed } from '@angular/core/testing';
import { EngagementStudioPollSection } from './engagement-studio-poll-section';

describe('EngagementStudioPollSection', () => {
  it('keeps poll editing and browsing separate on the compact setup', () => {
    const fixture = TestBed.createComponent(EngagementStudioPollSection);
    const component = fixture.componentInstance;
    fixture.componentRef.setInput('showIdeaBrowser', true);
    let browsed = 0;
    let question = '';
    component.ideasRequested.subscribe(() => browsed++);
    component.questionChange.subscribe((value) => (question = value));
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const field = root.querySelector<HTMLTextAreaElement>('#pollQuestionInput');
    expect(field?.maxLength).toBe(140);
    expect(root.querySelector<HTMLInputElement>('#pollOptionAInput')?.maxLength).toBe(60);
    expect(root.querySelector<HTMLInputElement>('#pollOptionBInput')?.maxLength).toBe(60);
    if (!field) throw new Error('Poll question field missing');
    field.value = 'What should we talk about next?';
    field.dispatchEvent(new Event('input'));
    root.querySelector<HTMLButtonElement>('.poll-content-actions button')?.click();
    expect(browsed).toBe(1);
    expect(question).toBe('What should we talk about next?');
  });
});
