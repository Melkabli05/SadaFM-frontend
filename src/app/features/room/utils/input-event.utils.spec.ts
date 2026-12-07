import { readTextInputValue } from './input-event.utils';

describe('readTextInputValue', () => {
  it('reads values from input and textarea events', () => {
    const input = document.createElement('input');
    input.value = 'listener note';
    const inputEvent = new Event('input', { bubbles: true });
    input.dispatchEvent(inputEvent);

    const textarea = document.createElement('textarea');
    textarea.value = 'room prompt';
    const textareaEvent = new Event('input', { bubbles: true });
    textarea.dispatchEvent(textareaEvent);

    expect(readTextInputValue(inputEvent)).toBe('listener note');
    expect(readTextInputValue(textareaEvent)).toBe('room prompt');
  });

  it('ignores events from other targets', () => {
    expect(readTextInputValue(new Event('input'))).toBeNull();
  });
});
