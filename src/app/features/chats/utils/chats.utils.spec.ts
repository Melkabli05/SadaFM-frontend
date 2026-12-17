import { describe, expect, it } from 'vitest';
import type { ChatItem } from '../data-access/chats.store';
import {
  createInboxTimestampFormatter,
  describeChatUpdate,
  gifRenditionSize,
  groupMessages,
  latestSentIndicator,
  mayHoldMessage,
  messageHoldMoved,
  replySwipeDistance,
} from './chats.utils';

describe('describeChatUpdate', () => {
  it('uses the participant name only for a single incoming message', () => {
    expect(describeChatUpdate(1, 'Jilali  2')).toBe('New message from Jilali 2');
    expect(describeChatUpdate(3, 'Jilali')).toBe('3 new messages');
    expect(describeChatUpdate(0, 'Jilali')).toBe('');
  });

  it('combines delivery and incoming changes without speaking message content', () => {
    expect(describeChatUpdate(2, undefined, { kind: 'VOICE', status: 'failed' })).toBe(
      'Voice message not sent. Retry available. 2 new messages',
    );
    expect(describeChatUpdate(0, undefined, { kind: 'VOICE', status: 'sent' })).toBe(
      'Voice message sent',
    );
    expect(describeChatUpdate(0, undefined, { kind: 'TEXT', status: 'unknown' })).toBe(
      'Checking delivery',
    );
  });
});

describe('gifRenditionSize', () => {
  it('reserves the exact rendition in portrait or landscape', () => {
    expect(gifRenditionSize('wide', 'wide', 400, 100)).toEqual({ width: 400, height: 100 });
    expect(gifRenditionSize('tall', 'tall', 100, 300)).toEqual({ width: 100, height: 300 });
  });

  it('does not make up a ratio for unknown, invalid or different thumbnails', () => {
    for (const result of [
      gifRenditionSize('portrait', 'still', 100, 300),
      gifRenditionSize('a', 'a', 100, undefined),
      gifRenditionSize('a', 'a', 0, 100),
      gifRenditionSize('a', 'a', Infinity, 100),
    ]) {
      expect(result).toEqual({ width: null, height: null });
    }
  });
});

describe('createInboxTimestampFormatter', () => {
  const now = Date.parse('2026-12-15T21:24:30Z');
  const format = createInboxTimestampFormatter('en-US', 'UTC');
  const label = (timestamp: string) => format(timestamp, now)?.label;

  it('uses contextual relative labels, weekdays and dates', () => {
    expect(label('2026-12-15T21:24:00Z')).toBe('Now');
    expect(label('2026-12-15T21:12:30Z')).toBe('12m');
    expect(label('2026-12-15T19:24:30Z')).toBe('2h');
    expect(label('2026-12-14T07:50:00Z')).toBe('Yesterday');
    expect(label('2026-12-12T07:50:00Z')).toBe('Sat');
    expect(label('2026-12-01T07:50:00Z')).toBe('Dec 1');
    expect(label('2025-12-01T07:50:00Z')).toBe('Dec 1, 2025');
  });

  it('uses local calendar dates across midnight and both DST shifts', () => {
    const ny = createInboxTimestampFormatter('en-US', 'America/New_York');
    expect(ny('2026-03-08T04:59:45Z', Date.parse('2026-03-08T05:00:15Z'))?.label).toBe('Yesterday');
    expect(ny('2026-03-08T19:00:00Z', Date.parse('2026-03-09T04:00:00Z'))?.label).toBe('Yesterday');
    expect(ny('2026-11-01T04:00:00Z', Date.parse('2026-11-02T05:00:00Z'))?.label).toBe('Yesterday');
  });

  it('localizes labels and returns exact accessible and machine-readable times', () => {
    const fr = createInboxTimestampFormatter('fr-FR', 'Europe/Paris');
    const stamp = fr('2026-12-15T20:12:30-01:00', now);
    expect(stamp?.label).toBe('12min');
    expect(stamp?.dateTime).toBe('2026-12-15T21:12:30.000Z');
    expect(stamp?.accessibleLabel).toContain('22:12:30');
    expect(stamp?.accessibleLabel).toContain('décembre');
  });

  it('updates from the supplied shared clock without creating its own timer', () => {
    const timestamp = '2026-12-15T21:24:00Z';
    expect(format(timestamp, now)?.label).toBe('Now');
    expect(format(timestamp, now + 60_000)?.label).toBe('1m');
    expect(format('broken', now)).toBeNull();
    expect(format(null, now)).toBeNull();
  });
});

