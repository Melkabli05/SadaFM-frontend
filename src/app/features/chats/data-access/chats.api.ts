import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';

export const MESSAGE_MAX_LENGTH = 4000;
export type ConversationStatus = 'ACTIVE' | 'PENDING' | 'CLOSED' | 'RESTRICTED';
export type ReportReason = 'SPAM' | 'HARASSMENT' | 'UNSAFE_CONTENT' | 'OTHER';

export interface Participant {
  id: string;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  countryCode: string | null;
  nativeLanguage: string | null;
}

export type ConversationMuteDuration =
  'ONE_HOUR' | 'EIGHT_HOURS' | 'TWENTY_FOUR_HOURS' | 'INDEFINITE' | 'OFF';

export interface ConversationMute {
  mutedUntil: string | null;
  mutedIndefinitely: boolean;
}

export interface ConversationDetails extends Partial<ConversationMute> {
  conversationId: string;
  participant: Participant;
  status: ConversationStatus;
  canSend: boolean;
  lastReadSequence?: number | null;
}

export interface InboxFilter {
  unreadOnly?: boolean;
  query?: string;
}

export interface InboxItem {
  conversationId: string;
  status: ConversationStatus;
  participant: Participant;
  lastMessagePreview: string | null;
  lastMessageKind?: 'TEXT' | 'GIF' | 'VOICE' | null;
  lastMessageDurationMs?: number | null;
  lastActivityAt: string;
  unreadCount: number;
}

export interface ChatGif {
  providerId: string;
  url: string;
  previewUrl?: string | null;
  stillUrl?: string | null;
  altText?: string | null;
  /** Intrinsic size of url, not automatically shared by thumbnails or stills. */
  width?: number | null;
  height?: number | null;
  previewWidth?: number | null;
  previewHeight?: number | null;
}

export interface ChatVoice {
  durationMs: number;
  mediaType: string;
  waveform?: readonly number[] | null;
}

export interface MediaCapabilities {
  gif: boolean;
  voice: boolean;
  maxVoiceDurationMs: number;
  maxVoiceBytes: number;
  conversationLookup?: boolean;
  inboxFilters?: boolean;
  voiceWaveform?: boolean;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  sequence: number;
  senderId: string;
  clientMessageId: string;
  text: string | null;
  kind?: 'TEXT' | 'GIF' | 'VOICE';
  gif?: ChatGif | null;
  voice?: ChatVoice | null;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
}

export interface MessageResult {
  conversationId: string;
  status: ConversationStatus;
  message: ChatMessage;
}

export interface PendingRequest {
  conversationId: string;
  requesterId: string;
  expiresAt: string;
  initialMessage: ChatMessage;
  seenAt?: string | null;
}

export interface InboxPage {
  items: InboxItem[];
  nextBeforeActivityAt: string | null;
  nextBeforeConversationId: string | null;
}

export interface RequestPage {
  items: PendingRequest[];
  nextExpiresAt: string | null;
  nextConversationId: string | null;
}

export interface HistoryPage {
  messages: ChatMessage[];
  nextBeforeSequence: number | null;
}

export interface DraftPayload {
  readonly clientMessageId: string;
  readonly text: string;
}

