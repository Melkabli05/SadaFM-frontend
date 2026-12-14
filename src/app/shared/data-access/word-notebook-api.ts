import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { map, type Observable } from 'rxjs';
import { API_BASE_URL } from '../../core/http/api-base-url.token';
import type { NotebookWord } from './word-notebook-storage';

interface NotebookWordResponse extends Omit<
  NotebookWord,
  'categoryLabel' | 'personalNote' | 'languageCode' | 'reviewedAt'
> {
  readonly categoryLabel?: string | null;
  readonly personalNote?: string | null;
  readonly languageCode?: string | null;
  readonly reviewedAt?: number | null;
}

function normalizeEntry(entry: NotebookWordResponse): NotebookWord {
  return {
    id: entry.id,
    word: entry.word,
    clue: entry.clue,
    ...(entry.categoryLabel ? { categoryLabel: entry.categoryLabel } : {}),
    ...(entry.personalNote ? { personalNote: entry.personalNote } : {}),
    ...(entry.languageCode ? { languageCode: entry.languageCode } : {}),
    savedAt: entry.savedAt,
    ...(typeof entry.reviewedAt === 'number' ? { reviewedAt: entry.reviewedAt } : {}),
  };
}

@Service()
export class WordNotebookApi {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly base = `${inject(API_BASE_URL)}/v1/users/me/notebook`;

  get available(): boolean {
    return this.http !== null;
  }

  list(): Observable<NotebookWord[]> {
    return this.http!.get<NotebookWordResponse[]>(this.base).pipe(
      map((entries) => entries.map(normalizeEntry)),
    );
  }

  upsert(entryId: string, entry: NotebookWord): Observable<NotebookWord> {
    const body: Omit<NotebookWord, 'id'> & { id?: string } = { ...entry };
    delete body.id;
    return this.http!.put<NotebookWordResponse>(
      `${this.base}/${encodeURIComponent(entryId)}`,
      body,
    ).pipe(map(normalizeEntry));
  }

  markReviewed(entryId: string): Observable<NotebookWord> {
    return this.http!.post<NotebookWordResponse>(
      `${this.base}/${encodeURIComponent(entryId)}/review`,
      null,
    ).pipe(map(normalizeEntry));
  }

  remove(entryId: string): Observable<void> {
    return this.http!.delete<void>(`${this.base}/${encodeURIComponent(entryId)}`);
  }
}
