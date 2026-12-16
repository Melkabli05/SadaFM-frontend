import type { ChatItem } from '../data-access/chats.store';
import { groupMessages, latestSentIndicator } from './chat-message-groups';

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
