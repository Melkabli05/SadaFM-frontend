import { acceptsMessagingNotice, type MessagingContext } from './messaging-attention.service';

describe('F-09 foreground attention', () => {
  const notice = { kind: 'MESSAGE', conversationId: 'thread' } as const;
  const elsewhere = { surface: 'OTHER', voice: 'NONE' } satisfies MessagingContext;

  it('suppresses notices outside the foreground, inside the inbox, a live room, or the current thread, and while speaking', () => {
    expect(acceptsMessagingNotice(elsewhere, false, notice)).toBe(false);
    expect(acceptsMessagingNotice({ ...elsewhere, surface: 'INBOX' }, true, notice)).toBe(false);
    expect(
      acceptsMessagingNotice({ ...elsewhere, surface: 'ROOM', voice: 'LISTENING' }, true, notice),
    ).toBe(false);
    expect(acceptsMessagingNotice({ ...elsewhere, conversationId: 'thread' }, true, notice)).toBe(
      false,
    );
    expect(acceptsMessagingNotice({ ...elsewhere, voice: 'SPEAKING' }, true, notice)).toBe(false);
    expect(acceptsMessagingNotice(elsewhere, true, notice)).toBe(true);
  });

  it('uses a badge only for requests and honors the private-message toggle for toasts', () => {
    const preferences = { privateMessages: false };
    expect(acceptsMessagingNotice(elsewhere, true, notice, preferences)).toBe(false);
    expect(acceptsMessagingNotice(elsewhere, true, { ...notice, kind: 'REQUEST' })).toBe(false);
  });
});
