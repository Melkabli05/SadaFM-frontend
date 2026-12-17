import {
  EMPTY,
  type Observable,
  catchError,
  defer,
  distinctUntilChanged,
  endWith,
  fromEvent,
  map,
  merge,
  repeat,
  shareReplay,
  startWith,
  takeUntil,
  takeWhile,
  timeout,
  timer,
} from 'rxjs';
import type { RoomsApi } from './rooms-api';
import {
  MAX_AVAILABILITY_ROOMS,
  ROOMS_RECONNECT_BASE_DELAY_MS,
  ROOMS_RECONNECT_POLL_DELAY_MS,
  ROOMS_SSE_FIRST_EVENT_TIMEOUT_MS,
  ROOMS_SSE_IDLE_TIMEOUT_MS,
} from '../constants/rooms.constants';

const INVITATION_CHECKING_MS = 6_000;

export const sameRoomIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, index) => id === b[index]);

/** Watch nearby invitations first when the loaded history exceeds the bounded batch. */
export function selectAvailabilityRoomIds(
  newest: readonly string[],
  nearby: readonly string[],
): string[] {
  const current = new Set(newest);
  return [...new Set([...nearby.filter((id) => current.has(id)), ...newest])]
    .slice(0, MAX_AVAILABILITY_ROOMS)
    .sort();
}

export type RoomInvitationStatus =
  'pending' | 'offline' | 'checking' | 'unknown' | 'available' | 'unavailable';

type RoomAvailability = 'checking' | 'unknown' | ReadonlySet<string>;

/** A disconnected stream is unknown until a fresh, authorized snapshot arrives. */
export function watchRoomAvailability(
  api: Pick<RoomsApi, 'roomAvailabilityFeed'>,
  roomIds: readonly string[],
): Observable<RoomAvailability> {
  return defer(() => {
    let attempt = 0;
    let unsupported = false;
    const expected = new Set(roomIds);
    const events = defer(() => {
      const disconnect = new AbortController();
      return api
        .roomAvailabilityFeed(roomIds, {
          activity: () => undefined,
          disconnected: () => disconnect.abort(),
        })
        .pipe(takeUntil(fromEvent(disconnect.signal, 'abort')));
    });
    const updates = events.pipe(
      timeout({ first: ROOMS_SSE_FIRST_EVENT_TIMEOUT_MS, each: ROOMS_SSE_IDLE_TIMEOUT_MS }),
      takeWhile((event) => {
        unsupported = event.type === 'UNSUPPORTED';
        return !unsupported;
      }),
      map((event): ReadonlySet<string> => {
        if (
          event.type !== 'ROOM_AVAILABILITY' ||
          event.roomIds.length !== expected.size ||
          !event.roomIds.every((id) => expected.has(id))
        ) {
          throw new Error('Unexpected room availability scope');
        }
        attempt = 0;
        return new Set(event.availableRoomIds);
      }),
      catchError(() => EMPTY),
      endWith('unknown' as const),
      repeat({
        delay: () =>
          unsupported
            ? EMPTY
            : timer(
                Math.min(
                  ROOMS_RECONNECT_POLL_DELAY_MS,
                  ROOMS_RECONNECT_BASE_DELAY_MS * 2 ** Math.min(attempt++, 6),
                ),
              ),
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    // Don't keep the card stuck in a loading state until the transport times out.
    // Let a late authorized snapshot update the card without a second request.
    const retryCue = timer(INVITATION_CHECKING_MS).pipe(
      takeUntil(updates),
      map(() => 'unknown' as const),
    );
    return merge(updates, retryCue).pipe(
      startWith('checking' as const),
      distinctUntilChanged(
        (previous, current) =>
          previous === current ||
          (typeof previous !== 'string' &&
            typeof current !== 'string' &&
            previous.size === current.size &&
            [...previous].every((id) => current.has(id))),
      ),
    );
  });
}
