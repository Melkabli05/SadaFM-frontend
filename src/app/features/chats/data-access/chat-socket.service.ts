import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { computed, effect, inject, Service, signal } from '@angular/core';
import { fromEvent, takeUntil } from 'rxjs';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { environment } from '../../../../environments/environment';
import { ChatsAvailability } from '../../../core/services/chats-availability';
import type { MessagingNoticeDto } from '../../notifications/models/notification.model';
import type { ChatMessage, ChatReactionEmoji, DraftPayload, InboxItem, MessageUpdates } from './chats.api';

const PROTOCOL = 'sadafm-chat-v1';
const COMMAND_TIMEOUT_MS = 12_000;
const PING_INTERVAL_MS = 25_000;
const MAX_PENDING = 64;
const MAX_FRAME_LENGTH = 2 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ChatCommand =
  | { operation: 'START'; start: DraftPayload & { recipientId: string } }
  | { operation: 'SEND'; conversationId: string; send: DraftPayload }
  | { operation: 'READ'; conversationId: string; read: { throughSequence: number } }
  | { operation: 'EDIT'; conversationId: string; messageId: string; edit: { text: string; expectedEditedAt: string | null } }
  | { operation: 'REACT'; conversationId: string; messageId: string; reaction: { emoji: ChatReactionEmoji } }
  | { operation: 'UNREACT'; conversationId: string; messageId: string }
  | { operation: 'DELETE_FOR_ME'; conversationId: string; messageId: string }
  | { operation: 'DELETE_FOR_EVERYONE'; conversationId: string; messageId: string }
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
  problem?: string | null;
  retryAfter?: string | null;
}

export interface LiveMessageUpdates {
  readonly revision: number;
  readonly account: string;
  readonly conversationId: string;
  readonly updates: MessageUpdates;
}

export interface UnreadSummary {
  readonly unreadMessages: number;
  readonly unreadConversations: number;
  readonly pendingRequests: number;
  readonly unseenRequests: number;
}

export interface LiveInboxState {
  readonly item?: InboxItem | null;
  readonly unreadSummary: UnreadSummary;
  readonly lastReadSequence?: number;
}

export interface LiveMutation {
  readonly conversationId: string;
  readonly messageId: string;
  readonly message: ChatMessage | null;
}

export interface ChatRevision {
  readonly account: string;
  readonly live: boolean;
  readonly invalidateHistory: boolean;
  readonly conversationId: string | null;
  readonly readOnly?: boolean;
  readonly updates?: MessageUpdates;
  readonly mutation?: LiveMutation;
  readonly inboxState?: LiveInboxState;
}

export interface ChatTypingEvent {
  readonly account: string;
  readonly conversationId: string;
  readonly senderId: string;
  readonly expiresAt: number;
}

interface SyncState {
  readonly revision: number;
  readonly historyRevision: number;
  readonly live: boolean;
  readonly conversationId: string | null;
}

/** A single command outcome, never a state stream or a queued write. */
export type CommandResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: HttpErrorResponse };

interface Pending {
  resolve: (ack: Ack) => void;
  reject: (error: HttpErrorResponse) => void;
}

