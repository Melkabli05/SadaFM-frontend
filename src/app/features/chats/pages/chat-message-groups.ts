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

export function groupMessages(messages: readonly ChatItem[], firstUnread: string | null = null) {
  const dates = messages.map((message) => new Date(message.createdAt));
  const days = dates.map((date) => date.toDateString());
  const tombstones = messages.map(isTombstone);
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
    if (tombstones[a] !== tombstones[b] || first.senderId !== second.senderId) return false;
    // Uncommitted/failed bubbles keep their own progress and actions.
    if (!tombstones[a] && (first.delivery !== 'sent' || second.delivery !== 'sent')) return false;
    const gap = +secondDate - +firstDate;
    return gap >= 0 && (tombstones[a] || gap <= GROUP_GAP_MS);
  };

  const links = messages.map((_, index) => connected(index, index + 1));
  return messages.map((message, index) => {
    const deleted = tombstones[index] ?? false;
    const connectsBefore = links[index - 1] ?? false;
    const connectsAfter = links[index] ?? false;
    let tombstone: { count: number; latest: ChatItem } | null = null;
    if (deleted && !connectsBefore) {
      let end = index;
      while (links[end]) end++;
      tombstone = { count: end - index + 1, latest: messages[end] ?? message };
    }
    return {
      message,
      deleted,
      startsDay: index === 0 || days[index] !== days[index - 1],
      connectsBefore,
      connectsAfter,
      tombstone,
    };
  });
}
