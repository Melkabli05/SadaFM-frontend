import { buildApiUrl, normalizeApiBaseUrl } from './api-base-url.token';

describe('API URL construction', () => {
  it('normalizes trailing slashes and builds paths from relative and absolute bases', () => {
    expect(normalizeApiBaseUrl('  /api///  ')).toBe('/api');
    expect(buildApiUrl('/api/', '/v1/users/me')).toBe('/api/v1/users/me');
    expect(buildApiUrl('https://sadafm.com/api/', 'v1/notifications/stream')).toBe(
      'https://sadafm.com/api/v1/notifications/stream',
    );
  });
});
