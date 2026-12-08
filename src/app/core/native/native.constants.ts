export const NATIVE_APP_ID = 'com.sadafm.app';
export const NATIVE_APP_NAME = 'SadaFM';
export const NATIVE_URL_SCHEME = 'sadafm';

const AUTH_CALLBACK_PATH = `/capacitor/${NATIVE_APP_ID}/callback`;

function normalizedAuthDomain(domain: string): string {
  return domain
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
    .toLowerCase();
}

export function nativeAuthCallbackUri(domain: string): string {
  return `${NATIVE_URL_SCHEME}://${normalizedAuthDomain(domain)}${AUTH_CALLBACK_PATH}`;
}

export function isNativeAuthCallbackUri(rawUrl: string, domain: string): boolean {
  try {
    const url = new URL(rawUrl);
    return (
      url.protocol === `${NATIVE_URL_SCHEME}:` &&
      url.hostname === normalizedAuthDomain(domain) &&
      url.pathname === AUTH_CALLBACK_PATH
    );
  } catch {
    return false;
  }
}

export function hasNativeAuthResponse(rawUrl: string): boolean {
  try {
    const params = new URL(rawUrl).searchParams;
    return params.has('state') && (params.has('code') || params.has('error'));
  } catch {
    return false;
  }
}
