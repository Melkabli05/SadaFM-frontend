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
