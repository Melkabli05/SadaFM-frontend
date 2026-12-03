export interface DiscussionTopicPresentation {
  readonly text: string;
  readonly canExpand: boolean;
  readonly ariaLabel: string;
}

const TOPIC_EXPAND_CHAR_THRESHOLD = 110;
const TOPIC_EXPAND_LINE_THRESHOLD = 3;

export function buildDiscussionTopicPresentation(
  rawTopic: string | null | undefined,
): DiscussionTopicPresentation | null {
  const text = rawTopic?.trim() ?? '';
  if (!text) return null;

  const lineCount = text.split(/\r?\n/).length;
  return {
    text,
    canExpand: text.length > TOPIC_EXPAND_CHAR_THRESHOLD || lineCount >= TOPIC_EXPAND_LINE_THRESHOLD,
    ariaLabel: `Chat topic: ${text}`,
  };
}
