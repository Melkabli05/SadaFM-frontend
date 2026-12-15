import { HttpClient, httpResource } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import type { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import type {
  NotificationFilter,
  NotificationPageDto,
  PushDeviceTokenPayload,
  UnreadCountDto,
} from '../models/notification.model';

export const NOTIFICATIONS_PAGE_SIZE = 20;

@Service()
export class NotificationsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(API_BASE_URL)}/v1/notifications`;

  unreadCountResource(enabled: () => boolean) {
    return httpResource<UnreadCountDto>(() =>
      enabled() ? { url: `${this.base}/unread-count`, transferCache: false } : undefined,
    );
  }

  inboxResource(enabled: () => boolean) {
    return httpResource<NotificationPageDto>(() =>
      enabled()
        ? {
            url: this.base,
            params: { size: String(NOTIFICATIONS_PAGE_SIZE) },
            transferCache: false,
          }
        : undefined,
    );
  }

  fetchPage(
    afterCreatedAt: string,
    afterId: string,
    size = NOTIFICATIONS_PAGE_SIZE,
  ): Observable<NotificationPageDto> {
    return this.http.get<NotificationPageDto>(this.base, {
      params: { size: String(size), afterCreatedAt, afterId },
      transferCache: false,
    });
  }

  markRead(id: string): Observable<void> {
    return this.http.patch<void>(`${this.base}/${encodeURIComponent(id)}/read`, {});
  }

  markReadThrough(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/mark-read-through/${encodeURIComponent(id)}`, {});
  }

  deleteOne(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${encodeURIComponent(id)}`);
  }

  clearFilter(filter: NotificationFilter = 'all'): Observable<void> {
    return this.http.delete<void>(this.base, filter === 'all' ? undefined : { params: { filter } });
  }

  registerPushDeviceToken(payload: PushDeviceTokenPayload): Observable<void> {
    return this.http.post<void>(`${this.base}/push-subscriptions`, payload);
  }

  removePushDeviceToken(token: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/push-subscriptions`, {
      body: { token },
    });
  }
}