export function chatSocketUrl(
  apiBase: string,
  origin: string,
  userServiceOrigin = environment.userServiceOrigin,
): string {
  const api = new URL(apiBase, origin);
  // The legacy Vercel deployment has no user-service WebSocket rewrite.
  // Connect directly to Render there; retain the Cloudflare WebSocket proxy.
  const url =
    api.origin === origin && new URL(origin).hostname.endsWith('.vercel.app')
      ? new URL(userServiceOrigin)
      : api;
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

function parseFrame(data: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(data);
    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
}

function inboxStateFrom(value: unknown, revision: number): LiveInboxState | undefined {
  if (!isRecord(value) || value['revision'] !== revision) return undefined;
  const summary = value['unreadSummary'];
  if (!isRecord(summary) || !['unreadMessages', 'unreadConversations', 'pendingRequests', 'unseenRequests']
      .every(key => isRevision(summary[key]))) return undefined;
  const item = value['item'];
  const validItem = isRecord(item) && isUuid(item['conversationId']) &&
    typeof item['lastActivityAt'] === 'string' && Number.isFinite(Date.parse(item['lastActivityAt'])) &&
    isRevision(item['unreadCount']) && isRecord(item['participant']) && isUuid(item['participant']['id']) &&
    (item['status'] === 'ACTIVE' || item['status'] === 'CLOSED');
  return {
    unreadSummary: summary as unknown as UnreadSummary,
    item: validItem ? item as unknown as InboxItem : undefined,
    ...(isRevision(value['lastReadSequence']) ? { lastReadSequence: value['lastReadSequence'] } : {}),
  };
}

function mutationFrom(value: unknown, inboxState: LiveInboxState | undefined): LiveMutation | undefined {
  if (!isRecord(value)) return undefined;
  const { conversationId, messageId, hidden, message } = value;
  if (!isUuid(conversationId) || !isUuid(messageId) || inboxState?.item?.conversationId !== conversationId)
    return undefined;
  if (hidden === true && message == null) return { conversationId, messageId, message: null };
  if (hidden !== false || !isRecord(message) || message['id'] !== messageId ||
      message['conversationId'] !== conversationId || !isUuid(message['senderId']) ||
      !isUuid(message['clientMessageId']) || !isRevision(message['sequence']) ||
      typeof message['createdAt'] !== 'string' || !Number.isFinite(Date.parse(message['createdAt'])))
    return undefined;
  return { conversationId, messageId, message: message as unknown as ChatMessage };
}

function isAck(frame: Record<string, unknown>): frame is Record<string, unknown> & Ack {
  return frame['type'] === 'ack' &&
    isUuid(frame['requestId']) &&
    typeof frame['status'] === 'number' &&
    Number.isInteger(frame['status']) &&
    frame['status'] >= 100 && frame['status'] <= 599 &&
    (frame['problem'] == null || typeof frame['problem'] === 'string') &&
    (frame['retryAfter'] == null || typeof frame['retryAfter'] === 'string');
}

function noticeFrom(value: unknown): MessagingNoticeDto | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Partial<MessagingNoticeDto>;
  if (!isUuid(item.id) || !isUuid(item.messageId) || !isUuid(item.conversationId) ||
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
  private readonly directMutationState = signal(false);
  readonly mutationUpdates = computed(() => this.readyState() && this.directMutationState());
  private readonly sync = signal<SyncState>({
    revision: 0, historyRevision: 0, live: false, conversationId: null,
  });
  readonly messagingRefresh = computed(() => this.sync().revision);
  readonly messagingHistoryRevision = computed(() => this.sync().historyRevision);
  readonly messagingRefreshLive = computed(() => this.sync().live);
  readonly messagingConversation = computed(() => this.sync().conversationId);
  private readonly events = new EventTarget();
  private readonly unreadState = signal<{ account: string; summary: UnreadSummary } | null>(null);
  readonly unreadSummary = this.unreadState.asReadonly();

  /** A REST snapshot is only authoritative for the current authenticated socket revision. */
  adoptUnreadSnapshot(account: string, revision: number, summary: UnreadSummary): boolean {
    if (!this.readyState() || account !== this.connectedAccount || account !== this.availability.accountId() ||
        revision !== this.serverRevision || !summary ||
        ![summary.unreadMessages, summary.unreadConversations, summary.pendingRequests, summary.unseenRequests]
          .every(isRevision)) return false;
    this.unreadState.set({ account, summary });
    return true;
  }


  onRevision(listener: (event: ChatRevision) => void): () => void {
    const handler = (event: Event) => listener((event as CustomEvent<ChatRevision>).detail);
    this.events.addEventListener('revision', handler);
    return () => this.events.removeEventListener('revision', handler);
  }
  private readonly typingState = signal<ChatTypingEvent | null>(null);
  readonly typing = this.typingState.asReadonly();

  // Message windows and notices are lossless events, not UI state. Signal effects
  // may coalesce multiple writes; native events deliver each frame synchronously.
  onMessageUpdates(listener: (value: LiveMessageUpdates) => void): () => void {
    const handler = (event: Event) => listener((event as CustomEvent<LiveMessageUpdates>).detail);
    this.events.addEventListener('messages', handler);
    return () => this.events.removeEventListener('messages', handler);
  }

  onNotice(listener: (value: MessagingNoticeDto) => void): () => void {
    const handler = (event: Event) => listener((event as CustomEvent<MessagingNoticeDto>).detail);
    this.events.addEventListener('notice', handler);
    return () => this.events.removeEventListener('notice', handler);
  }
  private readonly seen = new Set<string>();
  private readonly pending = new Map<string, Pending>();
  private socket: WebSocket | null = null;
  private connectedAccount: string | null = null;
  private serverRevision: number | null = null;
  private lastTypingAt = -Infinity;

  constructor() {
    effect((onCleanup) => {
      const account = this.availability.accountId();
      const window = this.document.defaultView;
      if (!account || !window || typeof WebSocket === 'undefined') return;

      let stopped = false;
      let retryTimer: ReturnType<typeof setTimeout> | undefined;
      let handshakeTimer: ReturnType<typeof setTimeout> | undefined;
      let pingTimer: ReturnType<typeof setInterval> | undefined;
      let typingTimer: ReturnType<typeof setTimeout> | undefined;
      let attempt = 0;
      let ticketRequest: AbortController | undefined;

      const disconnect = () => {
        clearTimeout(handshakeTimer);
        clearInterval(pingTimer);
        clearTimeout(typingTimer);
        this.readyState.set(false);
        this.directMutationState.set(false);
        this.typingState.set(null);
        this.connectedAccount = null;
        const socket = this.socket;
        this.socket = null;
        for (const pending of this.pending.values()) pending.reject(unavailable());
        this.pending.clear();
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
        const request = new AbortController();
        ticketRequest = request;
        const ticketFailed = () => {
          if (ticketRequest !== request) return;
          ticketRequest = undefined;
          retry();
        };
        // A ticket is minted once; never automatically reload a POST resource.
        this.http.post<{ ticket: string }>(
          `${this.base}/v1/conversations/socket-ticket`, null,
          {
            transferCache: false,
            cache: 'no-store',
            params: { 'ngsw-bypass': 'true' },
            timeout: COMMAND_TIMEOUT_MS,
          },
        ).pipe(takeUntil(fromEvent(request.signal, 'abort'))).subscribe({
          next: (response) => {
            if (ticketRequest !== request) return;
            ticketRequest = undefined;
            if (stopped || account !== this.availability.accountId()) return;
            const ticket = response?.ticket;
            if (!isUuid(ticket)) { retry(); return; }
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
              const frame = parseFrame(event.data);
              if (!frame) return;
    
              if (frame['type'] === 'ready' && !this.readyState() && isRevision(frame['revision'])) {
                if (socket.protocol !== PROTOCOL) { reconnect(); return; }
                clearTimeout(handshakeTimer);
                attempt = 0;
                this.serverRevision = frame['revision'];
                this.connectedAccount = account;
                this.directMutationState.set(frame['mutationUpdates'] === true);
                this.reconcile({ account, live: false, invalidateHistory: true, conversationId: null });
                this.readyState.set(true);
                pingTimer = setInterval(() => {
                  this.command<{ revision: number }>({ operation: 'PING' }, (result) => {
                    if (socket !== this.socket) return;
                    if (!result.ok) { reconnect(); return; }
                    const revision = result.value?.revision;
                    if (isRevision(revision) && revision > (this.serverRevision ?? -1)) {
                      this.serverRevision = revision;
                      this.reconcile({ account, live: false, invalidateHistory: true, conversationId: null });
                    }
                  });
                }, PING_INTERVAL_MS);
                return;
              }
              if (!this.readyState()) return;
              if (isAck(frame)) {
                this.pending.get(frame.requestId)?.resolve(frame);
              } else if (frame['type'] === 'revision' && isRevision(frame['revision'])) {
                const revision = frame['revision'];
                const prior = this.serverRevision;
                if (prior !== null && revision <= prior) return;
                const gap = prior === null || revision !== prior + 1;
                const invalidated = frame['invalidateHistory'] !== false;
                this.serverRevision = revision;
                const id = frame['conversationId'];
                const inboxState = inboxStateFrom(frame['inboxState'], revision);
                const readId = frame['readConversationId'];
                const readScope = isUuid(readId) && inboxState?.item?.conversationId === readId &&
                  inboxState?.lastReadSequence !== undefined ? readId : null;
                const mutation = !gap && invalidated ? mutationFrom(frame['mutation'], inboxState) : undefined;
                const scope = !gap && (!invalidated || mutation) ?
                  mutation?.conversationId ?? readScope ?? (isUuid(id) ? id : null) : null;
                const readOnly = scope !== null && scope === readScope;
                const updates = frame['updates'];
                const window = scope && isRecord(updates) && Array.isArray(updates['messages']) &&
                  typeof updates['hasMore'] === 'boolean' ? updates as unknown as MessageUpdates : undefined;
                this.reconcile({
                  account, live: !gap, invalidateHistory: gap || (invalidated && !mutation),
                  conversationId: scope, readOnly, updates: window, mutation, inboxState,
                });
                if (scope && window) {
                  this.events.dispatchEvent(new CustomEvent<LiveMessageUpdates>('messages', {
                    detail: { revision: this.messagingRefresh(), account, conversationId: scope,
                      updates: window },
                  }));
                }
              } else if (frame['type'] === 'typing') {
                const { conversationId, senderId, expiresAt } = frame;
                if (isUuid(conversationId) && isUuid(senderId) && senderId !== account &&
                    typeof expiresAt === 'number' && Number.isSafeInteger(expiresAt) &&
                    expiresAt * 1000 > Date.now()) {
                  clearTimeout(typingTimer);
                  this.typingState.set({ account, conversationId, senderId, expiresAt });
                  typingTimer = setTimeout(() => this.typingState.set(null),
                    Math.max(0, Math.min(5000, expiresAt * 1000 - Date.now())));
                }
              } else if (frame['type'] === 'notice') {
                const notice = noticeFrom(frame['body']);
                if (!notice || this.seen.has(notice.id)) return;
                this.seen.add(notice.id);
                if (this.seen.size > 256) {
                  const oldest = this.seen.values().next().value;
                  if (oldest !== undefined) this.seen.delete(oldest);
                }
                this.events.dispatchEvent(new CustomEvent<MessagingNoticeDto>('notice', { detail: notice }));
              }
            };
            socket.onclose = reconnect;
            socket.onerror = reconnect;
          },
          error: ticketFailed,
          complete: ticketFailed,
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
        const request = ticketRequest;
        ticketRequest = undefined;
        request?.abort();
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
        this.lastTypingAt = -Infinity;
        this.seen.clear();
        this.unreadState.set(null);
        this.sync.set({ revision: 0, historyRevision: 0, live: false, conversationId: null });
      });
    });
  }

  /** The server deliberately does not acknowledge ephemeral typing commands. */
  sendTyping(conversationId: string): void {
    const now = performance.now();
    const socket = this.socket;
    if (!this.readyState() || !socket || socket.readyState !== WebSocket.OPEN ||
        this.connectedAccount !== this.availability.accountId() ||
        !UUID.test(conversationId) || now - this.lastTypingAt < 3000) return;
    try {
      socket.send(JSON.stringify({ operation: 'TYPING', requestId: crypto.randomUUID(), conversationId }));
      this.lastTypingAt = now;
    } catch {
      // Typing is ephemeral; never queue or retry it.
    }
  }

  /** Settle each command exactly once. A failed connection never queues or replays writes. */
  command<T>(
    command: ChatCommand,
    complete: (result: CommandResult<T>) => void = () => undefined,
    signal?: AbortSignal,
  ): void {
    const socket = this.socket;
    if (signal?.aborted || !this.readyState() || !socket ||
        this.connectedAccount !== this.availability.accountId() ||
        socket.readyState !== WebSocket.OPEN || this.pending.size >= MAX_PENDING) {
      complete({ ok: false, error: unavailable() });
      return;
    }

    const requestId = crypto.randomUUID();
    const settle = (result: CommandResult<T>) => {
      if (!this.pending.delete(requestId)) return;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      complete(result);
    };
    const fail = (error: HttpErrorResponse) => settle({ ok: false, error });
    const abort = () => fail(unavailable());
    const timer = setTimeout(abort, COMMAND_TIMEOUT_MS);
    this.pending.set(requestId, {
      resolve: (ack) => {
        if (ack.status >= 200 && ack.status < 300) {
          settle({ ok: true, value: ack.body as T });
        } else {
          fail(new HttpErrorResponse({
            status: ack.status,
            statusText: 'Chat command rejected',
            error: ack.problem ? { type: ack.problem } : null,
            headers: ack.retryAfter ? new HttpHeaders({ 'Retry-After': ack.retryAfter }) : undefined,
          }));
        }
      },
      reject: fail,
    });
    signal?.addEventListener('abort', abort, { once: true });
    try { socket.send(JSON.stringify({ requestId, ...command })); }
    catch { abort(); }
  }

  private reconcile(event: ChatRevision): void {
    const { account, live, invalidateHistory, conversationId, inboxState } = event;
    this.unreadState.set(inboxState ? { account, summary: inboxState.unreadSummary } : null);
    this.sync.update((state) => ({
      revision: state.revision + 1,
      historyRevision: state.historyRevision + Number(invalidateHistory),
      live,
      conversationId,
    }));
    this.events.dispatchEvent(new CustomEvent<ChatRevision>('revision', { detail: event }));
  }
}
