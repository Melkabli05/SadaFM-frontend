import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, fromEvent, map, retry, takeUntil, throwError, timeout, timer, type Observable } from 'rxjs';
import { inject, Injector, Service } from '@angular/core';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { ChatSocketService, type CommandResult, type UnreadSummary } from './chat-socket.service';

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
  structuredCorrections?: boolean;
  persistentRoomInvites?: boolean;
  conversationDelete?: boolean;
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

/** Optional structured data alongside the compatible TEXT fallback. */
export interface ChatCorrection {
  readonly wording: string;
  readonly explanation?: string | null;
}

export interface ChatRoomInvitation {
  readonly roomId: string;
  readonly title: string;
  readonly targetLanguage: string;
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
  correction?: ChatCorrection | null;
  invitation?: ChatRoomInvitation | null;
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

export interface InboxBootstrap {
  readonly revision: number;
  readonly conversations: InboxPage;
  readonly unreadSummary: UnreadSummary;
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

export interface ThreadSnapshot {
  readonly details: ConversationDetails;
  readonly history: HistoryPage;
}

export interface MessageUpdates {
  readonly messages: readonly ChatMessage[];
  readonly hasMore: boolean;
}

export interface DraftPayload {
  readonly clientMessageId: string;
  readonly text: string;
  readonly replyToMessageId?: string;
  readonly correction?: ChatCorrection;
}

interface ReadOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

/** A history read is either a backward page or a forward catch-up, never both. */
export type HistoryQuery = {
  readonly conversationId: string;
  readonly retry: boolean;
  readonly threadSnapshot?: boolean;
} & (
  | { readonly beforeSequence?: number; readonly afterSequence?: never }
  | { readonly afterSequence: number; readonly beforeSequence?: never }
);

/** Common result for initial snapshots, history pages and forward catch-up. */
export interface HistoryReadResult {
  readonly query: HistoryQuery;
  readonly page: HistoryPage | MessageUpdates;
  readonly recovered: boolean;
  readonly details?: ConversationDetails;
}

const READ_TIMEOUT_MS = 8_000;
const RETRY_DELAYS_MS = [400, 1_200, 3_000] as const;

@Service()
export class ChatsApi {
  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);

  // HTTP-only callers must not initialize the authenticated socket during identity bootstrap.
  private get socket(): ChatSocketService {
    return this.injector.get(ChatSocketService);
  }
  private readonly base = `${inject(API_BASE_URL)}/v1`;
  private readonly conversations = `${this.base}/conversations`;
  private readonly requests = `${this.base}/message-requests`;

  // HttpClient's single-result boundary for existing mutations.
  private request<T>(source: Observable<T>, { signal, timeoutMs }: ReadOptions = {}): Promise<T> {
    if (signal?.aborted) return Promise.reject(signal.reason);
    const operation = timeoutMs ? source.pipe(timeout({ first: timeoutMs })) : source;
    return firstValueFrom(signal ? operation.pipe(takeUntil(fromEvent(signal, 'abort'))) : operation);
  }

  // A mutation has one terminal result. Resources are reserved for cancellable reads.
  private execute<T>(
    source: Observable<T>,
    complete: (result: CommandResult<T>) => void,
    signal?: AbortSignal,
  ): void {
    let settled = false;
    const finish = (result: CommandResult<T>) => {
      if (settled) return;
      settled = true;
      complete(result);
    };
    const cancelled = () => finish({ ok: false, error: new HttpErrorResponse({ status: 0 }) });
    if (signal?.aborted) { cancelled(); return; }
    (signal ? source.pipe(takeUntil(fromEvent(signal, 'abort'))) : source).subscribe({
      next: (value) => finish({ ok: true, value }),
      error: (error: unknown) => finish({
        ok: false, error: error instanceof HttpErrorResponse ? error :
          error instanceof Error && error.cause instanceof HttpErrorResponse ? error.cause :
          new HttpErrorResponse({ error }),
      }),
      complete: cancelled,
    });
  }

  private conversation(id: string) {
    return `${this.conversations}/${encodeURIComponent(id)}`;
  }

  inboxRequest(beforeActivityAt?: string, beforeConversationId?: string, filter: InboxFilter = {}) {
    const params: Record<string, string> = {};
    if (beforeActivityAt && beforeConversationId) {
      params['beforeActivityAt'] = beforeActivityAt;
      params['beforeConversationId'] = beforeConversationId;
    }
    if (filter.unreadOnly) params['unreadOnly'] = 'true';
    if (filter.query) params['query'] = filter.query;
    return { url: this.conversations, transferCache: false, params, timeout: READ_TIMEOUT_MS };
  }

