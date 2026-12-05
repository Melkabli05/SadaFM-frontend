import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import type { Observable } from 'rxjs';
import { API_BASE_URL } from '../../core/http/api-base-url.token';
import type { EngagementProgressResponse } from '../models/engagement-gamification.model';

@Service()
export class EngagementGamificationApi {
  private readonly http = inject(HttpClient);
  private readonly progressUrl = `${inject(API_BASE_URL)}/v1/engagement-gamification/me`;

  getMyProgress(): Observable<EngagementProgressResponse> {
    return this.http.get<EngagementProgressResponse>(this.progressUrl);
  }
}
