export interface DiscussionTopicPresentation {
  readonly text: string;
  readonly canExpand: boolean;
  readonly replyPreview: string;
  readonly ariaLabel: string;
}

export const TOPIC_MAX_LENGTH = 200;
const TOPIC_EXPAND_CHAR_THRESHOLD = 95;
const TOPIC_EXPAND_LINE_THRESHOLD = 3;
const TOPIC_REPLY_PREVIEW_MAX_CHARS = 72;

// Mirrors form-validators.ts without pulling @angular/* into pure node:test units.
// eslint-disable-next-line no-control-regex
const TOPIC_CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F]/g;
const TOPIC_INVISIBLE_CHARS =
  // eslint-disable-next-line no-misleading-character-class
  /[\u00AD\u034F\u061C\u115F\u1160\u180E\u200B\u200E-\u200F\u202A-\u202E\u2060-\u206F\u2800\u3164\uFEFF\uFFA0]/g;
const TOPIC_BLOCKED_IMAGE_PATTERN =
  /(?:data:image\/|<img\b|!\[[^\]]*\]\([^)]+\)|https?:\/\/\S+\.(?:png|jpe?g|webp|gif|svg|bmp|avif)(?:[?#]\S*)?)/i;

export function normalizeTopicDraft(rawTopic: string | null | undefined): string {
  const normalized = (rawTopic ?? '').replace(/\r\n?/g, '\n');
  return normalized.replace(TOPIC_CONTROL_CHARS, ' ').replace(TOPIC_INVISIBLE_CHARS, '').trim();
}

export function canSaveTopicDraft(
  rawDraft: string,
  currentTopic: string | null | undefined,
): boolean {
  if (TOPIC_BLOCKED_IMAGE_PATTERN.test(rawDraft)) return false;
  const normalizedDraft = normalizeTopicDraft(rawDraft);
  if (!normalizedDraft) return false;
  const normalizedCurrent = normalizeTopicDraft(currentTopic);
  return normalizedDraft !== normalizedCurrent;
}

export function buildTopicReplyPreview(text: string): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= TOPIC_REPLY_PREVIEW_MAX_CHARS) return collapsed;
  return `${collapsed.slice(0, TOPIC_REPLY_PREVIEW_MAX_CHARS - 1).trimEnd()}…`;
}

export function buildDiscussionTopicPresentation(
  rawTopic: string | null | undefined,
): DiscussionTopicPresentation | null {
  const text = rawTopic?.trim() ?? '';
  if (!text) return null;

  const lineCount = text.split(/\r?\n/).length;
  return {
    text,
    canExpand: text.length > TOPIC_EXPAND_CHAR_THRESHOLD || lineCount >= TOPIC_EXPAND_LINE_THRESHOLD,
    replyPreview: buildTopicReplyPreview(text),
    ariaLabel: `Chat topic: ${text}`,
  };
}
