import { isPrivateMessagingPath } from './private-messaging-path';

describe('private messaging telemetry exclusion', () => {
  it.each([
    '/chats',
    '/chats/5dba3a2a-a812-46b4-ae8c-e58180975721?view=requests',
    'https://sadafm.com/api/v1/conversations/privacy',
    '/api/v1/message-requests/page',
    '/api/v1/dm/messages/id/media-url',
    'wss://sadafm.com/api/ws/chat',
    'wss://sadafm-user-service.onrender.com/ws/chat',
  ])('recognizes %s', (url) => expect(isPrivateMessagingPath(url)).toBe(true));

  it.each([
    '/people',
    '/api/v1/rooms',
    '/api/v1/notifications',
    '/api/v1/conversations-extra',
    '/api/v1/dm-other',
  ])('preserves existing telemetry for %s', (url) =>
    expect(isPrivateMessagingPath(url)).toBe(false),
  );
});
