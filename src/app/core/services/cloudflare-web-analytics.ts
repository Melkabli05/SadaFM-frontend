const PRODUCTION_HOST = 'sadafm.com';
const BEACON_ID = 'cloudflare-web-analytics';

export function loadCloudflareWebAnalytics(document: Document, token?: string): void {
  const location = document.defaultView?.location;
  if (!token || !location || location.hostname !== PRODUCTION_HOST) return;
  if (document.getElementById(BEACON_ID)) return;

  // Do not load RUM on the OAuth return document. This keeps the callback
  // URL out of client-side measurements even before Auth0 cleans it up.
  const params = new URLSearchParams(location.search);
  if (params.has('code') || params.has('state') || params.has('error')) return;

  const beacon = document.createElement('script');
  beacon.id = BEACON_ID;
  beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  beacon.defer = true;
  beacon.dataset['cfBeacon'] = JSON.stringify({ token });
  document.head.append(beacon);
}
