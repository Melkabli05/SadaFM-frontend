import { MAT_BOTTOM_SHEET_DATA, MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import {
  MessageActionsContent,
  MessageActionsSheet,
  type MessageActionModel,
} from './message-actions';
import { ReportMessageForm } from './report-message';

const model: MessageActionModel = {
  reactions: [
    { emoji: '❤️', label: 'Heart' },
    { emoji: '👍', label: 'Thumbs up' },
    { emoji: '😂', label: 'Laugh' },
    { emoji: '👏', label: 'Clap' },
    { emoji: '😊', label: 'Smile' },
    { emoji: '🔥', label: 'Fire' },
  ],
  selectedReaction: '👍',
  actions: ['reply', 'copy', 'report'],
};

describe('message action surfaces', () => {
  it('renders only permitted actions and exposes one named, pressed reaction', () => {
    TestBed.configureTestingModule({
      imports: [MessageActionsContent],
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(MessageActionsContent);
    fixture.componentRef.setInput('model', model);
    const choose = vi.fn();
    fixture.componentInstance.choose.subscribe(choose);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(
      [...host.querySelectorAll('button.reaction')].map((reaction) =>
        reaction.getAttribute('aria-label'),
      ),
    ).toEqual(['Heart', 'Thumbs up', 'Laugh', 'Clap', 'Smile', 'Fire']);
    const pressed = host.querySelectorAll<HTMLButtonElement>('[aria-pressed=true]');
    expect(pressed).toHaveLength(1);
    expect(host.querySelector('.selected-mark')).toBeNull();
    expect(pressed[0]?.getAttribute('aria-label')).toBe('Thumbs up');
    pressed[0]?.click();
    expect(choose).toHaveBeenCalledExactlyOnceWith({ kind: 'reaction', emoji: '👍' });
    expect(
      [...host.querySelectorAll('button.action')].map((item) =>
        item.textContent?.trim().split(' ').at(-1),
      ),
    ).toEqual(['Reply', 'text', 'message']);
    expect(host.textContent).not.toContain('Delete message');
    expect(host.textContent).not.toContain('Block user');
  });

  it('updates sheet options in place and invokes copy before dismissal', () => {
    const current = signal<MessageActionModel>({ ...model, actions: ['copy'], loading: true });
    const copy = vi.fn();
    const dismiss = vi.fn();
    TestBed.configureTestingModule({
      imports: [MessageActionsSheet],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MAT_BOTTOM_SHEET_DATA, useValue: { model: current, copy } },
        { provide: MatBottomSheetRef, useValue: { dismiss } },
      ],
    });
    const fixture = TestBed.createComponent(MessageActionsSheet);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Checking message options');
    current.set(model);
    fixture.detectChanges();
    expect(host.textContent).not.toContain('Checking message options');
    const copyButton = [...host.querySelectorAll<HTMLButtonElement>('button.action')].find(
      (button) => button.textContent?.includes('Copy text'),
    );
    copyButton?.click();
    expect(copy).toHaveBeenCalledOnce();
    expect(dismiss).toHaveBeenCalledExactlyOnceWith();
    expect(copy.mock.invocationCallOrder[0]).toBeLessThan(dismiss.mock.invocationCallOrder[0]!);

    host.querySelector<HTMLButtonElement>('[aria-label=Heart]')?.click();
    expect(dismiss).toHaveBeenLastCalledWith({ kind: 'reaction', emoji: '❤️' });
  });

  it('accepts a report only after selection and submits the actual backend reason', () => {
    TestBed.configureTestingModule({
      imports: [ReportMessageForm],
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(ReportMessageForm);
    fixture.componentRef.setInput('data', { preview: 'A sample message' });
    const send = vi.fn();
    const cancel = vi.fn();
    fixture.componentInstance.send.subscribe(send);
    fixture.componentInstance.cancelled.subscribe(cancel);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const submit = host.querySelector<HTMLButtonElement>('button[type=submit]')!;
    expect(submit.disabled).toBe(true);
    host.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(send).not.toHaveBeenCalled();
    const options = [...host.querySelectorAll<HTMLInputElement>('input[type=radio]')];
    expect(options.map((option) => option.value)).toEqual([
      'SPAM',
      'HARASSMENT',
      'UNSAFE_CONTENT',
      'OTHER',
    ]);
    options[2]?.click();
    fixture.detectChanges();
    expect(submit.disabled).toBe(false);
    host.querySelector<HTMLButtonElement>('button[type=button]')?.click();
    expect(cancel).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalled();
    host.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(send).toHaveBeenCalledExactlyOnceWith('UNSAFE_CONTENT');
  });
});
