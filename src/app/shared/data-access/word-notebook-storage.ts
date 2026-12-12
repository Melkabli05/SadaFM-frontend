import { HttpErrorResponse } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  catchError,
  concatMap,
  defer,
  finalize,
  from,
  map,
  of,
  shareReplay,
  switchMap,
  tap,
  toArray,
  throwError,
  type Observable,
} from 'rxjs';
import { BrowserStorage } from '../../core/services/browser-storage';
import { isRecord } from '../utils/record.utils';
import { WordNotebookApi } from './word-notebook-api';

const STORAGE_KEY_PREFIX = 'sadafm:word_notebook:v1:';
const SYNC_KEY_PREFIX = 'sadafm:word_notebook_sync:v1:';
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

type PendingChange =
  | { readonly key: string; readonly kind: 'upsert'; readonly entry: NotebookWord }
  | { readonly key: string; readonly kind: 'review'; readonly id: string }
  | { readonly key: string; readonly kind: 'delete'; readonly id: string };

interface SyncState {
  readonly pending: readonly PendingChange[];
}

function normalizeWord(word: string): string {
  return word.trim().toLocaleLowerCase();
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
    Number.isFinite(value['savedAt']) &&
    (value['reviewedAt'] === undefined ||
      (typeof value['reviewedAt'] === 'number' && Number.isFinite(value['reviewedAt'])))
  );
}

function isNotebookWordList(value: unknown): value is readonly NotebookWord[] {
  return Array.isArray(value) && value.length <= MAX_NOTEBOOK_WORDS && value.every(isNotebookWord);
}

function isPendingChange(value: unknown): value is PendingChange {
  if (!isRecord(value) || typeof value['key'] !== 'string') return false;
  if (value['kind'] === 'upsert') return isNotebookWord(value['entry']);
  return (
    (value['kind'] === 'review' || value['kind'] === 'delete') && typeof value['id'] === 'string'
  );
}

function isSyncState(value: unknown): value is SyncState {
  return (
    isRecord(value) &&
    Array.isArray(value['pending']) &&
    value['pending'].length <= 10000 &&
    value['pending'].every(isPendingChange)
  );
}

