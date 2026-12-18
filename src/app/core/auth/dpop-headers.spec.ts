import { resolveDpopRequestUrl } from './dpop-headers';

describe('resolveDpopRequestUrl', () => {
  const development = {
    production: false,
    userServiceOrigin: 'https://users.example.test',
    voiceServiceOrigin: 'https://voice.example.test',
  } as const;

  it('signs user-service requests for the Render upstream while using the local proxy', () => {
    expect(
      resolveDpopRequestUrl('/api/v1/users/search?q=amira', development, 'http://localhost:4200'),
    ).toBe('https://users.example.test/api/v1/users/search?q=amira');
  });

  it.each([
    '/api/v1/conversations/privacy',
    '/api/v1/message-requests/page',
    '/api/v1/dm/conversations/thread/changes?afterSequence=7',
  ])('signs private messaging request %s for the user service', (path) => {
    expect(resolveDpopRequestUrl(path, development, 'http://localhost:4200')).toBe(
      'https://users.example.test' + path,
    );
  });

  it('signs voice-service requests for the Render upstream while using the local proxy', () => {
    expect(resolveDpopRequestUrl('/api/v1/voice-rooms', development, 'http://localhost:4200')).toBe(
      'https://voice.example.test/api/v1/voice-rooms',
    );
  });

  it('routes internal notification requests to the voice service', () => {
    expect(
      resolveDpopRequestUrl(
        '/api/v1/notifications/internal/rooms',
        development,
        'http://localhost:4200',
      ),
    ).toBe('https://voice.example.test/api/v1/notifications/internal/rooms');
  });

  it('keeps production proofs bound to the browser-visible origin', () => {
    expect(
      resolveDpopRequestUrl(
        '/api/v1/users/me',
        { ...development, production: true },
        'https://sadafm.com',
      ),
    ).toBe('https://sadafm.com/api/v1/users/me');
  });
});
