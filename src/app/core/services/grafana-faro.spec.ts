import type { TransportItem } from '@grafana/faro-web-sdk';
import {
  authFunnelProvider,
  faroCollectorIgnorePattern,
  hashFaroUserId,
  isAllowedFaroHost,
  resolveFaroCollectorUrl,
  sanitizeFaroUrl,
  scrubFaroItem,
} from './grafana-faro';

describe('Grafana Faro helpers', () => {
  it('allows diagnostics on loopback only, not on deployed hosts', () => {
    expect(isAllowedFaroHost('sadafm.com')).toBe(false);
    expect(isAllowedFaroHost('www.sadafm.com')).toBe(false);
    expect(isAllowedFaroHost('jtalk-mocha.vercel.app')).toBe(false);
    expect(isAllowedFaroHost('localhost')).toBe(true);
    expect(isAllowedFaroHost('127.0.0.1')).toBe(true);
    expect(isAllowedFaroHost('evil.example.com')).toBe(false);
    expect(isAllowedFaroHost('sadafm.com.evil.example.com')).toBe(false);
  });

  it('stays disabled without a collector URL', () => {
    expect(resolveFaroCollectorUrl('', '')).toBeNull();
    expect(resolveFaroCollectorUrl('   ', 'app-key')).toBeNull();
    expect(resolveFaroCollectorUrl('not a url', '')).toBeNull();
    expect(resolveFaroCollectorUrl('http://collector.example.com/collect/key', '')).toBeNull();
  });

  it('accepts the Grafana wizard URL with the app key already embedded', () => {
    const url = 'https://faro-collector-us-central-0.grafana.net/collect/abc123';
    expect(resolveFaroCollectorUrl(url, '')).toBe(url + '?ngsw-bypass=1');
    // A separate key must not be appended twice.
    expect(resolveFaroCollectorUrl(url, 'other-key')).toBe(url + '?ngsw-bypass=1');
  });

  it('appends a separately configured app key to a bare /collect URL', () => {
    expect(
      resolveFaroCollectorUrl('https://faro-collector-eu-west-0.grafana.net/collect', 'abc123'),
    ).toBe('https://faro-collector-eu-west-0.grafana.net/collect/abc123?ngsw-bypass=1');
    expect(resolveFaroCollectorUrl('http://localhost:12347/collect', '')).toBe(
      'http://localhost:12347/collect?ngsw-bypass=1',
    );
  });

  it('bypasses the Angular worker without dropping collector parameters or introducing a header', () => {
    const endpoint = resolveFaroCollectorUrl(
      'https://collector.example.com/collect?region=eu&ngsw-bypass=old#ignored',
      'app-key',
    );
    expect(endpoint).toBe(
      'https://collector.example.com/collect/app-key?region=eu&ngsw-bypass=1',
    );
  });

  it('excludes collector timings without excluding other requests', () => {
    const endpoint = 'https://collector.example.com/collect/a.b';
    const collectorUrl = endpoint + '?region=eu&ngsw-bypass=1';
    const ignored = faroCollectorIgnorePattern(collectorUrl);

    // Faro's resource observer uses String.match, not string equality.
    expect(collectorUrl.match(ignored)).not.toBeNull();
    expect(endpoint.match(ignored)).not.toBeNull();
    expect((endpoint + '?ngsw-bypass=1').match(ignored)).not.toBeNull();
    expect((endpoint + '-other?ngsw-bypass=1').match(ignored)).toBeNull();
    expect('https://collector.example.com/collect/axb'.match(ignored)).toBeNull();
    expect('https://collector.example.com/api/v1/users'.match(ignored)).toBeNull();
    expect('https://other.example.com/collect/a.b'.match(ignored)).toBeNull();
  });

  it('drops query strings and fragments from URLs', () => {
    expect(sanitizeFaroUrl('https://sadafm.com/rooms?code=secret&state=x#top')).toBe(
      'https://sadafm.com/rooms',
    );
  });

  it('scrubs user PII, page query strings and secret-shaped payload strings', () => {
    const item = {
      type: 'exception',
      meta: {
        user: { id: 'u-1', email: 'a@example.com', username: 'amina', hash: 'deadbeef' },
        page: { url: 'https://sadafm.com/callback?code=secret&state=x' },
      },
      payload: {
        value: 'failed for a@example.com with Bearer abc.def.ghi',
        context: { url: 'https://sadafm.com/room/1?token=secret' },
      },
    } as unknown as TransportItem;

    const scrubbed = scrubFaroItem(item);
    expect(scrubbed.meta.user).toEqual({ hash: 'deadbeef' });
    expect(scrubbed.meta.page?.url).toBe('https://sadafm.com/callback');
    const payload = scrubbed.payload as unknown as {
      value: string;
      context: { url: string };
    };
    expect(payload.value).not.toContain('a@example.com');
    expect(payload.value).not.toContain('abc.def.ghi');
    expect(payload.context.url).toBe('https://sadafm.com/room/1');
  });

  it('maps auth providers into the bounded funnel set', () => {
    expect(authFunnelProvider('google-oauth2|1234567890')).toBe('google');
    expect(authFunnelProvider('google-oauth2')).toBe('google');
    expect(authFunnelProvider('auth0|64f000000000000000000000')).toBe('password');
    expect(authFunnelProvider('Username-Password-Authentication')).toBe('password');
    expect(authFunnelProvider('github|123')).toBe('other');
    expect(authFunnelProvider('')).toBe('unknown');
    expect(authFunnelProvider(null)).toBe('unknown');
    expect(authFunnelProvider(undefined)).toBe('unknown');
  });

  it('hashes the opaque user id instead of sending it raw', async () => {
    const hash = await hashFaroUserId('u-123');
    expect(hash).toMatch(/^[0-9a-f]{32}$/);
    expect(hash).not.toContain('u-123');
    expect(await hashFaroUserId('u-123')).toBe(hash);
    expect(await hashFaroUserId('u-456')).not.toBe(hash);
  });
});

