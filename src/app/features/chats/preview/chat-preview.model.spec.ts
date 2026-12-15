import { describe, expect, it } from 'vitest';
import { PREVIEW_THREADS } from './chat-preview.fixtures';
import { isConnectedMessage, previewEntries, type PreviewMessage } from './chat-preview.model';

describe('Chats local preview presentation', () => {
  it('keeps requests out of both accepted-conversation filters', () => {
    expect(previewEntries(PREVIEW_THREADS, 'all', '', {}).map((entry) => entry.id)).toEqual([
      'nadia',
      'amine',
      'lina',
    ]);
    expect(previewEntries(PREVIEW_THREADS, 'unread', '', {}).map((entry) => entry.id)).toEqual([
      'nadia',
      'amine',
    ]);
    expect(previewEntries(PREVIEW_THREADS, 'requests', '', {}).map((entry) => entry.id)).toEqual([
      'sara',
    ]);
  });

  it('searches sample names case-insensitively without searching the content', () => {
    expect(previewEntries(PREVIEW_THREADS, 'all', ' AMIN ', {}).map((entry) => entry.id)).toEqual([
      'amine',
    ]);
    expect(previewEntries(PREVIEW_THREADS, 'all', 'conversation about travel', {})).toEqual([]);
  });

  it('uses the correct thread draft ahead of ordinary previews', () => {
    const rows = previewEntries(PREVIEW_THREADS, 'all', '', { lina: '  Draft for Lina  ' });
    expect(rows[0]?.snippet).toBe('Want to practise together tomorrow?');
    expect(rows[2]?.snippet).toBe('Draft: Draft for Lina');
    expect(rows[2]?.time).toBe('16:20');
  });

  it('shows failure ahead of a newer unsent draft', () => {
    const first = PREVIEW_THREADS[0]!;
    const last: PreviewMessage = {
      id: 'preview-failed',
      author: 'self',
      content: { kind: 'text', text: 'Not delivered' },
      time: 'Now',
      state: 'failed',
    };
    expect(
      previewEntries([{ ...first, messages: [last] }], 'all', '', { [first.id]: 'New draft' })[0]
        ?.snippet,
    ).toBe('Message not sent');
  });

  it('only connects consecutive ordinary messages from the same person', () => {
    const [first, second, third, room] = PREVIEW_THREADS[0]!.messages;
    expect(isConnectedMessage(second!, first)).toBe(true);
    expect(isConnectedMessage(third!, second)).toBe(false);
    expect(isConnectedMessage(room!, third)).toBe(false);
    expect(isConnectedMessage(first!, undefined)).toBe(false);
  });
});
