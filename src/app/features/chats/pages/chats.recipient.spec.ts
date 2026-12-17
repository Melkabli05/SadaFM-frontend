import { fromEvent, map } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ChatsPage } from './chats.page';

describe('ChatsPage recipient overlay', () => {
  function setup(mobile: boolean) {
    let account = 'self';
    const event = new EventTarget();
    const dismissed = fromEvent<CustomEvent>(event, 'close').pipe(map(({ detail }) => detail));
    const signalClose = (person?: unknown) =>
      event.dispatchEvent(new CustomEvent('close', { detail: person }));
    const dismiss = vi.fn();
    const sheetOpen = vi.fn(() => ({ afterDismissed: () => dismissed, dismiss }));
    const dialogOpen = vi.fn(() => ({ afterClosed: () => dismissed, close: dismiss }));
    const navigate = vi.fn();
    const picker = { open: vi.fn(), close: vi.fn(), canSelect: vi.fn(() => true) };
    const recent = { id: 'recent', displayName: 'Recent' };
    const template = {};
    const page: ChatsPage = Object.assign(Object.create(ChatsPage.prototype), {
      store: {
        accountId: () => account,
        recentInbox: () => [
          { participant: recent, status: 'ACTIVE' },
          { participant: { id: 'hidden' }, status: 'RESTRICTED' },
        ],
      },
      recipientPicker: picker,
      recipientPickerTemplate: () => template,
      breakpoints: { isMatched: () => mobile },
      bottomSheet: { open: sheetOpen },
      dialog: { open: dialogOpen },
      destroyRef: { destroyed: false },
      inboxByParticipant: () =>
        new Map([['recent', { status: 'ACTIVE', conversationId: 'existing' }]]),
      inboxParams: () => ({}),
      router: { navigate },
    });
    return {
      page,
      sheetOpen,
      dialogOpen,
      dismiss,
      navigate,
      picker,
      recent,
      template,
      signalClose,
      setAccount: (value: string) => {
        account = value;
      },
    };
  }

  it('uses a Material sheet on mobile and routes an existing conversation only after dismissal', async () => {
    const s = setup(true);
    s.page.chooseRecipient();
    s.page.chooseRecipient();
    expect(s.sheetOpen).toHaveBeenCalledOnce();
    expect(s.sheetOpen).toHaveBeenCalledWith(
      s.template,
      expect.objectContaining({
        panelClass: 'sada-people-picker-sheet',
        autoFocus: 'dialog',
        ariaLabel: 'New message',
      }),
    );
    expect(s.dialogOpen).not.toHaveBeenCalled();
    expect(s.picker.open).toHaveBeenCalledExactlyOnceWith('self', [s.recent]);
    s.page.selectRecipient(s.recent);
    expect(s.dismiss).toHaveBeenCalledWith(s.recent);
    expect(s.navigate).not.toHaveBeenCalled();
    s.signalClose(s.recent);
    await Promise.resolve();
    expect(s.navigate).toHaveBeenCalledWith(['/chats', 'existing'], { queryParams: {} });
  });

  it('opens a desktop dialog and ignores a result from a previous account', async () => {
    const s = setup(false);
    s.page.chooseRecipient();
    expect(s.dialogOpen).toHaveBeenCalledWith(
      s.template,
      expect.objectContaining({
        autoFocus: 'input[type="search"]',
      }),
    );
    expect(s.sheetOpen).not.toHaveBeenCalled();
    s.setAccount('another account');
    s.signalClose(s.recent);
    await Promise.resolve();
    expect(s.picker.close).toHaveBeenCalled();
    expect(s.navigate).not.toHaveBeenCalled();
  });
});
