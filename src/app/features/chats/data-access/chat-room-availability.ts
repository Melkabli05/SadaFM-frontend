import {
  EMPTY, Observable, catchError, defer, distinctUntilChanged, endWith,
  map, of, repeat, startWith, takeWhile, timeout, timer,
} from 'rxjs';
import type { RoomsApi } from '../../rooms/data-access/rooms-api';
import type { RoomAvailabilityEvent } from '../../rooms/models/room-feed.model';
import {
  MAX_AVAILABILITY_ROOMS,
  ROOMS_RECONNECT_BASE_DELAY_MS,
  ROOMS_RECONNECT_POLL_DELAY_MS,
  ROOMS_SSE_FIRST_EVENT_TIMEOUT_MS,
  ROOMS_SSE_IDLE_TIMEOUT_MS,
} from '../../rooms/constants/rooms.constants';

export const sameRoomIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, index) => id === b[index]);

/** Watch nearby invitations first when the loaded history exceeds the bounded batch. */
export function selectInvitationRooms(newest: readonly string[], nearby: readonly string[]): string[] {
  const current = new Set(newest);
  return [...new Set([...nearby.filter((id) => current.has(id)), ...newest])]
    .slice(0, MAX_AVAILABILITY_ROOMS)
    .sort();
}

/** null means unknown, never unavailable. Every reconnect starts with a fresh server snapshot. */
export function watchRoomAvailability(
  api: Pick<RoomsApi, 'roomAvailabilityFeed'>,
  roomIds: readonly string[],
): Observable<ReadonlySet<string> | null> {
  return defer(() => {
    let attempt = 0;
    let unsupported = false;
    const expected = new Set(roomIds);
    const events = new Observable<RoomAvailabilityEvent>((subscriber) => {
      const subscription = api.roomAvailabilityFeed(roomIds, {
        activity: () => {},
        disconnected: () => subscriber.error(new Error('Room feed disconnected')),
      }).subscribe(subscriber);
      return () => subscription.unsubscribe();
    });
    return events.pipe(
      timeout({ first: ROOMS_SSE_FIRST_EVENT_TIMEOUT_MS, each: ROOMS_SSE_IDLE_TIMEOUT_MS }),
      takeWhile((event) => {
        unsupported = event.type === 'UNSUPPORTED';
        return !unsupported;
      }),
      map((event): ReadonlySet<string> => {
        if (event.type !== 'ROOM_AVAILABILITY' ||
          event.roomIds.length !== expected.size ||
          !event.roomIds.every((id) => expected.has(id))) {
          throw new Error('Unexpected room availability scope');
        }
        attempt = 0;
        return new Set(event.availableRoomIds);
      }),
      catchError(() => EMPTY),
      startWith(null),
      endWith(null),
      repeat({
        delay: () => unsupported ? EMPTY : timer(Math.min(
          ROOMS_RECONNECT_POLL_DELAY_MS,
          ROOMS_RECONNECT_BASE_DELAY_MS * 2 ** Math.min(attempt++, 6),
        )),
      }),
      distinctUntilChanged((previous, current) =>
        previous === current || !!previous && !!current &&
        previous.size === current.size && [...previous].every((id) => current.has(id))),
    );
  });
}
