import { HttpBackend, HttpClient } from '@angular/common/http';
import { map, switchMap } from 'rxjs';
import { inject, Service } from '@angular/core';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';

import type {
  DmConversation,
  DmEmoji,
  DmMessage,
  DmMessageContext,
  DmPage,
  DmPageDirection,
  DmReaction,
  DmReportReason,
  DmSend,
  DmTab,
  DmThreadChanges,
  DmUnreadCount,
  DmVoicePlaybackGrant,
  DmVoiceUploadGrant,
  DmVoiceUploadRequest,
} from '../models/dm.models';

@Service()
export class DmApi {
  private readonly http = inject(HttpClient);
  // Object storage must not receive Auth0, DPoP, or application interceptors.
  private readonly storage = new HttpClient(inject(HttpBackend));
  private readonly base = `${inject(API_BASE_URL)}/v1/dm`;
  private readonly inbox = `${this.base}/conversations`;
  private conversation(id: string) {
    return `${this.inbox}/${encodeURIComponent(id)}`;
  }
  private message(id: string) {
    return `${this.base}/messages/${encodeURIComponent(id)}`;
  }

  requestVoiceUpload(id: string, request: DmVoiceUploadRequest) {
    return this.http.post<DmVoiceUploadGrant>(
      `${this.conversation(id)}/voice-notes/upload-url`,
      request,
    );
  }

  uploadVoice(grant: DmVoiceUploadGrant, recording: Blob, contentType: string) {
    return this.storage
      .put(this.storageUrl(grant.uploadUrl), recording, {
        headers: { 'Content-Type': contentType },
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        responseType: 'text',
      })
      .pipe(map(() => undefined));
  }

  requestVoicePlayback(id: string) {
    return this.http.get<DmVoicePlaybackGrant>(`${this.message(id)}/media-url`, {
      transferCache: false,
    });
  }

  loadVoice(id: string) {
    return this.requestVoicePlayback(id).pipe(
      switchMap(({ playbackUrl }) =>
        this.storage.get(this.storageUrl(playbackUrl), {
          responseType: 'blob',
          credentials: 'omit',
          redirect: 'error',
          referrerPolicy: 'no-referrer',
          transferCache: false,
        }),
      ),
    );
  }

  private storageUrl(raw: string): string {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.hash) {
      throw new Error('Invalid voice storage URL');
    }
    return raw; // Preserve the exact signed query string.
  }

  unreadRequest() {
    return { url: `${this.base}/unread-count`, transferCache: false };
  }

  unreadCount() {
    const { url, ...options } = this.unreadRequest();
    return this.http.get<DmUnreadCount>(url, options);
  }

  inboxRequest(tab: DmTab, cursor?: string) {
    return {
      url: this.inbox,
      transferCache: false,
      params: { tab, ...(cursor ? { cursor } : {}) },
    };
  }

  summaryRequest(id: string) {
    return { url: this.conversation(id), transferCache: false };
  }

  summary(id: string) {
    const { url, ...options } = this.summaryRequest(id);
    return this.http.get<DmConversation>(url, options);
  }

  historyRequest(id: string, cursor?: string, direction: DmPageDirection = 'OLDER') {
    return {
      url: `${this.conversation(id)}/messages`,
      transferCache: false,
      params: { ...(cursor ? { cursor } : {}), ...(direction === 'NEWER' ? { direction } : {}) },
    };
  }

  inboxPage(tab: DmTab, cursor?: string) {
    const { url, ...options } = this.inboxRequest(tab, cursor);
    return this.http.get<DmPage<DmConversation>>(url, options);
  }

  historyPage(id: string, cursor?: string, direction: DmPageDirection = 'OLDER') {
    const { url, ...options } = this.historyRequest(id, cursor, direction);
    return this.http.get<DmPage<DmMessage>>(url, options);
  }

  context(id: string, messageId: string) {
    return this.http.get<DmMessageContext>(
      `${this.conversation(id)}/messages/${encodeURIComponent(messageId)}/context`,
      { transferCache: false },
    );
  }

  open(peerId: string) {
    return this.http.post<DmConversation>(this.conversation(peerId), null);
  }
  decide(id: string, decision: 'accept' | 'decline') {
    return this.http.post<void>(`${this.conversation(id)}/${decision}`, null);
  }

  send(id: string, request: DmSend) {
    return this.http.post<DmMessage>(`${this.conversation(id)}/messages`, request);
  }

  edit(id: string, body: string, correctedBody?: string) {
    return this.http.patch<DmMessage>(this.message(id), { body, correctedBody });
  }

  changesRequest(id: string, afterSequence = 0, size = 50) {
    return {
      url: `${this.conversation(id)}/changes`,
      transferCache: false,
      params: { afterSequence, size },
    };
  }

  changes(id: string, afterSequence = 0, size = 50) {
    const { url, ...options } = this.changesRequest(id, afterSequence, size);
    return this.http.get<DmThreadChanges>(url, options);
  }

  typing(id: string) {
    return this.http.post<void>(`${this.conversation(id)}/typing`, null);
  }

  delete(id: string, scope: 'SELF' | 'EVERYONE') {
    return this.http.delete<void>(this.message(id), { params: { scope } });
  }

  react(id: string, messageId: string, emoji: DmEmoji | null) {
    const url = `${this.conversation(id)}/messages/${encodeURIComponent(messageId)}/reaction`;
    return emoji
      ? this.http.put<DmReaction[]>(url, { emoji })
      : this.http.delete<DmReaction[]>(url);
  }

  toggleReaction(messageId: string, emoji: DmEmoji | null) {
    return this.http.put<DmReaction[]>(`${this.message(messageId)}/reaction`, { emoji });
  }

  report(id: string, reason: DmReportReason) {
    return this.http.post<void>(`${this.message(id)}/report`, { reason });
  }

  read(id: string, lastReadMessageId: string, shareReceipt = false) {
    return this.http.post<void>(`${this.conversation(id)}/read`, {
      lastReadMessageId,
      ...(shareReceipt ? { shareReceipt } : {}),
    });
  }

  mute(id: string, mutedUntil: string | null) {
    return this.http.patch<void>(`${this.conversation(id)}/mute`, { mutedUntil });
  }

  archive(id: string, archived: boolean) {
    const url = `${this.conversation(id)}/archive`;
    return archived ? this.http.post<void>(url, null) : this.http.delete<void>(url);
  }
}
