import { Observable, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RoomFeedTransportHooks } from '../../../core/http/room-feed-transport.token';
import type { RoomAvailabilityEvent } from '../models/room-feed.model';
import { selectAvailabilityRoomIds, watchRoomAvailability } from './room-availability-feed';

function feed() {
  const events = new Subject<RoomAvailabilityEvent>();
  let hooks: RoomFeedTransportHooks | undefined;
  const api = {
    roomAvailabilityFeed: vi.fn((_ids: readonly string[], transport: RoomFeedTransportHooks) => {
      hooks = transport;
      return events.asObservable();
    }),
  };
  const updates: (ReadonlySet<string> | 'checking' | 'unknown')[] = [];
  const subscription = watchRoomAvailability(api, ['room-a', 'room-b']).subscribe((value) =>
    updates.push(value),
  );
  return { api, events, updates, subscription, disconnect: () => hooks?.disconnected() };
}

const snapshot = (availableRoomIds: readonly string[]): RoomAvailabilityEvent => ({
  type: 'ROOM_AVAILABILITY',
  roomIds: ['room-a', 'room-b'],
  availableRoomIds,
});

describe('invitation availability', () => {
  afterEach(() => vi.useRealTimers());

  it('tracks closure and clears stale state on disconnect before reconnecting', () => {
    vi.useFakeTimers();
    const { api, events, updates, subscription, disconnect } = feed();
    try {
      expect(updates).toEqual(['checking']);
      events.next(snapshot(['room-a']));
      expect(updates.at(-1)).toEqual(new Set(['room-a']));
      events.next(snapshot([]));
      expect(updates.at(-1)).toEqual(new Set());
      disconnect();
      expect(updates.at(-1)).toBe('unknown');
      vi.advanceTimersByTime(1500);
      expect(api.roomAvailabilityFeed).toHaveBeenCalledTimes(2);
      expect(updates.at(-1)).toBe('unknown');
      events.next(snapshot(['room-b']));
      expect(updates.at(-1)).toEqual(new Set(['room-b']));
    } finally {
      subscription.unsubscribe();
    }
  });

  it('does not mistake a legacy directory snapshot for closed rooms or retry endlessly', () => {
    vi.useFakeTimers();
    const { api, events, updates, subscription } = feed();
    events.next({ type: 'UNSUPPORTED' });
    vi.advanceTimersByTime(120_000);
    expect(updates).toEqual(['checking', 'unknown']);
    expect(api.roomAvailabilityFeed).toHaveBeenCalledTimes(1);
    expect(subscription.closed).toBe(true);
  });

  it('shows retry after six seconds but still accepts a late authoritative snapshot', () => {
    vi.useFakeTimers();
    const { api, events, updates, subscription } = feed();
    try {
      vi.advanceTimersByTime(5_999);
      expect(updates).toEqual(['checking']);
      vi.advanceTimersByTime(1);
      expect(updates).toEqual(['checking', 'unknown']);
      expect(api.roomAvailabilityFeed).toHaveBeenCalledTimes(1);
      events.next(snapshot(['room-a']));
      expect(updates.at(-1)).toEqual(new Set(['room-a']));
      expect(api.roomAvailabilityFeed).toHaveBeenCalledTimes(1);
    } finally {
      subscription.unsubscribe();
    }
  });

  it('rejects a snapshot for a different scope', () => {
    vi.useFakeTimers();
    const { events, updates, subscription } = feed();
    try {
      events.next(snapshot(['room-a']));
      events.next({ type: 'ROOM_AVAILABILITY', roomIds: ['room-a'], availableRoomIds: [] });
      expect(updates.at(-1)).toBe('unknown');
    } finally {
      subscription.unsubscribe();
    }
  });

  it('invalidates the snapshot if the server stops delivering updates', () => {
    vi.useFakeTimers();
    const { events, updates, subscription } = feed();
    try {
      events.next(snapshot(['room-a']));
      vi.advanceTimersByTime(45_000);
      expect(updates.at(-1)).toBe('unknown');
    } finally {
      subscription.unsubscribe();
    }
  });

  it('releases the transport when the conversation changes', () => {
    const release = vi.fn();
    const api = {
      roomAvailabilityFeed: () => new Observable<RoomAvailabilityEvent>(() => release),
    };
    const subscription = watchRoomAvailability(api, ['room-a']).subscribe();
    subscription.unsubscribe();
    expect(release).toHaveBeenCalledOnce();
  });

  it('prioritizes older visible invitations within one deduplicated batch', () => {
    const ids = Array.from({ length: 100 }, (_, i) => `room-${i}`);
    const selected = selectAvailabilityRoomIds([...ids, ids[99]!], ['room-99', 'room-99', 'stale']);
    expect(selected).toHaveLength(64);
    expect(selected).toContain('room-99');
    expect(selected).not.toContain('stale');
    expect(selectAvailabilityRoomIds(['b', 'a', 'b'], ['a'])).toEqual(['a', 'b']);
  });
});
