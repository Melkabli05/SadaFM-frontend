import type { DiscussionMessage } from '../models/live-room.model';
import { notebookPhraseForMessage } from './chat-learning.utils';

function message(overrides: Partial<DiscussionMessage>): DiscussionMessage {
  return {
    id: 'm1',
    author: 'Ana',
    avatarText: 'A',
    avatarClass: '',
    timeLabel: '',
    text: 'bonjour tout le monde',
    reactions: [],
    ...overrides,
  };
}

describe('notebookPhraseForMessage', () => {
  it('saves a plain message with its author as context', () => {
    expect(notebookPhraseForMessage(message({}))).toEqual({
      phrase: 'bonjour tout le monde',
      clue: 'From Ana in room chat',
    });
  });

  it('prefers the translation as the clue when there is one', () => {
    expect(notebookPhraseForMessage(message({}), 'hello everyone')?.clue).toBe('hello everyone');
  });

  it('saves the corrected phrase, not the original', () => {
    const corrected = message({
      text: 'I goes home → I go home',
      correction: {
        originalParts: [{ text: 'I goes home', changed: true }],
        correctedParts: [{ text: 'I go home', changed: true }],
        tip: 'Use the base verb after I.',
        status: 'PENDING',
        canResolve: false,
      },
    });
    expect(notebookPhraseForMessage(corrected)).toEqual({
      phrase: 'I go home',
      clue: 'I goes home',
      personalNote: 'Use the base verb after I.',
    });
  });

  it('refuses GIFs, system notices and over-long messages', () => {
    expect(
      notebookPhraseForMessage(message({ gifUrl: 'https://static.klipy.com/x.gif' })),
    ).toBeNull();
    expect(notebookPhraseForMessage(message({ isSystem: true }))).toBeNull();
    expect(notebookPhraseForMessage(message({ text: 'a'.repeat(121) }))).toBeNull();
  });
});
