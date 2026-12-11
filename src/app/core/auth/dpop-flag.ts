/**
 * DPoP is ON by default for all browsers (verified 2026-12-11: fresh
 * Google sign-in, profile/rooms/notifications, reload survival).
 * `?dpop=0` opts a browser out (persisted `sadafm_dpop=0`) as an
 * emergency escape hatch; `?dpop=1` clears the opt-out.
 */
const DPOP_FLAG_KEY = 'sadafm_dpop';

/** Applies `?dpop=1` / `?dpop=0` from the current URL. Browser-only, SSR-safe. */
export function applyDpopQueryParam(): void {
  try {
    if (typeof window === 'undefined') return;
    const value = new URLSearchParams(window.location.search).get('dpop');
    if (value === '1') window.localStorage.removeItem(DPOP_FLAG_KEY);
    else if (value === '0') window.localStorage.setItem(DPOP_FLAG_KEY, '0');
  } catch {
    // localStorage unavailable (private mode / SSR): DPoP stays on.
  }
}

export function isDpopFlagEnabled(): boolean {
  try {
    return typeof window === 'undefined' || window.localStorage.getItem(DPOP_FLAG_KEY) !== '0';
  } catch {
    return true;
  }
}
