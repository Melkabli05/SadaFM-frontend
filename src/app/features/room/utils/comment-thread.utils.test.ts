import type { DiscussionMessage } from '../models/live-room.model';
import {
  groupMessagesIntoThreads,
  resolveReplySelection,
  resolveRootParentId,
} from './comment-thread.utils';

function makeMsg(overrides: Partial<DiscussionMessage> & { id: string }): DiscussionMessage {
  return {
    author: 'User',
    avatarText: 'U',
    avatarClass: 'grad',
    timeLabel: '12:00',
    text: 'Message',
    reactions: [],
    ...overrides,
  };
}

describe('comment-thread.utils', () => {
  it('flattens nested replies into single-level collapsible thread groups', () => {
    const messages: DiscussionMessage[] = [
      makeMsg({ id: 'p1', author: 'Alice', authorId: 'u1', text: 'Parent' }),
      makeMsg({ id: 'r1', author: 'Bob', authorId: 'u2', replyToId: 'p1', isThreadReply: true }),
      makeMsg({
        id: 'r2',
        author: 'Cara',
        authorId: 'u3',
        replyToId: 'r1',
        isThreadReply: true,
        isDirectedToYou: true,
        directedToYouReason: 'reply',
      }),
      makeMsg({ id: 'p2', author: 'Dan', authorId: 'u4', text: 'Another topic' }),
    ];

    const collapsed = groupMessagesIntoThreads(messages, new Set(), new Set());
    expect(collapsed.length).toBe(2);
    expect(collapsed[0]!.root.id).toBe('p1');
    expect(collapsed[0]!.replyCount).toBe(2);
    expect(collapsed[0]!.replies.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(collapsed[0]!.isExpanded).toBe(false);
    expect(collapsed[0]!.hasUnreadReplyToYou).toBe(true);
    expect(collapsed[0]!.unreadReplyToYouCount).toBe(1);
    expect(collapsed[1]!.root.id).toBe('p2');
    expect(collapsed[1]!.replyCount).toBe(0);

    const expanded = groupMessagesIntoThreads(messages, new Set(['p1']), new Set(['r2']));
    expect(expanded[0]!.isExpanded).toBe(true);
    expect(expanded[0]!.hasUnreadReplyToYou).toBe(false);
  });

  it('guards against circular reply chains and keeps orphaned replies top-level', () => {
    const byId = new Map([
      ['a', { id: 'a', replyTo: 'b' }],
      ['b', { id: 'b', replyTo: 'a' }],
    ]);
    expect(resolveRootParentId({ id: 'a', replyTo: 'b' }, byId)).toBeNull();
    const cyclicGrouped = groupMessagesIntoThreads(
      [
        makeMsg({ id: 'a', replyToId: 'b' }),
        makeMsg({ id: 'b', replyToId: 'a' }),
      ],
      new Set(),
      new Set(),
    );
    expect(cyclicGrouped.map((g) => g.root.id)).toEqual(['a', 'b']);

    const orphan = makeMsg({ id: 'r-orphan', replyToId: 'deleted-parent', isThreadReply: true });
    const grouped = groupMessagesIntoThreads([orphan], new Set(), new Set());
    expect(grouped.length).toBe(1);
    expect(grouped[0]!.root.id).toBe('r-orphan');
  });

  it('flattens reply-to-reply target to root parent and flags autoMentionAuthor', () => {
    const messages: DiscussionMessage[] = [
      makeMsg({ id: 'p1', author: 'Alice', authorId: 'u1' }),
      makeMsg({
        id: 'r1',
        author: 'Bob',
        authorId: 'u2',
        replyToId: 'p1',
        threadRootId: 'p1',
        isThreadReply: true,
        isYou: false,
      }),
    ];

    const rootReply = resolveReplySelection(messages[0]!, messages);
    expect(rootReply).toEqual({
      parentCommentId: 'p1',
      displayAuthor: 'Alice',
      replyToUserId: 'u1',
      autoMentionAuthor: false,
    });

    const nestedReply = resolveReplySelection(messages[1]!, messages);
    expect(nestedReply).toEqual({
      parentCommentId: 'p1',
      displayAuthor: 'Bob',
      replyToUserId: 'u2',
      autoMentionAuthor: true,
    });
  });
});