function message(key: string, senderId: string, createdAt: string): ChatItem {
  return {
    key,
    id: key,
    sequence: Number(key),
    senderId,
    createdAt,
    clientMessageId: key,
    conversationId: 'thread',
    text: 'Hello',
    deletedAt: null,
    editedAt: null,
    delivery: 'sent',
  };
}

describe('groupMessages', () => {
  it('connects messages only within a run of the same sender and a short gap', () => {
    const first = message('1', 'A', '2026-07-12T08:00:00');
    const second = message('2', 'A', '2026-07-12T08:03:00');
    const third = message('3', 'A', '2026-07-12T08:09:00');
    const fourth = message('4', 'B', '2026-07-12T08:10:00');
    expect(
      groupMessages([first, second, third, fourth]).map(
        ({ startsDay, connectsBefore, connectsAfter }) => [
          startsDay,
          connectsBefore,
          connectsAfter,
        ],
      ),
    ).toEqual([
      [true, false, true],
      [false, true, false],
      [false, false, false],
      [false, false, false],
    ]);
  });

  it('starts a separate bubble group at the unread divider', () => {
    const first = message('1', 'A', '2026-07-12T08:00:00');
    const second = message('2', 'A', '2026-07-12T08:00:30');
    const third = message('3', 'A', '2026-07-12T08:01:00');
    expect(
      groupMessages([first, second, third], '2').map((row) => [
        row.connectsBefore,
        row.connectsAfter,
      ]),
    ).toEqual([
      [false, false],
      [false, true],
      [true, false],
    ]);
  });

  it('starts a new group at a local date boundary even for adjacent messages', () => {
    const first = message('1', 'A', '2026-07-12T23:59:00');
    const second = message('2', 'A', '2026-07-13T00:01:00');
    expect(groupMessages([first, second]).map((row) => row.startsDay)).toEqual([true, true]);
    expect(groupMessages([first, second]).map((row) => row.connectsBefore)).toEqual([false, false]);
  });

  it('keeps same-sender tombstones compact without connecting them to real content', () => {
    const first = message('1', 'A', '2026-07-12T08:00:00');
    const second = {
      ...message('2', 'A', '2026-07-12T08:00:30'),
      deletedAt: '2026-07-12T08:01:00',
    };
    const third = { ...message('3', 'A', '2026-07-12T08:01:00'), locallyDeleted: true as const };
    const fourth = message('4', 'A', '2026-07-12T08:02:00');
    expect(
      groupMessages([first, second, third, fourth]).map(
        ({ deleted, connectsBefore, connectsAfter }) => [deleted, connectsBefore, connectsAfter],
      ),
    ).toEqual([
      [false, false, false],
      [true, false, true],
      [true, true, false],
      [false, false, false],
    ]);
  });

  it('summarizes consecutive deleted identities using the latest exposed sequence and time', () => {
    const deleted = (key: string, sender: string, time: string): ChatItem => ({
      ...message(key, sender, time),
      deletedAt: '2026-07-13T10:00:00',
    });
    const entries = [
      deleted('1', 'A', '2026-07-12T08:00:00'),
      deleted('2', 'A', '2026-07-12T08:41:00'),
      deleted('3', 'A', '2026-07-12T09:09:00'),
      deleted('4', 'B', '2026-07-12T09:15:00'),
      deleted('5', 'B', '2026-07-13T08:01:00'),
    ];
    const compact = groupMessages(entries, '3');
    expect(compact.map((row) => row.message.key)).toEqual(['1', '2', '3', '4', '5']);
    expect(
      compact.map((row) => [row.tombstone?.count ?? 0, row.tombstone?.latest.sequence]),
    ).toEqual([
      [2, 2],
      [0, undefined],
      [1, 3],
      [1, 4],
      [1, 5],
    ]);
    expect(compact[0]?.tombstone?.latest.createdAt).toBe(entries[1]?.createdAt);
  });

  it('keeps unconfirmed and failed outgoing messages separate from committed bubbles', () => {
    const sent = message('1', 'A', '2026-07-12T08:00:00');
    const pending = { ...message('2', 'A', '2026-07-12T08:00:30'), delivery: 'pending' as const };
    const failed = { ...message('3', 'A', '2026-07-12T08:01:00'), delivery: 'failed' as const };
    expect(groupMessages([sent, pending, failed]).map((row) => row.connectsBefore)).toEqual([
      false,
      false,
      false,
    ]);
  });

  it('marks just the latest active outgoing commit and never upgrades a pending or failed send', () => {
    const older = message('1', 'A', '2026-07-12T08:00:00');
    const latest = message('2', 'A', '2026-07-12T08:00:30');
    const received = message('3', 'B', '2026-07-12T08:01:00');
    const deleted = { ...message('4', 'A', '2026-07-12T08:02:00'), deletedAt: received.createdAt };
    expect(latestSentIndicator([older, latest, received, deleted], 'A')).toBe('2');
    for (const delivery of ['pending', 'uploading', 'unknown', 'failed'] as const) {
      expect(latestSentIndicator([older, { ...latest, delivery }, received], 'A')).toBeNull();
    }
    expect(latestSentIndicator([older, latest, received], null)).toBeNull();
  });

  it('keeps text and media together unless the unread boundary separates them', () => {
    const text = message('1', 'A', '2026-07-12T08:00:00');
    const gif: ChatItem = { ...message('2', 'A', '2026-07-12T08:00:30'), kind: 'GIF', text: null };
    expect(
      groupMessages([text, gif]).map(({ connectsBefore, connectsAfter }) => [
        connectsBefore,
        connectsAfter,
      ]),
    ).toEqual([
      [false, true],
      [true, false],
    ]);
    expect(
      groupMessages([text, gif], gif.key).every(
        ({ connectsBefore, connectsAfter }) => !connectsBefore && !connectsAfter,
      ),
    ).toBe(true);
  });
});

