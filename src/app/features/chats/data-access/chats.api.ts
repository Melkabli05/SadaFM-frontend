import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, fromEvent, retry, takeUntil, throwError, timeout, TimeoutError, timer, type Observable } from 'rxjs';
import { inject, Service } from '@angular/core';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { ChatSocketService } from './chat-socket.service';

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

export interface InboxItem extends Partial<ConversationMute> {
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
  privateReplies?: boolean;
  messageMutations?: boolean;
  messageReactions?: boolean;
}

export interface MessageActionCapabilities {
  readonly canEdit: boolean;
  readonly canDeleteForMe: boolean;
  readonly canDeleteForEveryone: boolean;
  readonly editedAt?: string | null;
}

export type MessageDeleteScope = 'for-me' | 'for-everyone';

export interface ChatReply {
  messageId: string;
  available: boolean;
  senderId?: string | null;
  kind?: 'TEXT' | 'GIF' | 'VOICE' | null;
  text?: string | null;
}

export interface ChatReplyContext {
  messages: ChatMessage[];
  anchorMessageId: string;
  olderBeforeSequence?: number | null;
  newerAfterSequence?: number | null;
}

export type ChatReactionEmoji = '❤️' | '👍' | '😂' | '👏' | '😊' | '🔥';

export interface ChatReaction {
  emoji: ChatReactionEmoji;
  count: number;
  reactedByMe: boolean;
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
  reply?: ChatReply | null;
  reactions?: readonly ChatReaction[] | null;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
}

export interface MessageResult {
  conversationId: string;
  status: ConversationStatus;
  message: ChatMessage;
  inboxUpdate?: { lastActivityAt: string; unreadCount: number } | null;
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

export interface MessageUpdates {
  readonly messages: readonly ChatMessage[];
  readonly hasMore: boolean;
}

export interface DraftPayload {
  readonly clientMessageId: string;
  readonly text: string;
  readonly replyToMessageId?: string;
}

interface ReadOptions {
  signal?: AbortSignal;
  retry?: boolean;
  timeoutMs?: number;
  onRetry?: () => void;
}

const RETRY_DELAYS = [400, 1200, 3000] as const;

@Service()
export class ChatsApi {
  private readonly http = inject(HttpClient);
  private readonly socket = inject(ChatSocketService);
  private readonly base = `${inject(API_BASE_URL)}/v1`;
  private readonly conversations = `${this.base}/conversations`;
  private readonly requests = `${this.base}/message-requests`;

  // HttpClient uses Observables internally; callers receive a single cancellable result.
  private request<T>(source: Observable<T>, options: ReadOptions = {}): Promise<T> {
    const { signal, retry: retryRead, timeoutMs, onRetry } = options;
    if (signal?.aborted) return Promise.reject(signal.reason);
    let operation = timeoutMs || retryRead
      ? source.pipe(timeout({ first: timeoutMs ?? 8000 }))
      : source;
    if (retryRead) {
      operation = operation.pipe(retry({
        count: RETRY_DELAYS.length,
        delay: (error: unknown, attempt) => {
          const transient = error instanceof TimeoutError ||
            (error instanceof HttpErrorResponse && [0, 408, 500, 502, 503, 504].includes(error.status));
          if (!transient || signal?.aborted) return throwError(() => error);
          onRetry?.();
          return timer(RETRY_DELAYS[attempt - 1]!);
        },
      }));
    }
    return firstValueFrom(signal ? operation.pipe(takeUntil(fromEvent(signal, 'abort'))) : operation);
  }

  private conversation(id: string) {
    return `${this.conversations}/${encodeURIComponent(id)}`;
  }

  inbox(beforeActivityAt?: string, beforeConversationId?: string, filter: InboxFilter = {}, options?: ReadOptions) {
    const params: Record<string, string> = {};
    if (beforeActivityAt && beforeConversationId) {
      params['beforeActivityAt'] = beforeActivityAt;
      params['beforeConversationId'] = beforeConversationId;
    }
    if (filter.unreadOnly) params['unreadOnly'] = 'true';
    if (filter.query) params['query'] = filter.query;
    return this.request(this.http.get<InboxPage>(this.conversations, { transferCache: false, params }), options);
  }

  detailsRequest(id: string) {
    return { url: this.conversation(id), transferCache: false };
  }

  details(id: string, options?: ReadOptions) {
    const { url } = this.detailsRequest(id);
    return this.request(this.http.get<ConversationDetails>(url, { transferCache: false }), options);
  }

  setMute(id: string, duration: ConversationMuteDuration, signal?: AbortSignal) {
    return this.request(this.http.put<ConversationMute>(`${this.conversation(id)}/mute`, { duration }), { signal });
  }

  existingWithRequest(recipientId: string) {
    return { url: `${this.conversations}/with/${encodeURIComponent(recipientId)}`, transferCache: false };
  }

  pending(afterExpiresAt?: string, afterConversationId?: string, options?: ReadOptions) {
    return this.request(this.http.get<RequestPage>(`${this.requests}/page`, {
      transferCache: false,
      params: afterExpiresAt && afterConversationId ? { afterExpiresAt, afterConversationId } : {},
    }), options);
  }

  history(id: string, beforeSequence?: number, options?: ReadOptions) {
    return this.request(this.http.get<HistoryPage>(`${this.conversation(id)}/messages`, {
      transferCache: false,
      params: beforeSequence === undefined ? {} : { beforeSequence },
    }), options);
  }

