import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../core/http/api-base-url.token';
import { WordNotebookStorage, type NotebookWord } from './word-notebook-storage';

describe('WordNotebookStorage synchronization', () => {
  const userId = 'notebook-sync-test-user';
  const localKey = `sadafm:word_notebook:v1:${encodeURIComponent(userId)}`;
  const syncKey = `sadafm:word_notebook_sync:v1:${encodeURIComponent(userId)}`;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.removeItem(localKey);
    localStorage.removeItem(syncKey);
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'https://api.test' },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem(localKey);
    localStorage.removeItem(syncKey);
  });

  it('imports existing browser entries, then reads the canonical account copy', async () => {
    const legacyEntry: NotebookWord = {
      id: 'legacy-entry',
      word: 'Eventually',
      clue: 'After some time',
      categoryLabel: 'Word Clue',
      languageCode: 'en',
      savedAt: 1_700_000_000_000,
    };
    localStorage.setItem(localKey, JSON.stringify([legacyEntry]));
    const storage = TestBed.inject(WordNotebookStorage);
    const synchronized = firstValueFrom(storage.synchronize(userId));

    const initialRead = http.expectOne('https://api.test/v1/users/me/notebook');
    expect(initialRead.request.method).toBe('GET');
    initialRead.flush([]);

    const importRequest = http.expectOne('https://api.test/v1/users/me/notebook/legacy-entry');
    expect(importRequest.request.method).toBe('PUT');
    expect(importRequest.request.body).toEqual({
      word: 'Eventually',
      clue: 'After some time',
      categoryLabel: 'Word Clue',
      languageCode: 'en',
      savedAt: 1_700_000_000_000,
    });
    importRequest.flush(legacyEntry);

    const finalRead = http.expectOne('https://api.test/v1/users/me/notebook');
    expect(finalRead.request.method).toBe('GET');
    finalRead.flush([legacyEntry]);

    await expect(synchronized).resolves.toEqual([legacyEntry]);
    expect(storage.read(userId)).toEqual([legacyEntry]);
    expect(JSON.parse(localStorage.getItem(syncKey) ?? '{}').pending).toEqual([]);
  });

  it('restores a remote notebook when there is no local cache', async () => {
    const remoteEntry: NotebookWord = {
      id: 'server-entry',
      word: 'مرحبا',
      clue: 'Hello',
      languageCode: 'ar',
      savedAt: 1_700_000_000_000,
    };
    const storage = TestBed.inject(WordNotebookStorage);
    const synchronized = firstValueFrom(storage.synchronize(userId));

    const read = http.expectOne('https://api.test/v1/users/me/notebook');
    read.flush([
      {
        ...remoteEntry,
        categoryLabel: null,
        personalNote: null,
        reviewedAt: null,
      },
    ]);

    await expect(synchronized).resolves.toEqual([remoteEntry]);
    expect(storage.read(userId)).toEqual([remoteEntry]);
  });

  it('keeps unsent operations queued after a network failure', async () => {
    const legacyEntry: NotebookWord = {
      id: 'offline-entry',
      word: 'To break the ice',
      clue: 'Start a conversation',
      savedAt: 1_700_000_000_000,
    };
    localStorage.setItem(localKey, JSON.stringify([legacyEntry]));
    const storage = TestBed.inject(WordNotebookStorage);
    const synchronized = firstValueFrom(storage.synchronize(userId));
    const read = http.expectOne('https://api.test/v1/users/me/notebook');
    read.error(new ProgressEvent('network error'));

    await expect(synchronized).resolves.toEqual([legacyEntry]);
    expect(JSON.parse(localStorage.getItem(syncKey) ?? '{}').pending).toHaveLength(1);
  });
});
