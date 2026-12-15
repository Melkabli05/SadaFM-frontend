import { TestBed } from '@angular/core/testing';
import { EngagementStudioPromptEditor } from './engagement-studio-prompt-editor';

describe('EngagementStudioPromptEditor', () => {
  function create() {
    TestBed.configureTestingModule({ imports: [EngagementStudioPromptEditor] });
    const fixture = TestBed.createComponent(EngagementStudioPromptEditor);
    for (const [name, value] of Object.entries({
      tone: 'hot-seat',
      fieldId: 'draft',
      label: 'Speaking prompt',
      editLabel: 'Edit prompt',
      shuffleLabel: 'Shuffle prompt',
      emptyText: 'Write a prompt.',
      maxLength: 200,
      value: 'What did you learn today?',
      canShuffle: true,
    })) {
      fixture.componentRef.setInput(name, value);
    }
    const host: HTMLElement = fixture.nativeElement;
    const click = (label: string) => {
      const match = Array.from(host.querySelectorAll('button')).find((button) =>
        button.textContent?.includes(label),
      );
      expect(match).toBeDefined();
      match?.click();
      fixture.detectChanges();
    };
    fixture.detectChanges();
    return { fixture, host, click };
  }

  it('starts read-only and lets an unedited suggestion shuffle immediately', () => {
    const { fixture, host, click } = create();
    const shuffle = vi.fn();
    fixture.componentInstance.shuffle.subscribe(shuffle);
    expect(host.querySelector('textarea')).toBeNull();
    click('Shuffle prompt');
    expect(shuffle).toHaveBeenCalledTimes(1);
  });

  it('protects edits until the user expressly confirms replacement', () => {
    const { fixture, host, click } = create();
    const shuffle = vi.fn();
    fixture.componentInstance.shuffle.subscribe(shuffle);
    fixture.componentInstance.valueChange.subscribe((text) =>
      fixture.componentRef.setInput('value', text),
    );
    click('Edit prompt');
    const textarea = host.querySelector('textarea')!;
    textarea.value = 'My own prompt';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    click('Done');
    click('Shuffle prompt');
    click('Keep edits');
    expect(shuffle).not.toHaveBeenCalled();
    expect(host.textContent).toContain('My own prompt');
    click('Shuffle prompt');
    click('Replace');
    expect(shuffle).toHaveBeenCalledTimes(1);
  });
});
