import type { ChatItem } from '../data-access/chats.store';

const GROUP_GAP_MS = 5 * 60 * 1000;

export function isTombstone(message: ChatItem): boolean {
  return !!message.deletedAt || !!message.locallyDeleted;
}

/** Sent means a server-confirmed commit, not recipient delivery or reading. */
export function latestSentIndicator(
  messages: readonly ChatItem[],
  account: string | null,
): string | null {
  if (!account) return null;
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    if (message?.senderId === account && !isTombstone(message)) {
      return message.delivery === 'sent' ? message.key : null;
    }
  }
  return null;
}

interface MessageRow {
  message: ChatItem;
  deleted: boolean;
  startsDay: boolean;
  connectsBefore: boolean;
  connectsAfter: boolean;
  tombstone: { count: number; latest: ChatItem } | null;
}

export function groupMessages(
  messages: readonly ChatItem[],
  firstUnread: string | null = null,
): MessageRow[] {
  const rows: MessageRow[] = [];
  let previousDate: Date | undefined;
  let previousDay: string | undefined;
  let deletedRun: MessageRow['tombstone'] = null;

  for (const message of messages) {
    const previous = rows.at(-1);
    const date = new Date(message.createdAt);
    const day = date.toDateString();
    const startsDay = day !== previousDay;
    const deleted = isTombstone(message);
    const gap = previousDate ? +date - +previousDate : NaN;
    const connectsBefore =
      !!previous &&
      !startsDay &&
      message.key !== firstUnread &&
      previous.message.senderId === message.senderId &&
      previous.deleted === deleted &&
      gap >= 0 &&
      (deleted ||
        (gap <= GROUP_GAP_MS &&
          previous.message.delivery === 'sent' &&
          message.delivery === 'sent'));

    if (previous) previous.connectsAfter = connectsBefore;
    if (!connectsBefore) deletedRun = deleted ? { count: 0, latest: message } : null;
    if (deletedRun) {
      deletedRun.count++;
      deletedRun.latest = message;
    }
    rows.push({
      message,
      deleted,
      startsDay,
      connectsBefore,
      connectsAfter: false,
      tombstone: connectsBefore ? null : deletedRun,
    });
    previousDate = date;
    previousDay = day;
  }
  return rows;
}
