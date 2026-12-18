import { acceptsMessagingNotice, type MessagingContext } from './messaging-attention.service';

describe('F-09 foreground attention', () => {
  const notice = { kind: 'MESSAGE', conversationId: 'thread' } as const;
  const elsewhere = { surface: 'OTHER', voice: 'NONE' } satisfies MessagingContext;

  it('suppresses notices outside the foreground, inside the inbox or current thread, and while speaking', () => {
    expect(acceptsMessagingNotice(elsewhere, false, notice)).toBe(false);
    expect(acceptsMessagingNotice({ ...elsewhere, surface: 'INBOX' }, true, notice)).toBe(false);
    expect(acceptsMessagingNotice({ ...elsewhere, conversationId: 'thread' }, true, notice)).toBe(
      false,
    );
    expect(acceptsMessagingNotice({ ...elsewhere, voice: 'SPEAKING' }, true, notice)).toBe(false);
    expect(acceptsMessagingNotice(elsewhere, true, notice)).toBe(true);
  });

  it('keeps request and private-message preferences independent', () => {
    const preferences = { privateMessages: false, messageRequests: true };
    expect(acceptsMessagingNotice(elsewhere, true, notice, preferences)).toBe(false);
    expect(
      acceptsMessagingNotice(elsewhere, true, { ...notice, kind: 'REQUEST' }, preferences),
    ).toBe(true);
  });
});
