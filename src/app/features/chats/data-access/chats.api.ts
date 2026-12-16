import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { computed, effect, inject, Service, signal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import {
  catchError,
  defer,
  filter,
  firstValueFrom,
  Observable,
  Subject,
  switchMap,
  take,
  throwError,
  timeout,
} from 'rxjs';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { ChatsAvailability } from '../../../core/services/chats-availability';
import type { MessagingNoticeDto } from '../../notifications/models/notification.model';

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

export interface DraftPayload {
  readonly clientMessageId: string;
  readonly text: string;
  readonly replyToMessageId?: string;
}

@Service()
export class ChatsApi {
  private readonly http = inject(HttpClient);
  private readonly socket = inject(ChatSocketService);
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
    const page = this.http.get<InboxPage>(this.conversations, { transferCache: false, params });
    return Object.keys(params).length ? page : this.liveRead({ operation: 'INBOX' }, page);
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

  historyAfter(id: string, afterSequence: number) {
    const page = this.http.get<{ messages: HistoryPage['messages']; hasMore: boolean }>(
      `${this.conversation(id)}/messages/after`,
      { transferCache: false, params: { afterSequence } },
    );
    return this.liveRead({ operation: 'CATCH_UP', conversationId: id, afterSequence }, page);
  }

  /** Prefer the authenticated socket for supported reads; HTTP is a safe transport fallback. */
  private liveRead<T>(command: ChatCommand, fallback: Observable<T>): Observable<T> {
    return defer(() => this.socket.streamHealthy()
      ? this.socket.command<T>(command).pipe(
          catchError((error: unknown) => error instanceof HttpErrorResponse && error.status === 0
            ? fallback
            : throwError(() => error)),
        )
      : fallback);
  }

  messageActions(conversationId: string, messageId: string) {
    return this.http.get<MessageActionCapabilities>(
      `${this.message(conversationId, messageId)}/actions`,
      { transferCache: false, cache: 'no-store' },
    );
  }

  editMessage(
    conversationId: string,
    messageId: string,
    text: string,
    expectedEditedAt: string | null,
  ) {
    return this.socket.command<{ readonly editedAt: string }>({
      operation: 'EDIT', conversationId, messageId, edit: { text, expectedEditedAt },
    });
  }

  deleteMessage(conversationId: string, messageId: string, scope: MessageDeleteScope) {
    return this.socket.command<void>({
      operation: scope === 'for-me' ? 'DELETE_FOR_ME' : 'DELETE_FOR_EVERYONE',
      conversationId,
      messageId,
    });
  }

  private message(conversationId: string, messageId: string): string {
    return `${this.conversation(conversationId)}/messages/${encodeURIComponent(messageId)}`;
  }

  replyContext(id: string, messageId: string) {
    return this.http.get<ChatReplyContext>(
      `${this.conversation(id)}/messages/${encodeURIComponent(messageId)}/context`,
      { transferCache: false },
    );
  }

  send(id: string, payload: DraftPayload) {
    return this.socket.command<MessageResult>({ operation: 'SEND', conversationId: id, send: payload });
  }

  react(id: string, messageId: string, emoji: ChatReactionEmoji | null) {
    return this.socket.command<{ reactions?: ChatReaction[] }>(emoji
      ? { operation: 'REACT', conversationId: id, messageId, reaction: { emoji } }
      : { operation: 'UNREACT', conversationId: id, messageId });
  }

  mediaCapabilities() {
    return this.http.get<MediaCapabilities>(`${this.conversations}/media-capabilities`, {
      transferCache: false,
    });
  }

  sendGif(id: string, clientMessageId: string, providerId: string, replyToMessageId?: string) {
    return this.http.post<MessageResult>(
      `${this.conversation(id)}/messages/gif`,
      { clientMessageId, providerId, ...(replyToMessageId ? { replyToMessageId } : {}) },
      { transferCache: false },
    );
  }

  sendVoice(
    id: string,
    clientMessageId: string,
    recording: Blob,
    durationMs: number,
    waveform?: readonly number[],
    replyToMessageId?: string,
  ) {
    const body = new FormData();
    body.set('clientMessageId', clientMessageId);
    body.set('durationMs', String(Math.round(durationMs)));
    if (waveform?.length) body.set('waveform', JSON.stringify(waveform));
    if (replyToMessageId) body.set('replyToMessageId', replyToMessageId);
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
    return this.socket.command<MessageResult>({ operation: 'START', start: { recipientId, ...payload } });
  }

  advanceRead(id: string, throughSequence: number) {
    return this.socket.command<{ lastReadSequence: number; unreadCount?: number }>({
      operation: 'READ', conversationId: id, read: { throughSequence },
    });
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

const PROTOCOL = 'sadafm-chat-v1';
const COMMAND_TIMEOUT_MS = 12_000;
const PING_INTERVAL_MS = 25_000;
const MAX_PENDING = 64;
const MAX_FRAME_LENGTH = 2 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ChatCommand =
  | { operation: 'START'; start: { recipientId: string; clientMessageId: string; text: string; replyToMessageId?: string } }
  | { operation: 'SEND'; conversationId: string; send: { clientMessageId: string; text: string; replyToMessageId?: string } }
  | { operation: 'READ'; conversationId: string; read: { throughSequence: number } }
  | { operation: 'EDIT'; conversationId: string; messageId: string; edit: { text: string; expectedEditedAt: string | null } }
  | { operation: 'REACT'; conversationId: string; messageId: string; reaction: { emoji: string } }
  | { operation: 'UNREACT' | 'DELETE_FOR_ME' | 'DELETE_FOR_EVERYONE'; conversationId: string; messageId: string }
  | { operation: 'ACTIVITY'; activity: { clientId: string; foreground: boolean; surface: 'CHAT' | 'INBOX' | 'OTHER'; conversationId?: string; voice: 'NONE' | 'LISTENING' | 'SPEAKING' } }
  | { operation: 'PING' }
  | { operation: 'WATCH'; conversationId: string; afterSequence: number }
  | { operation: 'CATCH_UP'; conversationId: string; afterSequence: number }
  | { operation: 'UNWATCH' }
  | { operation: 'TYPING'; conversationId: string }
  | { operation: 'INBOX' };

interface Ack {
  type: 'ack';
  requestId: string;
  status: number;
  body?: unknown;
  problem?: string;
  retryAfter?: string;
}

interface SyncState {
  revision: number;
  historyRevision: number;
  live: boolean;
  conversationId: string | null;
}

interface Pending {
  resolve: (ack: Ack) => void;
  reject: (error: HttpErrorResponse) => void;
}

export function chatSocketUrl(apiBase: string, origin: string): string {
  const url = new URL(apiBase, origin);
  // Cloudflare forwards /api/ws/chat to the user service's /ws/chat.
  // An explicit API origin (local development) connects directly to /ws/chat.
  url.pathname = url.origin === origin ? '/api/ws/chat' : '/ws/chat';
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.search = '';
  url.hash = '';
  return url.toString();
}

function unavailable(): HttpErrorResponse {
  return new HttpErrorResponse({ status: 0, statusText: 'Chat connection unavailable' });
}

function isRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function noticeFrom(value: unknown): MessagingNoticeDto | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Partial<MessagingNoticeDto>;
  if (typeof item.id !== 'string' || !UUID.test(item.id) || typeof item.messageId !== 'string' || !UUID.test(item.messageId) ||
      typeof item.conversationId !== 'string' || !UUID.test(item.conversationId) ||
      (item.kind !== 'MESSAGE' && item.kind !== 'REQUEST') ||
      (item.mediaType !== 'TEXT' && item.mediaType !== 'GIF' && item.mediaType !== 'VOICE') ||
      typeof item.previewAllowed !== 'boolean' || typeof item.soundAllowed !== 'boolean') return null;
  return item as MessagingNoticeDto;
}

/** One authenticated chat connection per signed-in browser tab. REST remains the read/media path. */
@Service()
export class ChatSocketService {
  private readonly document = inject(DOCUMENT);
  private readonly availability = inject(ChatsAvailability);
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);
  private readonly readyState = signal(false);
  readonly streamHealthy = this.readyState.asReadonly();
  private readonly ready$ = toObservable(this.readyState);
  private readonly sync = signal<SyncState>({
    revision: 0, historyRevision: 0, live: false, conversationId: null,
  });
  readonly messagingRefresh = computed(() => this.sync().revision);
  readonly messagingHistoryRevision = computed(() => this.sync().historyRevision);
  readonly messagingRefreshLive = computed(() => this.sync().live);
  readonly messagingConversation = computed(() => this.sync().conversationId);
  private readonly noticeEvents = new Subject<MessagingNoticeDto>();
  readonly messagingNotices = this.noticeEvents.asObservable();
  private readonly seen = new Set<string>();
  private readonly pending = new Map<string, Pending>();
  private socket: WebSocket | null = null;
  private connectedAccount: string | null = null;
  private serverRevision: number | null = null;

  constructor() {
    effect((onCleanup) => {
      const account = this.availability.accountId();
      const window = this.document.defaultView;
      if (!account || !window || typeof WebSocket === 'undefined') return;

      let stopped = false;
      let retryTimer: ReturnType<typeof setTimeout> | undefined;
      let handshakeTimer: ReturnType<typeof setTimeout> | undefined;
      let pingTimer: ReturnType<typeof setInterval> | undefined;
      let attempt = 0;
      let ticketRequest: { unsubscribe(): void } | undefined;

      const disconnect = () => {
        clearTimeout(handshakeTimer);
        clearInterval(pingTimer);
        this.readyState.set(false);
        this.connectedAccount = null;
        for (const pending of this.pending.values()) pending.reject(unavailable());
        this.pending.clear();
        const socket = this.socket;
        this.socket = null;
        if (socket) {
          socket.onmessage = socket.onclose = socket.onerror = null;
          socket.close();
        }
      };

      const retry = () => {
        if (stopped || retryTimer !== undefined) return;
        const delay = Math.min(30_000, 1_000 * 2 ** Math.min(attempt++, 5));
        retryTimer = setTimeout(() => {
          retryTimer = undefined;
          connect();
        }, Math.round(delay * (0.8 + Math.random() * 0.4)));
      };

      const reconnect = () => {
        disconnect();
        retry();
      };

      const connect = () => {
        if (stopped || this.socket || ticketRequest) return;
        // Existing interceptor authenticates this POST (including DPoP when enabled).
        ticketRequest = this.http.post<{ ticket: string }>(
          `${this.base}/v1/conversations/socket-ticket`, null,
          { transferCache: false, cache: 'no-store' },
        ).pipe(timeout({ first: COMMAND_TIMEOUT_MS })).subscribe({
          next: (response) => {
            const ticket = response?.ticket;
            ticketRequest = undefined;
            if (stopped || account !== this.availability.accountId()) return;
            if (typeof ticket !== 'string' || !UUID.test(ticket)) { retry(); return; }
            let socket: WebSocket;
            try {
              socket = new WebSocket(chatSocketUrl(this.base, window.location.origin), [PROTOCOL, `ticket.${ticket}`]);
            } catch {
              retry();
              return;
            }
            this.socket = socket;
            handshakeTimer = setTimeout(reconnect, COMMAND_TIMEOUT_MS);
            socket.onmessage = (event) => {
              if (stopped || socket !== this.socket || account !== this.availability.accountId()) return;
              if (typeof event.data !== 'string' || event.data.length > MAX_FRAME_LENGTH) {
                reconnect();
                return;
              }
              let frame: Record<string, unknown>;
              try {
                const value: unknown = JSON.parse(event.data);
                if (!value || typeof value !== 'object') return;
                frame = value as Record<string, unknown>;
              } catch { return; }

              if (frame['type'] === 'ready' && !this.readyState() && isRevision(frame['revision'])) {
                if (socket.protocol !== PROTOCOL) { reconnect(); return; }
                clearTimeout(handshakeTimer);
                attempt = 0;
                this.serverRevision = frame['revision'];
                this.connectedAccount = account;
                this.reconcile(false, true, null);
                this.readyState.set(true);
                pingTimer = setInterval(() => {
                  void firstValueFrom(this.command<{ revision: number }>({ operation: 'PING' }))
                    .then((body) => {
                      if (socket === this.socket && isRevision(body?.revision) &&
                          body.revision > (this.serverRevision ?? -1)) {
                        this.serverRevision = body.revision;
                        this.reconcile(false, true, null);
                      }
                    }).catch(() => { if (socket === this.socket) reconnect(); });
                }, PING_INTERVAL_MS);
                return;
              }
              if (!this.readyState()) return;
              if (frame['type'] === 'ack' && typeof frame['requestId'] === 'string' &&
                  Number.isInteger(frame['status'])) {
                this.pending.get(frame['requestId'])?.resolve(frame as unknown as Ack);
              } else if (frame['type'] === 'revision' && isRevision(frame['revision'])) {
                const revision = frame['revision'];
                const prior = this.serverRevision;
                if (prior !== null && revision <= prior) return;
                const gap = prior === null || revision !== prior + 1;
                const invalidated = frame['invalidateHistory'] !== false;
                this.serverRevision = revision;
                const id = frame['conversationId'];
                this.reconcile(!gap, gap || invalidated,
                  !gap && !invalidated && typeof id === 'string' && UUID.test(id) ? id : null);
              } else if (frame['type'] === 'notice') {
                const notice = noticeFrom(frame['body']);
                if (!notice || this.seen.has(notice.id)) return;
                this.seen.add(notice.id);
                if (this.seen.size > 256) {
                  const oldest = this.seen.values().next().value;
                  if (oldest !== undefined) this.seen.delete(oldest);
                }
                this.noticeEvents.next(notice);
              }
            };
            socket.onclose = reconnect;
            socket.onerror = reconnect;
          },
          error: () => { ticketRequest = undefined; retry(); },
        });
      };

      const resume = () => {
        if (!this.socket && !ticketRequest) {
          clearTimeout(retryTimer);
          retryTimer = undefined;
          connect();
        }
      };
      const suspend = () => {
        ticketRequest?.unsubscribe();
        ticketRequest = undefined;
        clearTimeout(retryTimer);
        retryTimer = undefined;
        disconnect();
      };
      window.addEventListener('online', resume);
      window.addEventListener('pageshow', resume);
      window.addEventListener('pagehide', suspend);
      connect();

      onCleanup(() => {
        stopped = true;
        window.removeEventListener('online', resume);
        window.removeEventListener('pageshow', resume);
        window.removeEventListener('pagehide', suspend);
        suspend();
        this.serverRevision = null;
        this.seen.clear();
        this.sync.set({ revision: 0, historyRevision: 0, live: false, conversationId: null });
      });
    });
  }

  /** A timeout is an ambiguous outcome, never an instruction to replay a write. */
  command<T>(command: ChatCommand): Observable<T> {
    return defer(() => {
      const account = this.availability.accountId();
      if (!account) throw unavailable();
      return this.ready$.pipe(
        filter(Boolean),
        take(1),
        switchMap(() => new Observable<T>((subscriber) => {
          const socket = this.socket;
          if (!socket || this.connectedAccount !== account || this.availability.accountId() !== account ||
              socket.readyState !== WebSocket.OPEN || this.pending.size >= MAX_PENDING) {
            subscriber.error(unavailable());
            return;
          }
          const requestId = crypto.randomUUID();
          this.pending.set(requestId, {
            resolve: (ack) => {
              if (ack.status >= 200 && ack.status < 300) {
                subscriber.next(ack.body as T);
                subscriber.complete();
              } else {
                subscriber.error(new HttpErrorResponse({
                  status: ack.status,
                  statusText: 'Chat command rejected',
                  error: ack.problem ? { type: ack.problem } : null,
                  headers: ack.retryAfter ? new HttpHeaders({ 'Retry-After': ack.retryAfter }) : undefined,
                }));
              }
            },
            reject: (error) => subscriber.error(error),
          });
          try { socket.send(JSON.stringify({ requestId, ...command })); }
          catch { subscriber.error(unavailable()); }
          return () => this.pending.delete(requestId);
        })),
        timeout({ first: COMMAND_TIMEOUT_MS, with: () => { throw unavailable(); } }),
      );
    });
  }

  private reconcile(live: boolean, history: boolean, conversationId: string | null): void {
    this.sync.update((state) => ({
      revision: state.revision + 1,
      historyRevision: state.historyRevision + Number(history),
      live,
      conversationId,
    }));
  }
}