  bootstrapRequest(filter: InboxFilter = {}) {
    return { ...this.inboxRequest(undefined, undefined, filter), url: `${this.conversations}/bootstrap` };
  }

  detailsRequest(id: string) {
    return { url: this.conversation(id), transferCache: false };
  }

  details(id: string, options?: ReadOptions) {
    const { url } = this.detailsRequest(id);
    return this.request(this.http.get<ConversationDetails>(url, { transferCache: false }), options);
  }

  deleteConversation(id: string, complete: (result: CommandResult<void>) => void, signal?: AbortSignal): void {
    this.execute(this.http.delete<void>(this.conversation(id)), complete, signal);
  }

  setMute(id: string, duration: ConversationMuteDuration, complete: (result: CommandResult<ConversationMute>) => void, signal?: AbortSignal): void {
    this.execute(this.http.put<ConversationMute>(`${this.conversation(id)}/mute`, { duration }), complete, signal);
  }

  existingWithRequest(recipientId: string) {
    return { url: `${this.conversations}/with/${encodeURIComponent(recipientId)}`, transferCache: false };
  }

  pendingPageRequest(afterExpiresAt?: string, afterConversationId?: string) {
    const params: Record<string, string> = afterExpiresAt && afterConversationId
      ? { afterExpiresAt, afterConversationId } : {};
    return { url: `${this.requests}/page`, transferCache: false, params, timeout: READ_TIMEOUT_MS };
  }

  // Angular rxResource owns subscription, cancellation and read status.
  historyPage(query: HistoryQuery): Observable<HistoryReadResult> {
    const { conversationId, beforeSequence, afterSequence } = query;
    if (query.threadSnapshot && beforeSequence === undefined && afterSequence === undefined) {
      return this.http.get<ThreadSnapshot>(`${this.conversation(conversationId)}/thread`, {
        transferCache: false, timeout: READ_TIMEOUT_MS,
      }).pipe(map(({ details, history: page }) => ({ query, page, recovered: false, details })));
    }
    const base = `${this.conversation(conversationId)}/messages`;
    const params: Record<string, number> = {};
    if (afterSequence !== undefined) params['afterSequence'] = afterSequence;
    else if (beforeSequence !== undefined) params['beforeSequence'] = beforeSequence;
    let recovered = false;
    const source = this.http.get<HistoryPage | MessageUpdates>(
      afterSequence === undefined ? base : `${base}/after`,
      { transferCache: false, params, timeout: READ_TIMEOUT_MS },
    );
    const read = query.retry ? source.pipe(retry({
      count: RETRY_DELAYS_MS.length,
      delay: (error: unknown, attempt) => {
        if (!(error instanceof HttpErrorResponse) || ![0, 408, 500, 502, 503, 504].includes(error.status))
          return throwError(() => error);
        recovered = true;
        return timer(RETRY_DELAYS_MS[attempt - 1] ?? RETRY_DELAYS_MS[2]);
      },
    })) : source;
    return read.pipe(map(page => ({ query, page, recovered, details: undefined })));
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
    complete: (result: CommandResult<{ readonly editedAt: string }>) => void,
    signal?: AbortSignal,
  ): void {
    this.socket.command<{ readonly editedAt: string }>({
      operation: 'EDIT', conversationId, messageId, edit: { text, expectedEditedAt },
    }, complete, signal);
  }

  deleteMessage(conversationId: string, messageId: string, scope: MessageDeleteScope,
    complete: (result: CommandResult<void>) => void, signal?: AbortSignal): void {
    this.socket.command<void>({
      operation: scope === 'for-me' ? 'DELETE_FOR_ME' : 'DELETE_FOR_EVERYONE',
      conversationId,
      messageId,
    }, complete, signal);
  }

  private message(conversationId: string, messageId: string): string {
    return `${this.conversation(conversationId)}/messages/${encodeURIComponent(messageId)}`;
  }

  replyContextRequest(id: string, messageId: string) {
    return { url: `${this.message(id, messageId)}/context`, transferCache: false };
  }

  send(id: string, payload: DraftPayload, complete: (result: CommandResult<MessageResult>) => void, signal?: AbortSignal): void {
    this.socket.command<MessageResult>({ operation: 'SEND', conversationId: id, send: payload }, result => {
      if (result.ok || signal?.aborted || ![0, 408, 500, 502, 503, 504].includes(result.error.status)) {
        complete(result);
        return;
      }
      // The first attempt may have committed. Keep the original client message ID,
      // and use the same authorized, idempotent server command once.
      this.execute(this.http.post<MessageResult>(`${this.conversation(id)}/messages`, payload, {
        transferCache: false, cache: 'no-store', timeout: READ_TIMEOUT_MS,
      }), recovered => {
        // During a rolling upgrade the recovery endpoint may not yet be deployed.
        // Do not turn an ambiguous socket result into a definitive missing message.
        complete(!recovered.ok && [404, 405].includes(recovered.error.status) ? result : recovered);
      }, signal);
    }, signal);
  }

