import { MAT_BOTTOM_SHEET_DATA, MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import {
  DeleteChatMessageDialog,
  MessageActionsSheet,
  type MessageActionModel,
} from './message-actions';
import { ReportMessagePicker } from './report-message';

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
    const dismiss = vi.fn();
    TestBed.configureTestingModule({
      imports: [MessageActionsSheet],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MAT_BOTTOM_SHEET_DATA, useValue: { model: signal(model), copy: vi.fn() } },
        { provide: MatBottomSheetRef, useValue: { dismiss } },
      ],
    });
    const fixture = TestBed.createComponent(MessageActionsSheet);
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
    expect(dismiss).toHaveBeenCalledExactlyOnceWith({ kind: 'reaction', emoji: '👍' });
    expect(
      [...host.querySelectorAll('button.action')].map((item) =>
        item.textContent?.trim().split(' ').at(-1),
      ),
    ).toEqual(['Reply', 'text', 'Report']);
    expect(host.textContent).not.toContain('Delete');
    expect(host.textContent).not.toContain('Block user');
  });

  it('keeps Delete visible while waiting for permission or reconnection', () => {
    const current = signal<MessageActionModel>({
      ...model,
      actions: ['delete'],
      deleteDisabled: true,
      loading: true,
    });
    const dismiss = vi.fn();
    TestBed.configureTestingModule({
      imports: [MessageActionsSheet],
      providers: [
        { provide: MAT_BOTTOM_SHEET_DATA, useValue: { model: current, copy: vi.fn() } },
        { provide: MatBottomSheetRef, useValue: { dismiss } },
      ],
    });
    const fixture = TestBed.createComponent(MessageActionsSheet);
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.action',
    )!;
    expect(button.textContent).toContain('Delete');
    expect(button.disabled).toBe(true);
    button.click();
    expect(dismiss).not.toHaveBeenCalled();

    current.update((value) => ({ ...value, deleteDisabled: false, loading: false }));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.action')).toBe(button);
    expect(button.disabled).toBe(false);
    button.click();
    expect(dismiss).toHaveBeenCalledExactlyOnceWith({ kind: 'delete' });
  });

  it('labels a private deletion and keeps the row while the connection recovers', () => {
    const current = signal<MessageActionModel>({
      ...model,
      actions: ['reply', 'edit', 'delete'],
      editDisabled: true,
      deleteDisabled: true,
      deleteForMeOnly: true,
      reconnectToDelete: true,
    });
    TestBed.configureTestingModule({
      imports: [MessageActionsSheet],
      providers: [
        { provide: MAT_BOTTOM_SHEET_DATA, useValue: { model: current, copy: vi.fn() } },
        { provide: MatBottomSheetRef, useValue: { dismiss: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(MessageActionsSheet);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const [reply, edit, remove] = host.querySelectorAll<HTMLButtonElement>('.action');
    expect(remove?.textContent).toContain('Delete for me');
    expect(remove?.textContent).toContain('Reconnect to delete');
    expect(edit?.disabled).toBe(true);
    current.update((value) => ({
      ...value,
      editDisabled: false,
      deleteDisabled: false,
      reconnectToDelete: false,
    }));
    fixture.detectChanges();
    expect([...host.querySelectorAll('.action')]).toEqual([reply, edit, remove]);
    expect(remove?.textContent).not.toContain('Reconnect to delete');
    expect(edit?.disabled).toBe(false);
    expect(remove?.disabled).toBe(false);
  });

  it.each([true, false])(
    'shows the scope chooser only when both scopes are permitted (%s)',
    (everyone) => {
      const close = vi.fn();
      TestBed.configureTestingModule({
        imports: [DeleteChatMessageDialog],
        providers: [
          {
            provide: MAT_DIALOG_DATA,
            useValue: { canDeleteForMe: true, canDeleteForEveryone: everyone },
          },
          { provide: MatDialogRef, useValue: { close, _closeInteractionType: null } },
        ],
      });
      const fixture = TestBed.createComponent(DeleteChatMessageDialog);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('h2')?.textContent).toBe(
        everyone ? 'Delete message?' : 'Delete for me?',
      );
      expect(host.textContent?.includes('Delete for everyone')).toBe(everyone);
      expect(host.textContent).toContain('Delete for me');
    },
  );

  it('offers learning actions as contextual non-destructive actions', () => {
    const dismiss = vi.fn();
    TestBed.configureTestingModule({
      imports: [MessageActionsSheet],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: MAT_BOTTOM_SHEET_DATA,
          useValue: {
            model: signal<MessageActionModel>({ ...model, actions: ['correct', 'save'] }),
            copy: vi.fn(),
          },
        },
        { provide: MatBottomSheetRef, useValue: { dismiss } },
      ],
    });
    const fixture = TestBed.createComponent(MessageActionsSheet);
    fixture.detectChanges();
    const buttons = [
      ...fixture.nativeElement.querySelectorAll('button.action'),
    ] as HTMLButtonElement[];
    expect(buttons.map((button) => button.textContent?.trim())).toEqual([
      expect.stringContaining('Suggest correction'),
      expect.stringContaining('Save to notebook'),
    ]);
    expect(buttons.every((button) => !button.classList.contains('destructive'))).toBe(true);
    buttons[0]?.click();
    expect(dismiss).toHaveBeenCalledExactlyOnceWith({ kind: 'correct' });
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

  it.each(['dialog', 'sheet'] as const)(
    'submits an authorized backend report reason from the %s',
    (surface) => {
      const close = vi.fn();
      const data = { preview: 'A sample message' };
      TestBed.configureTestingModule({
        imports: [ReportMessagePicker],
        providers: [
          provideZonelessChangeDetection(),
          ...(surface === 'sheet'
            ? [
                { provide: MAT_BOTTOM_SHEET_DATA, useValue: data },
                { provide: MatBottomSheetRef, useValue: { dismiss: close } },
              ]
            : [
                { provide: MAT_DIALOG_DATA, useValue: data },
                { provide: MatDialogRef, useValue: { close } },
              ]),
        ],
      });
      const fixture = TestBed.createComponent(ReportMessagePicker);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const submit = host.querySelector<HTMLButtonElement>('button[type=submit]')!;
      expect(submit.disabled).toBe(true);
      host.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      expect(close).not.toHaveBeenCalled();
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
      expect(close).toHaveBeenCalledExactlyOnceWith(undefined);
      host.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      expect(close).toHaveBeenLastCalledWith('UNSAFE_CONTENT');
    },
  );
});
