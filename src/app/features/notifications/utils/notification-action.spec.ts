import type { NotificationDto } from '../models/notification.model';
import {
  canOpenNotification,
  groupRoomActions,
  resolveNotificationAction as resolve,
} from './notification-action';

const item: NotificationDto = {
  id: 'n1',
  actorId: 'a1',
  actorName: 'Nadia',
  actorAvatar: null,
  type: 'HOST_WENT_LIVE',
  referenceId: 'r1',
  title: null,
  body: null,
  read: false,
  createdAt: '2026-12-15T11:00:00Z',
};

describe('contextual alert actions', () => {
  it('requires actual availability to join and prioritizes closed or denied over any optimistic session', () => {
    expect(resolve(item, { room: 'unknown' })).toBeNull();
    expect(resolve(item, { room: 'live' })?.kind).toBe('join');
    expect(resolve(item, { room: 'ended', inRoom: true })).toBeNull();
    expect(resolve(item, { room: 'unavailable', joiningRoom: true })).toBeNull();
    expect(resolve({ ...item, referenceId: null }, { room: 'live' })).toBeNull();
  });

  it('returns to an existing session and prevents duplicate joining', () => {
    expect(resolve(item, { room: 'unknown', inRoom: true })?.kind).toBe('return');
    const joining = resolve(item, { room: 'live', joiningRoom: true });
    expect(joining?.kind).toBe('joining');
    expect(canOpenNotification(joining)).toBe(false);
  });

  it('offers only supported room and conversation actions', () => {
    const invite = { ...item, type: 'ROOM_DIRECT_INVITE' } as const;
    const mention = { ...item, type: 'COMMENT_MENTION' } as const;
    expect(resolve(invite, { room: 'unknown' })).toBeNull();
    expect(resolve(invite, { room: 'live' })?.kind).toBe('join');
    expect(resolve(mention, { room: 'live' })?.label).toBe('Open conversation');
    expect(resolve(mention, { room: 'unknown', inRoom: true })?.kind).toBe('conversation');
    expect(resolve(mention, { room: 'ended' })).toBeNull();
  });

  it('never infers that a historical follower is still following', () => {
    const follower = { ...item, type: 'NEW_FOLLOWER' } as const;
    expect(resolve(follower, {})).toBeNull();
    expect(resolve(follower, { following: false })).toBeNull();
    expect(resolve(follower, { following: false, followsMe: false })?.kind).toBe('profile');
    expect(resolve(follower, { following: false, followsMe: true })?.kind).toBe('followBack');
    expect(resolve(follower, { following: true, followsMe: false })?.kind).toBe('following');
    expect(resolve(follower, { following: true, actorAccessible: false })).toBeNull();
  });

  it('distinguishes one live shortcut from multiple rooms without counting duplicate alerts', () => {
    const duplicate = { ...item, id: 'n2' };
    const other = { ...item, id: 'n3', referenceId: 'r2' };
    const state = new Map<string, 'live' | 'ended'>([
      ['r1', 'live'],
      ['r2', 'live'],
    ]);
    const actions = () =>
      groupRoomActions([item, duplicate, other], (n) =>
        resolve(n, { room: state.get(n.referenceId ?? '') }),
      );
    expect(actions().map((entry) => entry.item.id)).toEqual(['n1', 'n3']);
    state.set('r1', 'ended');
    expect(actions().map((entry) => entry.item.id)).toEqual(['n3']);
    state.set('r2', 'ended');
    expect(actions()).toEqual([]);
  });
});
