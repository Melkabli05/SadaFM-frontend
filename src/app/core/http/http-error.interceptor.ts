import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError } from 'rxjs';
import { GoogleAnalyticsService } from '../services/google-analytics';
import { isPrivateMessagingPath } from './private-messaging-path';
import { SessionExpiryHandler } from './session-expiry';

const problemMessages = new Map<string, string>([
  ['urn:SadaFM:user:problem:user-not-found', 'Profile not found.'],
  [
    'urn:SadaFM:user:problem:no-learning-language',
    'Add a language you’re learning to see matches.',
  ],
  [
    'urn:SadaFM:live-communication:problem:voice-room-not-found',
    'This room isn’t open anymore.',
  ],
  ['urn:SadaFM:live-communication:problem:already-on-stage', 'Already on stage.'],
  [
    'urn:SadaFM:live-communication:problem:stage-invite-already-pending',
    'Invite already sent.',
  ],
  [
    'urn:SadaFM:live-communication:problem:stage-invite-not-found',
    'This invite expired or was canceled.',
  ],
  [
    'urn:SadaFM:live-communication:problem:kicked-from-room',
    'You were removed from this room.',
  ],
  [
    'urn:SadaFM:live-communication:problem:not-a-participant',
    'They left the room.',
  ],
  [
    'urn:SadaFM:live-communication:problem:comment-not-found',
    'Message not found.',
  ],
  [
    'urn:SadaFM:live-communication:problem:media-server-error',
    'Audio connection failed. Try again.',
  ],
  [
    'urn:SadaFM:live-communication:problem:media-server-unreachable',
    "Audio isn't available right now. Try again soon.",
  ],
  [
    'urn:SadaFM:proxy:problem:upstream-unavailable',
    "SadaFM isn't responding right now. Try again in a bit.",
  ],
]);

function isPlainObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readProp(target: object | undefined, key: string): unknown {
  return target ? Reflect.get(target, key) : undefined;
}

function readBody(body: unknown): object | undefined {
  if (typeof body !== 'string') return isPlainObject(body) ? body : undefined;
  try {
    const parsed: unknown = JSON.parse(body);
    return isPlainObject(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function messageFor(response: HttpErrorResponse, type: string, detail: string): string {
  const mapped = problemMessages.get(type);
  if (mapped) return mapped;
  if (type === 'urn:SadaFM:live-communication:problem:stage-full' && !detail) {
    return 'Stage is full right now.';
  }
  if (
    type === 'urn:SadaFM:live-communication:problem:not-in-room' &&
    detail.includes('has not joined room')
  ) {
    return 'You left this room. Rejoin to continue.';
  }
  const event = isPlainObject(response.error) ? response.error : undefined;
  if (
    response.status === 408 ||
    response.status === 504 ||
    (response.status === 0 &&
      (readProp(event, 'name') === 'TimeoutError' || readProp(event, 'type') === 'timeout'))
  ) {
    return 'Timed out. Try again.';
  }
  switch (response.status) {
    case 401:
      return 'Sign in to continue.';
    case 403:
      return detail || "You can't do that here.";
    case 404:
      return detail || "We couldn't find that.";
    case 429: {
      const retry = response.headers.get('Retry-After');
      const seconds = retry && /^\d+$/.test(retry) ? Number(retry) : 0;
      if (seconds > 0) return `Too many tries. Wait ${seconds}s.`;
      return detail || 'Slow down and try again in a bit.';
    }
    default:
      if (response.status === 0) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          return "You're offline. Check your connection and try again.";
        }
        return "Can't reach SadaFM right now. Try again soon.";
      }
      if (response.status >= 500) {
        return "Can't reach SadaFM right now. Try again soon.";
      }
      return detail || 'Something went wrong.';
  }
}

export class ApiError extends Error {
  readonly type: string;
  readonly status: number;
  readonly statusText: string;

  constructor(response: HttpErrorResponse) {
    const body = readBody(response.error);
    const rawType = readProp(body, 'type');
    const type = typeof rawType === 'string' ? rawType : 'about:blank';
    const detail = [
      readProp(body, 'detail'),
      readProp(body, 'message'),
      readProp(body, 'title'),
    ].find((value): value is string => typeof value === 'string' && value.trim().length > 0);
    super(messageFor(response, type, detail ?? ''), { cause: response });
    this.type = type;
    this.status = response.status;
    this.statusText = response.statusText;
  }
}

export const httpErrorInterceptor: HttpInterceptorFn = (request, next) => {
  const sessionExpiry = inject(SessionExpiryHandler);
  const analytics = inject(GoogleAnalyticsService);

  return next(request).pipe(
    catchError((error: unknown) => {
      if (
        isAuthSessionError(error) ||
        (error instanceof HttpErrorResponse &&
          error.status === 401 &&
          request.headers.has('Authorization'))
      ) {
        sessionExpiry.handle();
      }
      // Only server-side and network failures count: 4xx responses
      // (validation, expired sessions, missing resources) are expected app
      // behaviour, not errors. No Router here on purpose — injecting it
      // into an interceptor risks a Router/HttpClient cycle — so the page
      // path comes from location instead. Never the error detail/message:
      // those can contain user text.
      if (error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 500) && !isPrivateMessagingPath(request.url)) {
        const apiError = new ApiError(error);
        const pagePath = typeof window !== 'undefined' ? window.location.pathname : '';
        analytics.sendEvent('app_error', {
          error_type: apiError.type,
          error_status: apiError.status,
          ...(pagePath ? { page_path: pagePath } : {}),
        });
        throw apiError;
      }
      throw error instanceof HttpErrorResponse ? new ApiError(error) : error;
    }),
  );
};

const AUTH_SESSION_ERROR_RE =
  /missing refresh token|login_required|consent_required|interaction_required|invalid_grant/i;

export function isAuthSessionError(error: unknown): boolean {
  if (error instanceof Error) {
    return AUTH_SESSION_ERROR_RE.test(error.message);
  }
  if (isPlainObject(error)) {
    const code = readProp(error, 'error');
    const description = readProp(error, 'error_description');
    return (
      (typeof code === 'string' && AUTH_SESSION_ERROR_RE.test(code)) ||
      (typeof description === 'string' && AUTH_SESSION_ERROR_RE.test(description))
    );
  }
  return false;
}

export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message) {
    return error.message;
  }
  if (isAuthSessionError(error)) {
    return 'You were signed out. Sign in again.';
  }
  return fallback;
}