@Service()
export class WordNotebookStorage {
  private readonly storage = inject(BrowserStorage);
  private readonly api = inject(WordNotebookApi, { optional: true });
  private readonly syncRequests = new Map<string, Observable<readonly NotebookWord[]>>();
  private readonly syncAgain = new Set<string>();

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
    this.ensureSyncState(userId);
    const current = this.read(userId);
    if (current.some((entry) => normalizeWord(entry.word) === normalizeWord(cleanWord)))
      return current;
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
    this.storage.setJson('local', key, [entry, ...current]);
    const persisted = this.read(userId);
    if (!persisted.some((saved) => saved.id === entry.id)) return null;
    this.enqueue(userId, { key: this.operationKey(), kind: 'upsert', entry });
    return persisted;
  }

  markReviewed(
    userId: string,
    id: string,
    reviewedAt = Date.now(),
  ): readonly NotebookWord[] | null {
    const key = this.storageKey(userId);
    if (!key || !id) return null;
    this.ensureSyncState(userId);
    const current = this.read(userId);
    if (!current.some((entry) => entry.id === id)) return null;
    const next = current.map((entry) => (entry.id === id ? { ...entry, reviewedAt } : entry));
    this.storage.setJson('local', key, next);
    const persisted = this.read(userId);
    if (!persisted.some((entry) => entry.id === id && entry.reviewedAt === reviewedAt)) return null;
    this.enqueue(userId, { key: this.operationKey(), kind: 'review', id });
    return persisted;
  }

  remove(userId: string, word: string): readonly NotebookWord[] {
    const key = this.storageKey(userId);
    if (!key) return [];
    this.ensureSyncState(userId);
    const target = normalizeWord(word);
    const current = this.read(userId);
    const removed = current.filter((entry) => normalizeWord(entry.word) === target);
    const next = current.filter((entry) => normalizeWord(entry.word) !== target);
    this.storage.setJson('local', key, next);
    for (const entry of removed) {
      this.enqueue(userId, { key: this.operationKey(), kind: 'delete', id: entry.id });
    }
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
    this.ensureSyncState(userId);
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
    if (!saved || saved.word !== cleanWord || saved.clue !== cleanClue) return null;
    this.enqueue(userId, { key: this.operationKey(), kind: 'upsert', entry: updatedEntry });
    return persisted;
  }

  synchronize(userId: string): Observable<readonly NotebookWord[]> {
    const cleanUserId = userId.trim();
    if (!cleanUserId || !this.api?.available) return of(this.read(cleanUserId));
    const current = this.syncRequests.get(cleanUserId);
    if (current) {
      this.syncAgain.add(cleanUserId);
      return current;
    }

    let completed = false;
    const request = defer(() => this.synchronizeOnce(cleanUserId)).pipe(
      tap(() => (completed = true)),
      catchError(() => of(this.read(cleanUserId))),
      finalize(() => {
        this.syncRequests.delete(cleanUserId);
        if (
          completed &&
          this.syncAgain.delete(cleanUserId) &&
          this.readSyncState(cleanUserId).pending.length
        ) {
          Promise.resolve().then(() => this.synchronize(cleanUserId).subscribe());
        }
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.syncRequests.set(cleanUserId, request);
    return request;
  }

  private synchronizeOnce(userId: string): Observable<readonly NotebookWord[]> {
    const state = this.ensureSyncState(userId);
    const pending = state.pending;
    return this.api!.list().pipe(
      switchMap((remoteEntries) => {
        let serverEntries = [...remoteEntries];
        const remappedIds = new Map<string, string>();
        if (!pending.length) {
          const latestState = this.readSyncState(userId);
          const merged = this.mergePending(remoteEntries, latestState.pending, this.read(userId));
          this.writeLocal(userId, merged);
          this.writeSyncState(userId, { pending: latestState.pending });
          return of(merged);
        }
        return from(pending).pipe(
          concatMap((change) => {
            const sourceId = change.kind === 'upsert' ? change.entry.id : change.id;
            const entry = change.kind === 'upsert' ? change.entry : undefined;
            const matchingWord = entry
              ? serverEntries.find(
                  (candidate) => normalizeWord(candidate.word) === normalizeWord(entry.word),
                )
              : undefined;
            const entryId = remappedIds.get(sourceId) ?? matchingWord?.id ?? sourceId;
            let operation: Observable<NotebookWord | void>;
            if (change.kind === 'upsert' && entry) {
              operation = this.api!.upsert(entryId, { ...entry, id: entryId });
            } else if (change.kind === 'review') {
              operation = serverEntries.some((candidate) => candidate.id === entryId)
                ? this.api!.markReviewed(entryId)
                : of(undefined);
            } else {
              operation = this.api!.remove(entryId);
            }
            return operation.pipe(
              tap((result) => {
                if (!result) {
                  if (change.kind === 'delete')
                    serverEntries = serverEntries.filter((candidate) => candidate.id !== entryId);
                  return;
                }
                if (change.kind === 'upsert' && result.id !== sourceId) {
                  remappedIds.set(sourceId, result.id);
                  this.remapEntryId(userId, sourceId, result.id, result);
                }
                serverEntries = [
                  ...serverEntries.filter(
                    (candidate) =>
                      candidate.id !== result.id &&
                      normalizeWord(candidate.word) !== normalizeWord(result.word),
                  ),
                  result,
                ];
              }),
              catchError((error: unknown) =>
                change.kind === 'review' &&
                error instanceof HttpErrorResponse &&
                error.status === 404
                  ? of(undefined)
                  : throwError(() => error),
              ),
              tap(() => this.removePending(userId, change.key)),
            );
          }),
          toArray(),
          switchMap(() => this.api!.list()),
          tap((latest) => {
            const latestState = this.readSyncState(userId);
            const merged = this.mergePending(latest, latestState.pending, this.read(userId));
            this.writeLocal(userId, merged);
            this.writeSyncState(userId, { pending: latestState.pending });
          }),
          map(() => this.read(userId)),
        );
      }),
    );
  }

  private mergePending(
    remote: readonly NotebookWord[],
    pending: readonly PendingChange[],
    local: readonly NotebookWord[],
  ): readonly NotebookWord[] {
    let result = [...remote];
    for (const change of pending) {
      const id = change.kind === 'upsert' ? change.entry.id : change.id;
      if (change.kind === 'upsert') {
        result = [change.entry, ...result.filter((entry) => entry.id !== id)];
      } else if (change.kind === 'delete') {
        result = result.filter((entry) => entry.id !== id);
      } else {
        const reviewed = local.find((entry) => entry.id === id);
        if (reviewed)
          result = result.map((entry) =>
            entry.id === id ? { ...entry, reviewedAt: reviewed.reviewedAt } : entry,
          );
      }
    }
    return result;
  }

  private remapEntryId(userId: string, oldId: string, newId: string, saved: NotebookWord): void {
    const current = this.read(userId);
    const localEntry = current.find((entry) => entry.id === oldId);
    const replacement = localEntry ? { ...localEntry, id: newId } : saved;
    const next = [
      replacement,
      ...current.filter(
        (entry) =>
          entry.id !== oldId &&
          entry.id !== newId &&
          normalizeWord(entry.word) !== normalizeWord(saved.word),
      ),
    ];
    this.writeLocal(userId, next);
    const state = this.readSyncState(userId);
    this.writeSyncState(userId, {
      ...state,
      pending: state.pending.map((change) => {
        if (change.kind === 'upsert' && change.entry.id === oldId) {
          return { ...change, entry: { ...change.entry, id: newId } };
        }
        if (change.kind !== 'upsert' && change.id === oldId) return { ...change, id: newId };
        return change;
      }),
    });
  }

  private ensureSyncState(userId: string): SyncState {
    const key = this.syncStorageKey(userId);
    const raw = this.storage.getString('local', key);
    if (raw !== null) {
      const state = this.storage.getJson<SyncState | null>(
        'local',
        key,
        (value): value is SyncState | null => value === null || isSyncState(value),
        null,
      );
      if (state) return state;
    }
    const migrated: SyncState = {
      pending: this.read(userId).map((entry) => ({
        key: this.operationKey(),
        kind: 'upsert',
        entry,
      })),
    };
    this.writeSyncState(userId, migrated);
    return migrated;
  }

  private readSyncState(userId: string): SyncState {
    const key = this.syncStorageKey(userId);
    return this.storage.getJson<SyncState>('local', key, isSyncState, { pending: [] });
  }

  private enqueue(userId: string, change: PendingChange): void {
    const state = this.readSyncState(userId);
    const id = change.kind === 'upsert' ? change.entry.id : change.id;
    let pending = [...state.pending];
    if (change.kind === 'upsert') {
      const lastDelete = pending.reduce(
        (last, candidate, index) =>
          candidate.kind === 'delete' && candidate.id === id ? index : last,
        -1,
      );
      pending = pending.filter(
        (candidate, index) =>
          index <= lastDelete ||
          (!(candidate.kind === 'upsert' && candidate.entry.id === id) &&
            !(candidate.kind === 'review' && candidate.id === id)),
      );
    } else if (change.kind === 'review') {
      pending = pending.filter(
        (candidate) => !(candidate.kind === 'review' && candidate.id === id),
      );
    } else {
      pending = pending.filter(
        (candidate) =>
          !(candidate.kind === 'review' && candidate.id === id) &&
          !(candidate.kind === 'delete' && candidate.id === id),
      );
    }
    this.writeSyncState(userId, { ...state, pending: [...pending, change] });
    if (this.api?.available) this.synchronize(userId).subscribe();
  }

  private removePending(userId: string, key: string): void {
    const state = this.readSyncState(userId);
    this.writeSyncState(userId, {
      ...state,
      pending: state.pending.filter((change) => change.key !== key),
    });
  }

  private writeLocal(userId: string, entries: readonly NotebookWord[]): void {
    const key = this.storageKey(userId);
    if (key) this.storage.setJson('local', key, entries);
  }

  private writeSyncState(userId: string, state: SyncState): void {
    this.storage.setJson('local', this.syncStorageKey(userId), state);
  }

  private operationKey(): string {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  private storageKey(userId: string): string | null {
    const cleanUserId = userId.trim();
    return cleanUserId ? `${STORAGE_KEY_PREFIX}${encodeURIComponent(cleanUserId)}` : null;
  }

  private syncStorageKey(userId: string): string {
    return `${SYNC_KEY_PREFIX}${encodeURIComponent(userId.trim())}`;
  }
}