describe('message touch hold', () => {
  const touch = { pointerType: 'touch', isPrimary: true, button: 0, clientX: 120 };
  it('only starts with a primary touch away from navigation edges and active selection', () => {
    expect(mayHoldMessage(touch, 320, true)).toBe(true);
    expect(mayHoldMessage(touch, 320, false)).toBe(false);
    expect(mayHoldMessage({ ...touch, clientX: 313 }, 320, true)).toBe(false);
    expect(mayHoldMessage({ ...touch, clientX: 12 }, 320, true)).toBe(false);
    expect(mayHoldMessage({ ...touch, pointerType: 'mouse' }, 320, true)).toBe(false);
    expect(mayHoldMessage({ ...touch, isPrimary: false }, 320, true)).toBe(false);
  });
  it('cancels meaningful vertical or horizontal movement', () => {
    expect(messageHoldMoved({ x: 120, y: 205 }, { clientX: 122, clientY: 210 })).toBe(false);
    expect(messageHoldMoved({ x: 120, y: 205 }, { clientX: 120, clientY: 217 })).toBe(true);
    expect(messageHoldMoved({ x: 120, y: 205 }, { clientX: 132, clientY: 205 })).toBe(true);
  });
});

describe('replySwipeDistance', () => {
  const start = { x: 140, y: 220 };

  it('mirrors the positive inline direction', () => {
    expect(replySwipeDistance(start, { clientX: 201, clientY: 226 }, false)).toBe(61);
    expect(replySwipeDistance(start, { clientX: 79, clientY: 226 }, true)).toBe(61);
    expect(replySwipeDistance(start, { clientX: 201, clientY: 226 }, true)).toBe(0);
    expect(replySwipeDistance(start, { clientX: 79, clientY: 226 }, false)).toBe(0);
  });

  it('yields to vertical and diagonal travel', () => {
    expect(replySwipeDistance(start, { clientX: 144, clientY: 280 }, false)).toBe(0);
    expect(replySwipeDistance(start, { clientX: 201, clientY: 270 }, false)).toBe(0);
  });
});
