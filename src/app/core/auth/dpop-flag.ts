/**
 * Per-browser DPoP opt-in flag. Default OFF: production keeps plain Bearer
 * until a browser explicitly enables DPoP with `?dpop=1` (persisted in
 * localStorage `sadafm_dpop=1`); `?dpop=0` clears it. Lets Mohamed test
 * DPoP-bound sign-in on his own browser without affecting real users.
 */
const DPOP_FLAG_KEY = 'sadafm_dpop';

/** Applies `?dpop=1` / `?dpop=0` from the current URL. Browser-only, SSR-safe. */
export function applyDpopQueryParam(): void {
  try {
    if (typeof window === 'undefined') return;
    const value = new URLSearchParams(window.location.search).get('dpop');
    if (value === '1') window.localStorage.setItem(DPOP_FLAG_KEY, '1');
    else if (value === '0') window.localStorage.removeItem(DPOP_FLAG_KEY);
  } catch {
    // localStorage unavailable (private mode / SSR): flag stays off.
  }
}

export function isDpopFlagEnabled(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(DPOP_FLAG_KEY) === '1';
  } catch {
    return false;
  }
}