  historyAfter(id: string, afterSequence: number, options?: ReadOptions) {
    return this.request(this.http.get<MessageUpdates>(
      `${this.conversation(id)}/messages/after`,
      { transferCache: false, params: { afterSequence } },
    ), options);
  }

  messageActionsRequest(conversationId: string, messageId: string) {
    return { url: `${this.message(conversationId, messageId)}/actions`,
      transferCache: false, cache: 'no-store' as const };
  }

  messageActions(conversationId: string, messageId: string, signal?: AbortSignal) {
    const { url, ...options } = this.messageActionsRequest(conversationId, messageId);
    return this.request(this.http.get<MessageActionCapabilities>(url, options), { signal });
  }

  editMessage(
    conversationId: string,
    messageId: string,
    text: string,
    expectedEditedAt: string | null,
    signal?: AbortSignal,
  ) {
    return this.socket.command<{ readonly editedAt: string }>({
      operation: 'EDIT', conversationId, messageId, edit: { text, expectedEditedAt },
    }, signal);
  }

  deleteMessage(conversationId: string, messageId: string, scope: MessageDeleteScope, signal?: AbortSignal) {
    return this.socket.command<void>({
      operation: scope === 'for-me' ? 'DELETE_FOR_ME' : 'DELETE_FOR_EVERYONE',
      conversationId,
      messageId,
    }, signal);
  }

  private message(conversationId: string, messageId: string): string {
    return `${this.conversation(conversationId)}/messages/${encodeURIComponent(messageId)}`;
  }

  replyContext(id: string, messageId: string, signal?: AbortSignal) {
    return this.request(this.http.get<ChatReplyContext>(
      `${this.conversation(id)}/messages/${encodeURIComponent(messageId)}/context`,
      { transferCache: false },
    ), { signal });
  }

  send(id: string, payload: DraftPayload, signal?: AbortSignal) {
    return this.socket.command<MessageResult>({ operation: 'SEND', conversationId: id, send: payload }, signal);
  }

  react(id: string, messageId: string, emoji: ChatReactionEmoji | null, signal?: AbortSignal) {
    return this.socket.command<{ reactions?: ChatReaction[] }>(emoji
      ? { operation: 'REACT', conversationId: id, messageId, reaction: { emoji } }
      : { operation: 'UNREACT', conversationId: id, messageId }, signal);
  }

  mediaCapabilitiesRequest() {
    return { url: `${this.conversations}/media-capabilities`, transferCache: false };
  }

  sendGif(id: string, clientMessageId: string, providerId: string, replyToMessageId?: string, signal?: AbortSignal) {
    return this.request(this.http.post<MessageResult>(
      `${this.conversation(id)}/messages/gif`,
      { clientMessageId, providerId, ...(replyToMessageId ? { replyToMessageId } : {}) },
      { transferCache: false },
    ), { signal });
  }

  sendVoice(
    id: string,
    clientMessageId: string,
    recording: Blob,
    durationMs: number,
    waveform?: readonly number[],
    replyToMessageId?: string,
    signal?: AbortSignal,
  ) {
    const body = new FormData();
    body.set('clientMessageId', clientMessageId);
    body.set('durationMs', String(Math.round(durationMs)));
    if (waveform?.length) body.set('waveform', JSON.stringify(waveform));
    if (replyToMessageId) body.set('replyToMessageId', replyToMessageId);
    const format = recording.type.toLowerCase();
    const extension = format.includes('mp4') ? 'm4a' : format.includes('ogg') ? 'ogg' : 'webm';
    body.set('file', recording, `voice-note.${extension}`);
    return this.request(this.http.post<MessageResult>(`${this.conversation(id)}/messages/voice`, body, {
      transferCache: false,
      timeout: 60_000,
    }), { signal });
  }

  voice(id: string, messageId: string, signal?: AbortSignal) {
    return this.request(this.http.get(
      `${this.conversation(id)}/messages/${encodeURIComponent(messageId)}/voice`,
      { responseType: 'blob', transferCache: false },
    ), { signal });
  }

  start(recipientId: string, payload: DraftPayload, signal?: AbortSignal) {
    return this.socket.command<MessageResult>({ operation: 'START', start: { recipientId, ...payload } }, signal);
  }

  advanceRead(id: string, throughSequence: number, signal?: AbortSignal) {
    return this.socket.command<{ lastReadSequence: number; unreadCount?: number }>({
      operation: 'READ', conversationId: id, read: { throughSequence },
    }, signal);
  }

  pendingRequestUrl(id: string) {
    return { url: `${this.requests}/${encodeURIComponent(id)}`, transferCache: false };
  }

  pendingRequest(id: string, options?: ReadOptions) {
    const { url } = this.pendingRequestUrl(id);
    return this.request(this.http.get<PendingRequest>(url, { transferCache: false }), options);
  }

  markRequestSeen(id: string, signal?: AbortSignal) {
    return this.request(this.http.put<void>(`${this.requests}/${encodeURIComponent(id)}/seen`, null), { signal });
  }

  decide(id: string, action: 'accept' | 'decline', signal?: AbortSignal) {
    return this.request(this.http.post<void>(
      `${this.requests}/${encodeURIComponent(id)}/${action}`,
      {},
      { transferCache: false },
    ), { signal });
  }

  report(conversationId: string, messageId: string, reason: ReportReason, signal?: AbortSignal) {
    return this.request(this.http.post<void>(
      `${this.conversation(conversationId)}/messages/${encodeURIComponent(messageId)}/report`,
      { reason },
      { transferCache: false },
    ), { signal });
  }
}
