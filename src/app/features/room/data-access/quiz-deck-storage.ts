import { inject, Service } from '@angular/core';
import { BrowserStorage } from '../../../core/services/browser-storage';
import type { SavedQuizDeck } from '../models/saved-quiz-deck.model';
import {
  MAX_QUIZ_CHAIN_ITEMS,
  type QuizChainItem,
} from '../utils/engagement-categories';

const STORAGE_KEY_PREFIX = 'sadafm:engagement_quiz_decks:v1:';
export const MAX_SAVED_QUIZ_DECKS = 20;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isQuizChainItem(value: unknown): value is QuizChainItem {
  if (!isRecord(value)) return false;
  return (
    typeof value['id'] === 'string' &&
    value['id'].length <= 120 &&
    typeof value['prompt'] === 'string' &&
    value['prompt'].trim().length > 0 &&
    value['prompt'].length <= 200 &&
    Array.isArray(value['options']) &&
    value['options'].length >= 2 &&
    value['options'].length <= 4 &&
    value['options'].every(
      (option) =>
        typeof option === 'string' && option.trim().length > 0 && option.length <= 160,
    ) &&
    typeof value['answerIndex'] === 'number' &&
    Number.isInteger(value['answerIndex']) &&
    value['answerIndex'] >= 0 &&
    value['answerIndex'] < value['options'].length &&
    (value['categoryId'] === undefined || typeof value['categoryId'] === 'string') &&
    (value['categoryLabel'] === undefined || typeof value['categoryLabel'] === 'string')
  );
}

function isSavedQuizDeck(value: unknown): value is SavedQuizDeck {
  if (!isRecord(value)) return false;
  return (
    typeof value['id'] === 'string' &&
    value['id'].length <= 120 &&
    typeof value['name'] === 'string' &&
    value['name'].trim().length >= 2 &&
    value['name'].length <= 40 &&
    typeof value['categoryLabel'] === 'string' &&
    value['categoryLabel'].length <= 60 &&
    typeof value['createdAt'] === 'number' &&
    Array.isArray(value['items']) &&
    value['items'].length >= 2 &&
    value['items'].length <= MAX_QUIZ_CHAIN_ITEMS &&
    value['items'].every(isQuizChainItem)
  );
}

function isSavedQuizDeckList(value: unknown): value is readonly SavedQuizDeck[] {
  return (
    Array.isArray(value) &&
    value.length <= MAX_SAVED_QUIZ_DECKS &&
    value.every(isSavedQuizDeck)
  );
}

function createDeckId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

@Service()
export class QuizDeckStorage {
  private readonly storage = inject(BrowserStorage);

  read(userId: string): readonly SavedQuizDeck[] {
    const key = this.storageKey(userId);
    if (!key) return [];
    return this.storage.getJson<readonly SavedQuizDeck[]>('local', key, isSavedQuizDeckList, []);
  }

  save(
    userId: string,
    name: string,
    categoryLabel: string,
    items: readonly QuizChainItem[],
  ): readonly SavedQuizDeck[] | null {
    const key = this.storageKey(userId);
    const cleanName = name.trim().slice(0, 40);
    const safeItems = items.slice(0, MAX_QUIZ_CHAIN_ITEMS);
    if (
      !key ||
      cleanName.length < 2 ||
      safeItems.length < 2 ||
      !safeItems.every(isQuizChainItem)
    ) {
      return null;
    }

    const current = this.read(userId);
    if (current.length >= MAX_SAVED_QUIZ_DECKS) return null;
    if (current.some((deck) => deck.name.toLowerCase() === cleanName.toLowerCase())) return null;

    const deck: SavedQuizDeck = {
      id: createDeckId(),
      name: cleanName,
      categoryLabel: categoryLabel.trim().slice(0, 60),
      items: safeItems,
      createdAt: Date.now(),
    };
    const next = [deck, ...current];
    this.storage.setJson('local', key, next);
    const persisted = this.read(userId);
    return persisted.some((savedDeck) => savedDeck.id === deck.id) ? persisted : null;
  }

  delete(userId: string, deckId: string): readonly SavedQuizDeck[] {
    const key = this.storageKey(userId);
    if (!key) return [];
    const next = this.read(userId).filter((deck) => deck.id !== deckId);
    this.storage.setJson('local', key, next);
    return next;
  }

  private storageKey(userId: string): string | null {
    const cleanUserId = userId.trim();
    return cleanUserId ? `${STORAGE_KEY_PREFIX}${encodeURIComponent(cleanUserId)}` : null;
  }
}
