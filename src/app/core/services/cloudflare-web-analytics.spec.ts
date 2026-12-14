import { beforeEach, describe, expect, it } from 'vitest';
import { loadCloudflareWebAnalytics } from './cloudflare-web-analytics';

describe('Cloudflare Web Analytics', () => {
  let target: Document;
  function at(url: string): Document {
    Object.defineProperty(target, 'defaultView', { value: { location: new URL(url) }, configurable: true });
    return target;
  }

  beforeEach(() => {
    target = document.implementation.createHTMLDocument();
  });

  it('loads one Cloudflare beacon on the production host', () => {
    const origin = at('https://sadafm.com/rooms');
    loadCloudflareWebAnalytics(origin, 'test-token');
    loadCloudflareWebAnalytics(origin, 'test-token');
    const scripts = origin.head.querySelectorAll('script');
    expect(scripts).toHaveLength(1);
    expect(scripts.item(0)?.src).toBe('https://static.cloudflareinsights.com/beacon.min.js');
    expect(scripts.item(0)?.dataset['cfBeacon']).toBe('{"token":"test-token"}');
  });

  it('skips preview, missing token and OAuth callback URLs', () => {
    loadCloudflareWebAnalytics(at('https://sadafm-frontend.melkabli05.workers.dev/'), 'test-token');
    loadCloudflareWebAnalytics(at('https://sadafm.com/'));
    loadCloudflareWebAnalytics(at('https://sadafm.com/?code=synthetic&state=synthetic'), 'test-token');
    loadCloudflareWebAnalytics(at('https://sadafm.com/?error=access_denied'), 'test-token');
    expect(target.head.querySelectorAll('script')).toHaveLength(0);
  });
});
