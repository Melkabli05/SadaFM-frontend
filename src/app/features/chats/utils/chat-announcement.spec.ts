import { describeChatUpdate } from './chat-announcement';

describe('describeChatUpdate', () => {
  it('uses the participant name only for a single incoming message', () => {
    expect(describeChatUpdate(1, 'Jilali  2')).toBe('New message from Jilali 2');
    expect(describeChatUpdate(3, 'Jilali')).toBe('3 new messages');
    expect(describeChatUpdate(0, 'Jilali')).toBe('');
  });

  it('combines delivery and incoming changes without speaking message content', () => {
    expect(describeChatUpdate(2, undefined, { kind: 'VOICE', status: 'failed' })).toBe(
      'Voice message not sent. Retry available. 2 new messages',
    );
    expect(describeChatUpdate(0, undefined, { kind: 'VOICE', status: 'sent' })).toBe(
      'Voice message sent',
    );
    expect(describeChatUpdate(0, undefined, { kind: 'TEXT', status: 'unknown' })).toBe(
      'Delivery not confirmed',
    );
  });
});