@Service()
export class ChatsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(API_BASE_URL)}/v1`;
  private readonly conversations = `${this.base}/conversations`;
  private readonly requests = `${this.base}/message-requests`;

  private conversation(id: string) {
    return `${this.conversations}/${encodeURIComponent(id)}`;
  }

  inbox(beforeActivityAt?: string, beforeConversationId?: string, filter: InboxFilter = {}) {
    const params: Record<string, string> = {};
    if (beforeActivityAt && beforeConversationId) {
      params['beforeActivityAt'] = beforeActivityAt;
      params['beforeConversationId'] = beforeConversationId;
    }
    if (filter.unreadOnly) params['unreadOnly'] = 'true';
    if (filter.query) params['query'] = filter.query;
    return this.http.get<InboxPage>(this.conversations, { transferCache: false, params });
  }

  details(id: string) {
    return this.http.get<ConversationDetails>(this.conversation(id), { transferCache: false });
  }

  setMute(id: string, duration: ConversationMuteDuration) {
    return this.http.put<ConversationMute>(`${this.conversation(id)}/mute`, { duration });
  }

  existingWith(recipientId: string) {
    return this.http.get<ConversationDetails>(
      `${this.conversations}/with/${encodeURIComponent(recipientId)}`,
      { transferCache: false },
    );
  }

  pending(afterExpiresAt?: string, afterConversationId?: string) {
    return this.http.get<RequestPage>(`${this.requests}/page`, {
      transferCache: false,
      params: afterExpiresAt && afterConversationId ? { afterExpiresAt, afterConversationId } : {},
    });
  }

  history(id: string, beforeSequence?: number) {
    return this.http.get<HistoryPage>(`${this.conversation(id)}/messages`, {
      transferCache: false,
      params: beforeSequence === undefined ? {} : { beforeSequence },
    });
  }

  send(id: string, payload: DraftPayload) {
    return this.http.post<MessageResult>(`${this.conversation(id)}/messages`, payload, {
      transferCache: false,
    });
  }

  mediaCapabilities() {
    return this.http.get<MediaCapabilities>(`${this.conversations}/media-capabilities`, {
      transferCache: false,
    });
  }

  sendGif(id: string, clientMessageId: string, providerId: string) {
    return this.http.post<MessageResult>(
      `${this.conversation(id)}/messages/gif`,
      { clientMessageId, providerId },
      { transferCache: false },
    );
  }

  sendVoice(
    id: string,
    clientMessageId: string,
    recording: Blob,
    durationMs: number,
    waveform?: readonly number[],
  ) {
    const body = new FormData();
    body.set('clientMessageId', clientMessageId);
    body.set('durationMs', String(Math.round(durationMs)));
    if (waveform?.length) body.set('waveform', JSON.stringify(waveform));
    const format = recording.type.toLowerCase();
    const extension = format.includes('mp4') ? 'm4a' : format.includes('ogg') ? 'ogg' : 'webm';
    body.set('file', recording, `voice-note.${extension}`);
    return this.http.post<MessageResult>(`${this.conversation(id)}/messages/voice`, body, {
      transferCache: false,
      timeout: 60_000,
    });
  }

  voice(id: string, messageId: string) {
    return this.http.get(
      `${this.conversation(id)}/messages/${encodeURIComponent(messageId)}/voice`,
      { responseType: 'blob', transferCache: false },
    );
  }

  start(recipientId: string, payload: DraftPayload) {
    return this.http.post<MessageResult>(
      this.conversations,
      { recipientId, ...payload },
      { transferCache: false },
    );
  }

  advanceRead(id: string, throughSequence: number) {
    return this.http.put<{ lastReadSequence: number }>(
      `${this.conversation(id)}/read`,
      { throughSequence },
      { transferCache: false },
    );
  }

  pendingRequest(id: string) {
    return this.http.get<PendingRequest>(`${this.requests}/${encodeURIComponent(id)}`, {
      transferCache: false,
    });
  }

  markRequestSeen(id: string) {
    return this.http.put<void>(`${this.requests}/${encodeURIComponent(id)}/seen`, null);
  }

  decide(id: string, action: 'accept' | 'decline') {
    return this.http.post<void>(
      `${this.requests}/${encodeURIComponent(id)}/${action}`,
      {},
      { transferCache: false },
    );
  }

  report(conversationId: string, messageId: string, reason: ReportReason) {
    return this.http.post<void>(
      `${this.conversation(conversationId)}/messages/${encodeURIComponent(messageId)}/report`,
      { reason },
      { transferCache: false },
    );
  }
}