  react(id: string, messageId: string, emoji: ChatReactionEmoji | null,
    complete: (result: CommandResult<{ reactions?: ChatReaction[] }>) => void, signal?: AbortSignal): void {
    this.socket.command<{ reactions?: ChatReaction[] }>(emoji
      ? { operation: 'REACT', conversationId: id, messageId, reaction: { emoji } }
      : { operation: 'UNREACT', conversationId: id, messageId }, complete, signal);
  }

  mediaCapabilitiesRequest() {
    return { url: `${this.conversations}/media-capabilities`, transferCache: false };
  }

  sendGif(id: string, clientMessageId: string, providerId: string, replyToMessageId: string | undefined,
    complete: (result: CommandResult<MessageResult>) => void, signal?: AbortSignal): void {
    this.execute(this.http.post<MessageResult>(
      `${this.conversation(id)}/messages/gif`,
      { clientMessageId, providerId, ...(replyToMessageId ? { replyToMessageId } : {}) },
      { transferCache: false },
    ), complete, signal);
  }

  sendVoice(
    id: string,
    clientMessageId: string,
    recording: Blob,
    durationMs: number,
    waveform: readonly number[] | undefined,
    replyToMessageId: string | undefined,
    complete: (result: CommandResult<MessageResult>) => void,
    signal?: AbortSignal,
  ): void {
    const body = new FormData();
    body.set('clientMessageId', clientMessageId);
    body.set('durationMs', String(Math.round(durationMs)));
    if (waveform?.length) body.set('waveform', JSON.stringify(waveform));
    if (replyToMessageId) body.set('replyToMessageId', replyToMessageId);
    const format = recording.type.toLowerCase();
    const extension = format.includes('mp4') ? 'm4a' : format.includes('ogg') ? 'ogg' : 'webm';
    body.set('file', recording, `voice-note.${extension}`);
    this.execute(this.http.post<MessageResult>(`${this.conversation(id)}/messages/voice`, body, {
      transferCache: false,
      timeout: 60_000,
    }), complete, signal);
  }

  voice(id: string, messageId: string, signal?: AbortSignal) {
    return this.request(this.http.get(
      `${this.message(id, messageId)}/voice`,
      { responseType: 'blob', transferCache: false },
    ), { signal });
  }

  start(recipientId: string, payload: DraftPayload, complete: (result: CommandResult<MessageResult>) => void, signal?: AbortSignal): void {
    this.socket.command<MessageResult>({ operation: 'START', start: { recipientId, ...payload } }, complete, signal);
  }

  advanceRead(id: string, throughSequence: number,
    complete: (result: CommandResult<{ lastReadSequence: number; unreadCount?: number }>) => void,
    signal?: AbortSignal): void {
    this.socket.command<{ lastReadSequence: number; unreadCount?: number }>({
      operation: 'READ', conversationId: id, read: { throughSequence },
    }, complete, signal);
  }

  pendingRequestUrl(id: string) {
    return { url: `${this.requests}/${encodeURIComponent(id)}`, transferCache: false };
  }

  pendingRequest(id: string, options?: ReadOptions) {
    const { url } = this.pendingRequestUrl(id);
    return this.request(this.http.get<PendingRequest>(url, { transferCache: false }), options);
  }

  markRequestSeen(id: string, complete: (result: CommandResult<void>) => void, signal?: AbortSignal): void {
    this.execute(this.http.put<void>(`${this.requests}/${encodeURIComponent(id)}/seen`, null), complete, signal);
  }

  decide(id: string, action: 'accept' | 'decline', complete: (result: CommandResult<void>) => void, signal?: AbortSignal): void {
    this.execute(this.http.post<void>(
      `${this.requests}/${encodeURIComponent(id)}/${action}`,
      {},
      { transferCache: false },
    ), complete, signal);
  }

  report(conversationId: string, messageId: string, reason: ReportReason,
    complete: (result: CommandResult<void>) => void, signal?: AbortSignal): void {
    this.execute(this.http.post<void>(
      `${this.message(conversationId, messageId)}/report`,
      { reason },
      { transferCache: false },
    ), complete, signal);
  }
}
