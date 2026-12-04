import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import type { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import type { EngagementSuggestionsResponse } from '../models/engagement-suggestion.model';

@Service()
export class EngagementSuggestionsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(API_BASE_URL)}/v1/voice-rooms`;

  get(roomId: string, language: string): Observable<EngagementSuggestionsResponse> {
    return this.http.get<EngagementSuggestionsResponse>(
      `${this.base}/${encodeURIComponent(roomId)}/activity/suggestions`,
      { params: { language } },
    );
  }
}
