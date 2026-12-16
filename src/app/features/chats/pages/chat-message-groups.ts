import type { ChatItem } from '../data-access/chats.store';

const GROUP_GAP_MS = 5 * 60 * 1000;

export function isTombstone(message: ChatItem): boolean {
  return !!message.deletedAt || !!message.locallyDeleted;
}

export function groupMessages(messages: readonly ChatItem[], firstUnread: string | null = null) {
  const dates = messages.map((message) => new Date(message.createdAt));
  const days = dates.map((date) => date.toDateString());
  const connected = (a: number, b: number) => {
    const first = messages[a];
    const second = messages[b];
    const firstDate = dates[a];
    const secondDate = dates[b];
    if (
      !first ||
      !second ||
      second.key === firstUnread ||
      !firstDate ||
      !secondDate ||
      days[a] !== days[b]
    )
      return false;
    if (isTombstone(first) !== isTombstone(second)) return false;
    const gap = +secondDate - +firstDate;
    return gap >= 0 && gap <= GROUP_GAP_MS && first.senderId === second.senderId;
  };

  return messages.map((message, index) => ({
    message,
    deleted: isTombstone(message),
    startsDay: index === 0 || days[index] !== days[index - 1],
    connectsBefore: connected(index - 1, index),
    connectsAfter: connected(index, index + 1),
  }));
}
