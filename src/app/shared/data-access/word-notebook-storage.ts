import { inject, Service } from '@angular/core';
import { BrowserStorage } from '../../core/services/browser-storage';
import { isRecord } from '../utils/record.utils';

const STORAGE_KEY_PREFIX = 'sadafm:word_notebook:v1:';
export const MAX_NOTEBOOK_WORDS = 200;

export interface NotebookWord {
  readonly id: string;
  readonly word: string;
  readonly clue: string;
  readonly categoryLabel?: string;
  readonly personalNote?: string;
  readonly languageCode?: string;
  readonly savedAt: number;
  readonly reviewedAt?: number;
}

function normalizeWord(word: string): string {
  return word.trim().toLowerCase();
}

function isNotebookWord(value: unknown): value is NotebookWord {
  if (!isRecord(value)) return false;
  return (
    typeof value['id'] === 'string' &&
    value['id'].length <= 120 &&
    typeof value['word'] === 'string' &&
    value['word'].trim().length > 0 &&
    value['word'].length <= 120 &&
    typeof value['clue'] === 'string' &&
    value['clue'].length <= 300 &&
    (value['categoryLabel'] === undefined ||
      (typeof value['categoryLabel'] === 'string' && value['categoryLabel'].length <= 60)) &&
    (value['personalNote'] === undefined ||
      (typeof value['personalNote'] === 'string' && value['personalNote'].length <= 500)) &&
    (value['languageCode'] === undefined ||
      (typeof value['languageCode'] === 'string' && value['languageCode'].length <= 40)) &&
    typeof value['savedAt'] === 'number' &&
    (value['reviewedAt'] === undefined ||
      (typeof value['reviewedAt'] === 'number' && Number.isFinite(value['reviewedAt'])))
  );
}

function isNotebookWordList(value: unknown): value is readonly NotebookWord[] {
  return Array.isArray(value) && value.length <= MAX_NOTEBOOK_WORDS && value.every(isNotebookWord);
}

/**
 * Local-only vocabulary notebook for revealed Word Clue answers.
 * Same per-user localStorage pattern as QuizDeckStorage; nothing is sent
 * to the server.
 */
@Service()
export class WordNotebookStorage {
  private readonly storage = inject(BrowserStorage);

  read(userId: string): readonly NotebookWord[] {
    const key = this.storageKey(userId);
    if (!key) return [];
    return this.storage.getJson<readonly NotebookWord[]>('local', key, isNotebookWordList, []);
  }

  has(userId: string, word: string): boolean {
    const target = normalizeWord(word);
    return (
      target.length > 0 && this.read(userId).some((entry) => normalizeWord(entry.word) === target)
    );
  }

  /** Returns the updated list, or null if the word could not be saved. */
  save(
    userId: string,
    word: string,
    clue: string,
    categoryLabel?: string,
    personalNote?: string,
    languageCode?: string,
  ): readonly NotebookWord[] | null {
    const key = this.storageKey(userId);
    const cleanWord = word.trim().slice(0, 120);
    if (!key || !cleanWord) return null;
    const current = this.read(userId);
    if (current.some((entry) => normalizeWord(entry.word) === normalizeWord(cleanWord))) {
      return current;
    }
    if (current.length >= MAX_NOTEBOOK_WORDS) return null;
    const entry: NotebookWord = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      word: cleanWord,
      clue: clue.trim().slice(0, 300),
      ...(categoryLabel?.trim() ? { categoryLabel: categoryLabel.trim().slice(0, 60) } : {}),
      ...(personalNote?.trim() ? { personalNote: personalNote.trim().slice(0, 500) } : {}),
      ...(languageCode?.trim() ? { languageCode: languageCode.trim().slice(0, 40) } : {}),
      savedAt: Date.now(),
    };
    const next = [entry, ...current];
    this.storage.setJson('local', key, next);
    const persisted = this.read(userId);
    return persisted.some((saved) => saved.id === entry.id) ? persisted : null;
  }

  markReviewed(
    userId: string,
    id: string,
    reviewedAt = Date.now(),
  ): readonly NotebookWord[] | null {
    const key = this.storageKey(userId);
    if (!key || !id) return null;

    const current = this.read(userId);
    if (!current.some((entry) => entry.id === id)) return null;
    const next = current.map((entry) => (entry.id === id ? { ...entry, reviewedAt } : entry));
    this.storage.setJson('local', key, next);
    const persisted = this.read(userId);
    return persisted.some((entry) => entry.id === id && entry.reviewedAt === reviewedAt)
      ? persisted
      : null;
  }

  remove(userId: string, word: string): readonly NotebookWord[] {
    const key = this.storageKey(userId);
    if (!key) return [];
    const target = normalizeWord(word);
    const next = this.read(userId).filter((entry) => normalizeWord(entry.word) !== target);
    this.storage.setJson('local', key, next);
    return next;
  }

  update(
    userId: string,
    id: string,
    word: string,
    clue: string,
    personalNote: string,
  ): readonly NotebookWord[] | null {
    const key = this.storageKey(userId);
    const cleanWord = word.trim().slice(0, 120);
    if (!key || !id || !cleanWord) return null;

    const current = this.read(userId);
    const original = current.find((entry) => entry.id === id);
    if (!original) return null;
    if (
      current.some(
        (entry) => entry.id !== id && normalizeWord(entry.word) === normalizeWord(cleanWord),
      )
    ) {
      return null;
    }

    const cleanClue = clue.trim().slice(0, 300);
    const cleanNote = personalNote.trim().slice(0, 500);
    const updatedEntry: NotebookWord = {
      ...original,
      word: cleanWord,
      clue: cleanClue,
      ...(cleanNote ? { personalNote: cleanNote } : { personalNote: undefined }),
      reviewedAt: undefined,
    };
    const next = current.map((entry) => (entry.id === id ? updatedEntry : entry));
    this.storage.setJson('local', key, next);
    const persisted = this.read(userId);
    const saved = persisted.find((entry) => entry.id === id);
    return saved?.word === cleanWord && saved.clue === cleanClue ? persisted : null;
  }

  private storageKey(userId: string): string | null {
    const cleanUserId = userId.trim();
    return cleanUserId ? `${STORAGE_KEY_PREFIX}${encodeURIComponent(cleanUserId)}` : null;
  }
}
