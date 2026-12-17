import { HttpClient, httpResource } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import type { Observable } from 'rxjs';
import { API_BASE_URL } from '../http/api-base-url.token';
import type {
  AddLanguageRequest,
  CreateProfileRequest,
  DiscoveredUserResponse,
  FollowListResponse,
  LanguageMatrixResponse,
  SocialStatsResponse,
  UpdateProfileRequest,
  UserPageResponse,
  UserProfileResponse,
  UserSummaryResponse,
} from './auth.models';

interface ConnectionListRequest {
  readonly userId: string;
  readonly list: 'followers' | 'following' | 'blocks';
  readonly page: number;
  readonly size: number;
}

function dailyDiscoveryParams() {
  return { utcOffsetMinutes: -new Date().getTimezoneOffset() };
}

@Service()
export class UsersApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(API_BASE_URL)}/v1/users`;

  meResource(enabled: () => boolean) {
    return httpResource<UserProfileResponse>(() =>
      enabled() ? { url: `${this.base}/me`, params: dailyDiscoveryParams(), transferCache: false } : undefined,
    );
  }

  getUser(userId: string, expand?: 'socialStats'): Observable<UserProfileResponse> {
    return this.http.get<UserProfileResponse>(
      `${this.base}/${encodeURIComponent(userId)}`,
      expand ? { params: { expand } } : undefined,
    );
  }

  isUsernameAvailable(username: string): Observable<{ username: string; available: boolean }> {
    return this.http.get<{ username: string; available: boolean }>(
      `${this.base}/username-available`,
      { params: { username } },
    );
  }

  getSocialStats(userId: string): Observable<SocialStatsResponse> {
    return this.http.get<SocialStatsResponse>(`${this.base}/${encodeURIComponent(userId)}/social`);
  }

  createMe(payload: CreateProfileRequest): Observable<UserProfileResponse> {
    return this.http.post<UserProfileResponse>(`${this.base}/me`, payload, { params: dailyDiscoveryParams() });
  }

  updateMe(payload: UpdateProfileRequest): Observable<UserProfileResponse> {
    return this.http.patch<UserProfileResponse>(`${this.base}/me`, payload, { params: dailyDiscoveryParams() });
  }

  deleteMe(): Observable<void> {
    return this.http.delete<void>(`${this.base}/me`);
  }

  uploadAvatar(imageBlob: Blob): Observable<UserProfileResponse> {
    return this.http.put<UserProfileResponse>(`${this.base}/me/avatar`, imageBlob, {
      headers: { 'Content-Type': imageBlob.type || 'image/jpeg' },
    });
  }

  getBatch(ids: readonly string[]): Observable<UserSummaryResponse[]> {
    return this.http.post<UserSummaryResponse[]>(`${this.base}/batch`, { ids });
  }

  searchResource(query: () => string | undefined) {
    return httpResource<DiscoveredUserResponse[]>(() => {
      const q = query();
      return q === undefined
        ? undefined
        : {
            url: `${this.base}/search`,
            params: { q, size: '30' },
            transferCache: false,
          };
    });
  }

  exploreResource(params: () => Record<string, string> | undefined) {
    return httpResource<UserPageResponse>(() => {
      const query = params();
      return query && { url: `${this.base}/explore`, params: query, transferCache: false };
    });
  }

  matchmakingResource(params: () => Record<string, string> | undefined) {
    return httpResource<UserPageResponse>(() => {
      const query = params();
      return query && { url: `${this.base}/matchmaking`, params: query, transferCache: false };
    });
  }

  addMyLanguage(req: AddLanguageRequest): Observable<LanguageMatrixResponse> {
    return this.http.post<LanguageMatrixResponse>(`${this.base}/me/languages`, req);
  }

  removeMyLanguage(languageCode: string): Observable<LanguageMatrixResponse> {
    return this.http.delete<LanguageMatrixResponse>(
      `${this.base}/me/languages/${encodeURIComponent(languageCode)}`,
    );
  }

  follow(userId: string): Observable<void> {
    return this.http.post<void>(`${this.base}/${encodeURIComponent(userId)}/follow`, null);
  }

  getFollowLiveNotifications(userId: string): Observable<{ muted: boolean }> {
    return this.http.get<{ muted: boolean }>(
      `${this.base}/${encodeURIComponent(userId)}/follow/live-notifications`,
    );
  }

  updateFollowLiveNotifications(userId: string, muted: boolean): Observable<void> {
    return this.http.patch<void>(
      `${this.base}/${encodeURIComponent(userId)}/follow/live-notifications`,
      { muted },
    );
  }

  unfollow(userId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${encodeURIComponent(userId)}/follow`);
  }

  connectionsResource(request: () => ConnectionListRequest | undefined) {
    return httpResource<FollowListResponse | UserSummaryResponse[]>(() => {
      const req = request();
      return req && this.connectionListRequest(req);
    });
  }

  followingPage(userId: string, size: number): Observable<FollowListResponse | UserSummaryResponse[]> {
    const { url, ...options } = this.connectionListRequest({ userId, list: 'following', page: 0, size });
    return this.http.get<FollowListResponse | UserSummaryResponse[]>(url, options);
  }

  private connectionListRequest({ userId, list, page, size }: ConnectionListRequest) {
    return list === 'blocks'
      ? { url: `${this.base}/me/blocks`, transferCache: false }
      : {
          url: `${this.base}/${encodeURIComponent(userId)}/${list}`,
          params: { page: String(page), size: String(size) },
          transferCache: false,
        };
  }

  block(userId: string): Observable<void> {
    return this.http.post<void>(`${this.base}/${encodeURIComponent(userId)}/block`, null);
  }

  unblock(userId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${encodeURIComponent(userId)}/block`);
  }
}
