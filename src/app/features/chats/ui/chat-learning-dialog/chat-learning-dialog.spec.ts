import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import {
  ChatLearningDialog,
  correctionReplyText,
  type ChatLearningKind,
} from './chat-learning-dialog';

describe('ChatLearningDialog', () => {
  function setup(kind: ChatLearningKind, original: string, failure: string | null = null) {
    const valid = signal(true);
    const submit = vi.fn(() => failure);
    const close = vi.fn();
    TestBed.configureTestingModule({
      imports: [ChatLearningDialog],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { kind, original, valid, submit } },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    const fixture = TestBed.createComponent(ChatLearningDialog);
    fixture.detectChanges();
    return { fixture, dialog: fixture.componentInstance, valid, submit, close };
  }

  it('requires an actual correction and sends only after explicit confirmation', () => {
    const { dialog, submit, close } = setup('correct', 'I has a book');
    expect(dialog.phrase()).toBe('I has a book');
    expect(dialog.canSubmit()).toBe(false);
    dialog.phrase.set('I have a book');
    dialog.note.set('Use have with I.');
    expect(dialog.canSubmit()).toBe(true);
    expect(dialog.reply()).toBe('Suggested correction:\nI have a book\n\nUse have with I.');
    expect(submit).not.toHaveBeenCalled();
    dialog.submit();
    dialog.submit();
    expect(submit).toHaveBeenCalledExactlyOnceWith('I have a book', 'Use have with I.');
    expect(close).toHaveBeenCalledOnce();
  });

  it('never truncates a long message into an unintended notebook entry', () => {
    const { dialog, submit } = setup('save', 'long text '.repeat(30));
    expect(dialog.phrase()).toBe('');
    expect(dialog.canSubmit()).toBe(false);
    dialog.phrase.set('long text');
    dialog.note.set('A phrase to practise');
    dialog.submit();
    expect(submit).toHaveBeenCalledExactlyOnceWith('long text', 'A phrase to practise');
  });

  it('requires a single-line phrase for the notebook API', () => {
    const { dialog, submit } = setup('save', 'one line\nsecond line');
    expect(dialog.phrase()).toBe('');
    dialog.phrase.set('line one\nline two');
    expect(dialog.canSubmit()).toBe(false);
    dialog.submit();
    expect(submit).not.toHaveBeenCalled();
  });

  it('preserves user input when saving fails and prevents stale submission', () => {
    const { dialog, submit, close, valid } = setup('save', 'مرحبا', 'Couldn’t save.');
    dialog.note.set('Hello');
    dialog.submit();
    expect(dialog.error()).toBe('Couldn’t save.');
    expect(dialog.phrase()).toBe('مرحبا');
    expect(dialog.note()).toBe('Hello');
    expect(close).not.toHaveBeenCalled();
    valid.set(false);
    dialog.submit();
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('formats only genuine user-authored wording into a normal text reply', () => {
    expect(correctionReplyText('   ', 'note')).toBe('');
    expect(correctionReplyText('\u200d', 'note')).toBe('');
    expect(correctionReplyText('  Bonjour  ', '')).toBe('Suggested correction:\nBonjour');
  });
});
