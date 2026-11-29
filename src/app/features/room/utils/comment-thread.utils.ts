import type { DiscussionMessage, DiscussionThreadGroup } from '../models/live-room.model';

export interface ThreadLinkableComment {
  readonly id: string;
  readonly replyTo?: string | null;
}

export interface ReplySelectionTarget {
  readonly parentCommentId: string;
  readonly displayAuthor: string;
  readonly replyToUserId: string | null;
  readonly autoMentionAuthor: boolean;
}

/**
 * Resolves the top-level parent comment ID present in `byId` for a single-level thread.
 * Returns `null` when the comment itself is top-level or its parent is no longer present.
 */
export function resolveRootParentId<T extends ThreadLinkableComment>(
  comment: T,
  byId: ReadonlyMap<string, T>,
): string | null {
  let currentReplyTo = comment.replyTo ?? null;
  if (!currentReplyTo) return null;

  const visited = new Set<string>([comment.id]);
  let resolvedParent: string | null = null;

  while (currentReplyTo) {
    if (visited.has(currentReplyTo)) {
      return null;
    }
    visited.add(currentReplyTo);
    const parent = byId.get(currentReplyTo);
    if (!parent) {
      break;
    }
    resolvedParent = parent.id;
    currentReplyTo = parent.replyTo ?? null;
  }

  return resolvedParent;
}

/**
 * Groups flat chronological messages into single-level collapsible threads (`root -> replies[]`).
 * Orphaned replies whose parent was deleted/pruned remain visible at top-level.
 */
export function groupMessagesIntoThreads(
  messages: readonly DiscussionMessage[],
  expandedThreadIds: ReadonlySet<string>,
  seenDirectedReplyIds: ReadonlySet<string>,
): readonly DiscussionThreadGroup[] {
  if (messages.length === 0) return [];

  const byId = new Map<string, DiscussionMessage>(messages.map((msg) => [msg.id, msg]));
  const linkById = new Map<string, ThreadLinkableComment>(
    messages.map((msg) => [msg.id, { id: msg.id, replyTo: msg.replyToId ?? null }]),
  );

  const repliesByRootId = new Map<string, DiscussionMessage[]>();
  const roots: DiscussionMessage[] = [];

  for (const msg of messages) {
    const resolvedRoot =
      msg.threadRootId && byId.has(msg.threadRootId) && msg.threadRootId !== msg.id
        ? msg.threadRootId
        : resolveRootParentId({ id: msg.id, replyTo: msg.replyToId ?? null }, linkById);

    if (resolvedRoot && byId.has(resolvedRoot)) {
      let bucket = repliesByRootId.get(resolvedRoot);
      if (!bucket) {
        bucket = [];
        repliesByRootId.set(resolvedRoot, bucket);
      }
      bucket.push(msg.isThreadReply ? msg : { ...msg, isThreadReply: true });
      continue;
    }

    roots.push(msg);
  }

  return roots.map((root) => {
    const replies = repliesByRootId.get(root.id) ?? [];
    const isExpanded = expandedThreadIds.has(root.id);
    const unreadDirectedCount = isExpanded
      ? 0
      : replies.filter((reply) => reply.isDirectedToYou && !seenDirectedReplyIds.has(reply.id))
          .length;

    return {
      root,
      replies,
      replyCount: replies.length,
      isExpanded,
      hasUnreadReplyToYou: unreadDirectedCount > 0,
      unreadReplyToYouCount: unreadDirectedCount,
    };
  });
}

/**
 * Resolves the target parent comment when clicking Reply on either a root comment or an existing reply.
 * Replies to replies flatten onto the thread root and request an auto-prepended `@mention` for the reply author.
 */
export function resolveReplySelection(
  clicked: DiscussionMessage,
  allMessages: readonly DiscussionMessage[],
): ReplySelectionTarget {
  const byId = new Map(allMessages.map((msg) => [msg.id, msg]));
  const linkById = new Map<string, ThreadLinkableComment>(
    allMessages.map((msg) => [msg.id, { id: msg.id, replyTo: msg.replyToId ?? null }]),
  );

  const resolvedRoot =
    clicked.threadRootId && byId.has(clicked.threadRootId) && clicked.threadRootId !== clicked.id
      ? clicked.threadRootId
      : resolveRootParentId({ id: clicked.id, replyTo: clicked.replyToId ?? null }, linkById);

  const isReplyingToReply = Boolean(resolvedRoot || clicked.isThreadReply);
  const parentCommentId = resolvedRoot ?? clicked.id;

  return {
    parentCommentId,
    displayAuthor: clicked.author,
    replyToUserId: clicked.authorId ?? null,
    autoMentionAuthor: isReplyingToReply && !clicked.isYou,
  };
}
