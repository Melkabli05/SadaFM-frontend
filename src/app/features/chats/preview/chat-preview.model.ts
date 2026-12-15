export type InboxFilter = 'all' | 'unread' | 'requests';

export type PreviewContent =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'room'; readonly title: string; readonly language: string };

export interface PreviewMessage {
  readonly id: string;
  readonly author: 'self' | 'contact';
  readonly content: PreviewContent;
  readonly time: string;
  readonly reply?: string;
  readonly state?: 'pending' | 'failed' | 'local';
}

export interface PreviewThread {
  readonly id: string;
  readonly name: string;
  readonly monogram: string;
  readonly tone: 'ocean' | 'coral' | 'lavender';
  readonly context: string;
  readonly unread: number;
  readonly request: boolean;
  readonly messages: readonly PreviewMessage[];
}

interface PreviewEntry {
  readonly id: string;
  readonly name: string;
  readonly monogram: string;
  readonly tone: PreviewThread['tone'];
  readonly unread: number;
  readonly time: string;
  readonly snippet: string;
}

export const MAX_PREVIEW_MESSAGE_LENGTH = 4000;

export function messageLabel(message: PreviewMessage): string {
  return message.content.kind === 'text' ? message.content.text : 'Shared a room';
}

export function previewEntries(
  threads: readonly PreviewThread[],
  filter: InboxFilter,
  query: string,
  drafts: Readonly<Record<string, string>>,
): PreviewEntry[] {
  const match = query.trim().toLocaleLowerCase();
  return threads.flatMap((thread) => {
    if (
      thread.request !== (filter === 'requests') ||
      (filter === 'unread' && thread.unread === 0) ||
      (match && !thread.name.toLocaleLowerCase().includes(match))
    ) {
      return [];
    }
    const last = thread.messages.at(-1);
    const draft = drafts[thread.id]?.trim();
    const snippet =
      last?.state === 'failed'
        ? 'Message not sent'
        : draft
          ? `Draft: ${draft}`
          : last
            ? `${last.author === 'self' ? 'You: ' : ''}${messageLabel(last)}`
            : 'Start a conversation';
    return [
      {
        id: thread.id,
        name: thread.name,
        monogram: thread.monogram,
        tone: thread.tone,
        unread: thread.unread,
        time: last?.time ?? '',
        snippet,
      },
    ];
  });
}

export function isConnectedMessage(
  message: PreviewMessage,
  adjacent: PreviewMessage | undefined,
): boolean {
  return (
    !!adjacent &&
    message.author === adjacent.author &&
    message.content.kind === 'text' &&
    adjacent.content.kind === 'text'
  );
}
