import { HttpErrorResponse } from '@angular/common/http';

const problemMessages = new Map<string, string>([
  ['urn:SadaFM:user:problem:user-not-found', 'Profile not found.'],
  [
    'urn:SadaFM:user:problem:no-learning-language',
    'Add a language you’re learning to see matches.',
  ],
  ['urn:SadaFM:live-communication:problem:voice-room-not-found', 'This room isn’t open anymore.'],
  ['urn:SadaFM:live-communication:problem:already-on-stage', 'Already on stage.'],
  ['urn:SadaFM:live-communication:problem:stage-invite-already-pending', 'Invite already sent.'],
  [
    'urn:SadaFM:live-communication:problem:stage-invite-not-found',
    'This invite expired or was canceled.',
  ],
  ['urn:SadaFM:live-communication:problem:kicked-from-room', 'You were removed from this room.'],
  ['urn:SadaFM:live-communication:problem:not-a-participant', 'They left the room.'],
  ['urn:SadaFM:live-communication:problem:comment-not-found', 'Message not found.'],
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

export function isPlainObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readProp(target: object | undefined, key: string): unknown {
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

function messageFor(
  response: HttpErrorResponse,
  type: string,
  detail: string | undefined,
  privateDm: boolean,
): string | undefined {
  const mapped = problemMessages.get(type);
  if (mapped) return mapped;
  if (!privateDm) {
    if (type === 'urn:SadaFM:live-communication:problem:stage-full' && !detail)
      return 'Stage is full right now.';
    if (
      type === 'urn:SadaFM:live-communication:problem:not-in-room' &&
      detail?.includes('has not joined room')
    )
      return 'You left this room. Rejoin to continue.';
  }

  const status = response.status;
  const event = status === 0 && isPlainObject(response.error) ? response.error : undefined;
  if (
    status === 408 ||
    status === 504 ||
    readProp(event, 'name') === 'TimeoutError' ||
    readProp(event, 'type') === 'timeout'
  )
    return 'Timed out. Try again.';

  switch (status) {
    case 0:
      return typeof navigator !== 'undefined' && navigator.onLine === false
        ? "You're offline. Check your connection and try again."
        : "Can't reach SadaFM right now. Try again soon.";
    case 401:
      return 'Sign in to continue.';
    case 403:
      return detail || (privateDm ? 'Messaging unavailable.' : "You can't do that here.");
    case 404:
      return detail || (privateDm ? 'We couldn’t find that.' : "We couldn't find that.");
    case 429: {
      const retry = response.headers.get('Retry-After') ?? '';
      const numeric = privateDm ? /^[1-9][0-9]{0,3}$/.test(retry) : /^\d+$/.test(retry);
      if (numeric && Number(retry) > 0) return `Too many tries. Wait ${Number(retry)}s.`;
      return (
        detail ||
        (privateDm ? 'Too many requests. Try again shortly.' : 'Slow down and try again in a bit.')
      );
    }
    default:
      if (status >= 500) return "Can't reach SadaFM right now. Try again soon.";
      return privateDm ? undefined : detail || 'Something went wrong.';
  }
}

export interface HttpProblem {
  readonly type: string;
  readonly status: number;
}

function privateProblemType(rawType: unknown): string {
  if (typeof rawType !== 'string' || rawType.length > 240) return 'about:blank';
  try {
    const url = new URL(rawType);
    if (
      (url.protocol === 'https:' || url.protocol === 'urn:') &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    )
      return rawType;
  } catch {
    /* Unknown problem identifiers have no UI meaning. */
  }
  return 'about:blank';
}

const PROBLEM_DOCUMENT = /^application\/problem\+json(?:\s*;|$)/i;

export class ApiError extends Error {
  readonly type: string;
  readonly status: number;
  readonly statusText: string;
  readonly summary: string | undefined;

  constructor(response: HttpErrorResponse, redactPrivateDm = false) {
    const problemDocument =
      !redactPrivateDm || PROBLEM_DOCUMENT.test(response.headers.get('Content-Type') ?? '');
    // Ordinary DM failures have no displayable body. The one legacy exception is a known
    // request-limit code returned by the backend as a 403.
    const body = problemDocument || response.status === 403 ? readBody(response.error) : undefined;
    const rawType = problemDocument ? readProp(body, 'type') : undefined;
    const type = redactPrivateDm
      ? privateProblemType(rawType)
      : typeof rawType === 'string'
        ? rawType
        : 'about:blank';
    const detail = redactPrivateDm
      ? undefined
      : ['detail', 'message', 'title']
          .map((key) => readProp(body, key))
          .find((value): value is string => typeof value === 'string' && value.trim().length > 0);
    const pendingRequest =
      redactPrivateDm &&
      response.status === 403 &&
      ['code', 'detail', 'message'].some((key) => readProp(body, key) === 'REQUEST_PENDING_LIMIT');
    const summary = pendingRequest
      ? 'Wait for this person to accept your message request.'
      : messageFor(response, type, detail, redactPrivateDm);
    super(summary ?? 'Something went wrong.', redactPrivateDm ? undefined : { cause: response });
    this.summary = summary;
    this.type = type;
    this.status = response.status;
    this.statusText = redactPrivateDm ? '' : response.statusText;
  }
}

/** Read the interceptor's normalized error; never parse an HTTP response in a feature. */
export function describeHttpFailure(
  error: unknown,
  fallback: string,
): {
  readonly message: string;
  readonly problem?: HttpProblem;
} {
  if (!(error instanceof ApiError)) return { message: fallback };
  return {
    message: error.summary ?? fallback,
    problem: { type: error.type, status: error.status },
  };
}
