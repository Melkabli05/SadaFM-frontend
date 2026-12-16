import { acceptsMessagingNotice, type MessagingContext } from './messaging-attention.service';

describe('foreground chat attention', () => {
  const other: MessagingContext = { surface: 'OTHER', voice: 'NONE' };
  const message = { kind: 'MESSAGE', conversationId: 'target' } as const;

  it('notifies only the visible and focused tab', () => {
    expect(acceptsMessagingNotice(other, false, message)).toBe(false);
    expect(acceptsMessagingNotice(other, true, message)).toBe(true);
  });

  it('does not interrupt the inbox, current thread, or open microphone', () => {
    expect(acceptsMessagingNotice({ ...other, surface: 'INBOX' }, true, message)).toBe(false);
    expect(
      acceptsMessagingNotice(
        { ...other, surface: 'CHAT', conversationId: 'target' },
        true,
        message,
      ),
    ).toBe(false);
    expect(
      acceptsMessagingNotice(
        { ...other, surface: 'CHAT', conversationId: 'another' },
        true,
        message,
      ),
    ).toBe(true);
    expect(acceptsMessagingNotice({ ...other, voice: 'SPEAKING' }, true, message)).toBe(false);
    expect(acceptsMessagingNotice({ ...other, voice: 'LISTENING' }, true, message)).toBe(true);
  });
});
