import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { NATIVE_APP_ID, nativeAuthCallbackUri } from './native.constants';
import { processNativeAuthCallback, type NativeAuthCallbackClient } from './native-auth-callback';

describe('native Auth0 callback handling', () => {
  const domain = 'tenant.example.auth0.com';
  const callbackUri = nativeAuthCallbackUri(domain);

  it('builds the registered custom-scheme callback URI', () => {
    expect(callbackUri).toBe(`sadafm://${domain}/capacitor/${NATIVE_APP_ID}/callback`);
  });

  it('delegates a valid code and state response to Auth0 and closes the browser', async () => {
    const url = `${callbackUri}?code=authorization-code&state=transaction-state`;
    const auth: NativeAuthCallbackClient = {
      handleRedirectCallback: vi.fn(() => of({})),
    };
    const closeBrowser = vi.fn(async () => undefined);

    expect(processNativeAuthCallback(url, domain, auth, closeBrowser)).toBe(true);
    await vi.waitFor(() => expect(closeBrowser).toHaveBeenCalledOnce());
    expect(auth.handleRedirectCallback).toHaveBeenCalledWith(url);
  });

  it('closes the browser after the SDK rejects a mismatched transaction state', async () => {
    const url = `${callbackUri}?code=authorization-code&state=unexpected-state`;
    const auth: NativeAuthCallbackClient = {
      handleRedirectCallback: vi.fn((rawUrl: string) => {
        const state = new URL(rawUrl).searchParams.get('state');
        return state === 'stored-state' ? of({}) : throwError(() => new Error('Invalid state'));
      }),
    };
    const closeBrowser = vi.fn(async () => undefined);

    expect(processNativeAuthCallback(url, domain, auth, closeBrowser)).toBe(true);
    await vi.waitFor(() => expect(closeBrowser).toHaveBeenCalledOnce());
    expect(auth.handleRedirectCallback).toHaveBeenCalledWith(url);
  });

  it('ignores a callback with an unknown scheme or path', () => {
    const auth: NativeAuthCallbackClient = { handleRedirectCallback: vi.fn(() => of({})) };
    const closeBrowser = vi.fn(async () => undefined);

    expect(
      processNativeAuthCallback(
        `https://${domain}/rooms/123?code=authorization-code&state=transaction-state`,
        domain,
        auth,
        closeBrowser,
      ),
    ).toBe(false);
    expect(auth.handleRedirectCallback).not.toHaveBeenCalled();
    expect(closeBrowser).not.toHaveBeenCalled();
  });
});
