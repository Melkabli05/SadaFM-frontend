import type { DiscussionMessage } from '../models/live-room.model';

/** The notebook stores a word or short phrase (see WordNotebookStorage's 120-char cap). */
export const MAX_NOTEBOOK_PHRASE_LENGTH = 120;

export interface NotebookPhrase {
  readonly phrase: string;
  readonly clue: string;
  readonly personalNote?: string;
}

/**
 * What "Save to notebook" keeps from a chat message: a corrected phrase with its original and optional tip, otherwise
 * the message text with who said it as context. Null when there is nothing saveable — a GIF, a system notice, or a
 * message too long to be a phrase (saving a truncated sentence would teach the wrong thing).
 */
export function notebookPhraseForMessage(
  message: DiscussionMessage,
  translationText?: string,
): NotebookPhrase | null {
  if (message.isSystem || message.gifUrl) return null;
  if (message.correction) {
    const phrase = message.correction.correctedParts
      .map((part) => part.text)
      .join('')
      .trim();
    const original = message.correction.originalParts
      .map((part) => part.text)
      .join('')
      .trim();
    if (!phrase || phrase.length > MAX_NOTEBOOK_PHRASE_LENGTH) return null;
    const personalNote = message.correction.tip?.trim();
    return {
      phrase,
      clue: translationText?.trim() || original,
      ...(personalNote ? { personalNote } : {}),
    };
  }
  const phrase = message.text.trim();
  if (!phrase || phrase.length > MAX_NOTEBOOK_PHRASE_LENGTH) return null;
  return {
    phrase,
    clue: translationText?.trim() || `From ${message.author} in room chat`,
  };
}
