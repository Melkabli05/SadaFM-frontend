import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID, Service, signal } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { firstValueFrom, timeout } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { buildAuthHeaders$ } from '../../../core/auth/dpop-headers';
import type {
  DmInvalidation,
  NotificationBroadcastMessage,
  NotificationDto,
  NotificationFilter,
  RelationshipChangedDto,
} from '../models/notification.model';

const LOCK_NAME = 'sadafm-notifications-sse';
const CHANNEL_NAME = 'sadafm-notifications';
const DEFAULT_STREAM_PATH = '/api/v1/notifications/stream';
const BASE_RETRY_MS = 2_000;
const MAX_RETRY_MS = 30_000;
const RESUME_RECONCILE_THRESHOLD_MS = 3_000;
// The backend emits :connected immediately and a :ping every 25s by default.
const SSE_OPEN_TIMEOUT_MS = 20_000;
const SSE_HANDSHAKE_TIMEOUT_MS = 12_000;
const SSE_IDLE_TIMEOUT_MS = 45_000;
const SSE_MAX_REMAINDER = 128 * 1024;
const LEADER_HEARTBEAT_INTERVAL_MS = 10_000;
const LOCK_STARVATION_MS = 8_000;
export interface ParsedSseResult {
  readonly events: readonly {
    readonly id: string | null;
    readonly event: string | null;
    readonly data: string;
  }[];
  readonly remainder: string;
  readonly heartbeat: boolean;
}

/** Parses complete SSE frames from a text buffer while retaining incomplete trailing bytes. */
export function parseSseFrames(buffer: string, final = false): ParsedSseResult {
  // Retain a trailing CR until the next chunk: it may be the first half of CRLF.
  // Normalizing it immediately would turn a split CRLF into two line breaks.
  const trailingCr = !final && buffer.endsWith('\r');
  const normalized = (trailingCr ? buffer.slice(0, -1) : buffer).replace(/\r\n?/g, '\n');
  let heartbeat = false;
  const events: {
    id: string | null;
    event: string | null;
    data: string;
  }[] = [];
  let start = 0;

  while (true) {
    const boundary = normalized.indexOf('\n\n', start);
    if (boundary === -1) {
      break;
    }
    const rawBlock = normalized.slice(start, boundary);
    start = boundary + 2;

    if (!rawBlock.trim()) {
      continue;
    }

    let id: string | null = null;
    let event: string | null = null;
    const dataLines: string[] = [];

    for (const line of rawBlock.split('\n')) {
      if (line.startsWith(':')) {
        const comment = line.slice(1).trim();
        heartbeat ||= comment === 'connected' || comment === 'ping';
        continue;
      }
      const colon = line.indexOf(':');
      const field = colon === -1 ? line : line.slice(0, colon);
      const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
      if (field === 'id' && !value.includes('\0')) {
        id = value;
      } else if (field === 'event') {
        event = value;
      } else if (field === 'data') {
        dataLines.push(value);
      }
    }

    if (dataLines.length > 0) {
      events.push({
        id,
        event,
        data: dataLines.join('\n'),
      });
    }
  }

  return { events, remainder: normalized.slice(start) + (trailingCr ? '\r' : ''), heartbeat };
}

export function computeBackoffWithJitterMs(attempt: number, random = Math.random()): number {
  const exp = Math.min(MAX_RETRY_MS, BASE_RETRY_MS * Math.pow(2, Math.max(0, attempt)));
  const jitterFactor = 0.75 + random * 0.5;
  return Math.round(Math.min(MAX_RETRY_MS, exp * jitterFactor));
}

export function parseRetryAfterMs(header: string | null, nowMs = Date.now()): number | null {
  if (!header) return null;
  const trimmed = header.trim();
  if (!trimmed) return null;
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(60_000, Math.max(BASE_RETRY_MS, Math.round(seconds * 1000)));
  }
  const targetMs = Date.parse(trimmed);
  if (!Number.isNaN(targetMs)) {
    const delta = targetMs - nowMs;
    return Math.min(60_000, Math.max(BASE_RETRY_MS, delta));
  }
  return null;
}

function dmInvalidation(event: object): DmInvalidation | undefined {
  const conversationId: unknown = Reflect.get(event, 'conversationId');
  const actorId: unknown = Reflect.get(event, 'actorId');
  const target: unknown = Reflect.get(event, 'targetMessageId');
  const sequence: unknown = Reflect.get(event, 'sequence');
  if (
    typeof conversationId !== 'string' ||
    typeof actorId !== 'string' ||
    typeof sequence !== 'number' ||
    !Number.isSafeInteger(sequence) ||
    sequence < 1
  )
    return undefined;
  return {
    conversationId,
    actorId,
    sequence,
    messageId: typeof target === 'string' ? target : undefined,
    created: Reflect.get(event, 'type') === 'DM_MESSAGE_CREATED',
  };
}

interface DmListener {
  readonly event: (accountId: string, payload: unknown) => void;
  readonly refresh: (accountId: string, change?: DmInvalidation) => void;
}

export interface StreamHandlers {
  readonly onNotification: (item: NotificationDto, fromSiblingTab: boolean) => void;
  readonly onRelationshipChanged?: (item: RelationshipChangedDto) => void;
  readonly onLiveMuteChanged?: (actorId: string, muted: boolean) => void;
  readonly onMarkOneRead: (id: string) => void;
  readonly onMarkAllRead: () => void;
  readonly onRollbackOneRead?: (id: string) => void;
  readonly onDeleteOne?: (id: string) => void;
  readonly onClearFilter?: (filter: NotificationFilter) => void;
  readonly onSyncInbox?: () => void;
  readonly onOpen?: () => void;
  readonly onReconnect?: () => void;
  readonly onDmEvent?: (payload: unknown) => void;
  readonly onDmReconnect?: (change?: DmInvalidation) => void;
  readonly isCurrent?: () => boolean;
}

/**
 * Maintains a resilient authenticated `fetch()` SSE connection per browser session across tabs
 * using Web Locks (`navigator.locks`) with frozen-leader starvation protection, heartbeat idle
 * timeout detection, same-origin proxy fallback, and cross-tab `BroadcastChannel` sync.
 */
@Service()
export class NotificationStreamService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly auth = inject(AuthService, { optional: true });

  // A validated streaming response can be established while no functioning
  // SSE frame has arrived yet. Only protocol evidence makes it healthy.
  private readonly streamEstablishedState = signal(false);
  readonly streamEstablished = this.streamEstablishedState.asReadonly();
  private readonly streamHealthyState = signal(false);
  readonly streamHealthy = this.streamHealthyState.asReadonly();

  private sessionController: AbortController | null = null;
  private lockController: AbortController | null = null;
  private attemptController: AbortController | null = null;
  private channel: BroadcastChannel | null = null;
  private wakeBackoff: (() => void) | null = null;
  private cleanupListeners: (() => void) | null = null;
  private lockWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private lastEventId: string | null = null;
  private retryAttempt = 0;
  private retryAfterOverrideMs: number | null = null;
  private streamUrlIndex = 0;
  private forceTokenRefresh = false;
  private hasOpenedOnce = false;
  private sawSiblingActivity = false;
  private connectLoopStarted = false;
  private lastSiblingHeartbeatMs: number | null = null;
  private lastBroadcastHeartbeatMs = 0;
  private hiddenSinceMs: number | null = null;
  private running = false;

  private readonly dmListeners = new Set<DmListener>();

  subscribeDm(listener: DmListener): () => void {
    this.dmListeners.add(listener);
    return () => this.dmListeners.delete(listener);
  }

  start(handlers: StreamHandlers, accountId?: string, isCurrent?: () => boolean): () => void {
    if (!isPlatformBrowser(this.platformId) || this.running) {
      return () => undefined;
    }
    this.running = true;
    handlers = {
      ...handlers,
      isCurrent: isCurrent ?? handlers.isCurrent,
      onDmEvent: accountId
        ? (payload) => {
            for (const listener of this.dmListeners) listener.event(accountId, payload);
          }
        : undefined,
      onDmReconnect: accountId
        ? (change) => {
            for (const listener of this.dmListeners) {
              if (change) listener.refresh(accountId, change);
              else listener.refresh(accountId);
            }
          }
        : undefined,
    };
    const sessionController = new AbortController();
    this.sessionController = sessionController;

    if (accountId && typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(`${CHANNEL_NAME}:${accountId}`);
      this.channel = bc;
      bc.addEventListener('message', (event: MessageEvent<NotificationBroadcastMessage>) => {
        if (sessionController.signal.aborted || handlers.isCurrent?.() === false) return;
        const msg = event.data;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'NEW_NOTIFICATION') {
          this.noteSiblingHeartbeat();
          if (msg.eventId) {
            this.lastEventId = msg.eventId;
          }
          handlers.onNotification(msg.item, true);
        } else if (msg.type === 'DM_INVALIDATED') {
          handlers.onDmReconnect?.(msg.change);
        } else if (msg.type === 'LEADER_HEARTBEAT') {
          this.noteSiblingHeartbeat();
        } else if (msg.type === 'LIVE_MUTE_CHANGED') {
          handlers.onLiveMuteChanged?.(msg.actorId, msg.muted);
        } else if (msg.type === 'MARK_ONE_READ') {
          handlers.onMarkOneRead(msg.id);
        } else if (msg.type === 'ROLLBACK_ONE_READ') {
          handlers.onRollbackOneRead?.(msg.id);
        } else if (msg.type === 'MARK_ALL_READ') {
          handlers.onMarkAllRead();
        } else if (msg.type === 'DELETE_ONE') {
          handlers.onDeleteOne?.(msg.id);
        } else if (msg.type === 'CLEAR_FILTER') {
          handlers.onClearFilter?.(msg.filter);
        } else if (msg.type === 'RELATIONSHIP_CHANGED') {
          handlers.onRelationshipChanged?.(msg.item);
        } else if (msg.type === 'SYNC_INBOX') {
          handlers.onSyncInbox?.();
        }
      });
    }

    this.attachLifecycleListeners(handlers);

    const startDirectLoop = () => {
      if (this.connectLoopStarted || sessionController.signal.aborted || !this.running) {
        return Promise.resolve();
      }
      this.connectLoopStarted = true;
      this.clearLockWatchdog();
      return this.connectLoop(sessionController.signal, handlers);
    };

    if (this.channel && accountId && typeof navigator !== 'undefined' && navigator.locks?.request) {
      const lockController = new AbortController();
      this.lockController = lockController;
      sessionController.signal.addEventListener('abort', () => lockController.abort(), {
        once: true,
      });

      this.scheduleLockWatchdog(startDirectLoop);

      void navigator.locks
        .request(
          `${LOCK_NAME}:${accountId}`,
          { mode: 'exclusive', signal: lockController.signal },
          () => startDirectLoop(),
        )
        .catch(() => {
          // AbortError on stop/unmount or lock starvation takeover is expected.
        });
    } else {
      void startDirectLoop();
    }

    return () => {
      if (this.sessionController === sessionController) this.stop();
    };
  }

  broadcast(message: NotificationBroadcastMessage): void {
    try {
      this.channel?.postMessage(message);
    } catch {
      // Ignore closed channel races during teardown.
    }
  }

  stop(): void {
    this.running = false;
    this.streamEstablishedState.set(false);
    this.streamHealthyState.set(false);
    this.clearLockWatchdog();
    this.cleanupListeners?.();
    this.cleanupListeners = null;
    this.attemptController?.abort();
    this.attemptController = null;
    this.lockController?.abort();
    this.lockController = null;
    this.sessionController?.abort();
    this.sessionController = null;
    this.wakeBackoff?.();
    this.wakeBackoff = null;
    this.channel?.close();
    this.channel = null;
    this.lastEventId = null;
    this.retryAttempt = 0;
    this.retryAfterOverrideMs = null;
    this.streamUrlIndex = 0;
    this.forceTokenRefresh = false;
    this.hasOpenedOnce = false;
    this.sawSiblingActivity = false;
    this.connectLoopStarted = false;
    this.lastSiblingHeartbeatMs = null;
    this.lastBroadcastHeartbeatMs = 0;
    this.hiddenSinceMs = null;
  }

  private scheduleLockWatchdog(startDirectLoop: () => Promise<void>): void {
    this.clearLockWatchdog();
    this.lockWatchdogTimer = setTimeout(() => {
      this.lockWatchdogTimer = null;
      if (!this.running || this.connectLoopStarted || !this.sessionController) {
        return;
      }
      if (this.hasFreshSiblingHeartbeat()) {
        this.scheduleLockWatchdog(startDirectLoop);
        return;
      }
      this.streamHealthyState.set(false);
      if (this.document.visibilityState === 'hidden') {
        this.scheduleLockWatchdog(startDirectLoop);
        return;
      }
      this.lockController?.abort();
      this.lockController = null;
      void startDirectLoop();
    }, LOCK_STARVATION_MS);
  }

  private clearLockWatchdog(): void {
    if (this.lockWatchdogTimer !== null) {
      clearTimeout(this.lockWatchdogTimer);
      this.lockWatchdogTimer = null;
    }
  }

  private noteSiblingHeartbeat(): void {
    this.sawSiblingActivity = true;
    this.lastSiblingHeartbeatMs = Date.now();
    if (navigator.onLine !== false) this.streamHealthyState.set(true);
  }

  private hasFreshSiblingHeartbeat(): boolean {
    return (
      navigator.onLine !== false &&
      this.lastSiblingHeartbeatMs !== null &&
      Date.now() - this.lastSiblingHeartbeatMs < SSE_IDLE_TIMEOUT_MS
    );
  }

  private emitLeaderHeartbeat(force = false): void {
    const now = Date.now();
    if (!force && now - this.lastBroadcastHeartbeatMs < LEADER_HEARTBEAT_INTERVAL_MS) {
      return;
    }
    this.lastBroadcastHeartbeatMs = now;
    this.broadcast({ type: 'LEADER_HEARTBEAT' });
  }

  private resolveStreamUrls(): readonly string[] {
    const configured = environment.notificationsStreamUrl?.trim() || DEFAULT_STREAM_PATH;
    const urls =
      configured !== DEFAULT_STREAM_PATH
        ? [configured, DEFAULT_STREAM_PATH]
        : [DEFAULT_STREAM_PATH];
    return urls.map((url) => url.split('#', 1)[0] ?? url);
  }

  private attachLifecycleListeners(handlers: StreamHandlers): void {
    const win = this.document.defaultView;
    const onOffline = (): void => {
      this.lastSiblingHeartbeatMs = null;
      this.streamEstablishedState.set(false);
      this.streamHealthyState.set(false);
      this.attemptController?.abort();
    };
    const onOnline = (): void => {
      if (!this.running || handlers.isCurrent?.() === false) return;
      this.retryAttempt = 0;
      this.retryAfterOverrideMs = null;
      this.wakeBackoff?.();
      if (this.hasOpenedOnce || this.sawSiblingActivity) {
        handlers.onReconnect?.();
      }
    };
    const onVisibilityChange = (): void => {
      if (!this.running) return;
      if (this.document.visibilityState === 'hidden') {
        this.hiddenSinceMs = Date.now();
        return;
      }
      const hiddenDuration = this.hiddenSinceMs !== null ? Date.now() - this.hiddenSinceMs : 0;
      this.hiddenSinceMs = null;
      if (!this.streamEstablishedState()) {
        this.retryAttempt = 0;
        this.retryAfterOverrideMs = null;
        this.wakeBackoff?.();
      }
      if (hiddenDuration >= RESUME_RECONCILE_THRESHOLD_MS) {
        handlers.onReconnect?.();
      }
    };

    win?.addEventListener('offline', onOffline);
    win?.addEventListener('online', onOnline);
    this.document.addEventListener('visibilitychange', onVisibilityChange);

    this.cleanupListeners = () => {
      win?.removeEventListener('offline', onOffline);
      win?.removeEventListener('online', onOnline);
      this.document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }

  private async connectLoop(sessionSignal: AbortSignal, handlers: StreamHandlers): Promise<void> {
    if (!this.auth) {
      return;
    }
    while (!sessionSignal.aborted && this.running) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        this.streamHealthyState.set(false);
        await this.waitForOnlineOrAbort(sessionSignal);
        continue;
      }

      const attemptController = new AbortController();
      this.attemptController = attemptController;
      const onSessionAbort = () => attemptController.abort();
      sessionSignal.addEventListener('abort', onSessionAbort, { once: true });

      const urls = this.resolveStreamUrls();
      const targetUrl = urls[this.streamUrlIndex % urls.length] ?? DEFAULT_STREAM_PATH;
      let openedThisAttempt = false;

      try {
        openedThisAttempt = await this.openSingleConnection(targetUrl, attemptController, handlers);
      } catch {
        // Reconnect below with jittered exponential backoff unless stopped.
      } finally {
        if (!sessionSignal.aborted) {
          this.streamEstablishedState.set(false);
          this.streamHealthyState.set(this.hasFreshSiblingHeartbeat());
        }
        sessionSignal.removeEventListener('abort', onSessionAbort);
        if (this.attemptController === attemptController) {
          this.attemptController = null;
        }
      }

      if (sessionSignal.aborted || !this.running) {
        break;
      }

      if (!openedThisAttempt && urls.length > 1) {
        this.streamUrlIndex = (this.streamUrlIndex + 1) % urls.length;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        await this.waitForOnlineOrAbort(sessionSignal);
        continue;
      }

      const delayMs = this.retryAfterOverrideMs ?? computeBackoffWithJitterMs(this.retryAttempt++);
      this.retryAfterOverrideMs = null;
      await this.sleepOrWake(delayMs, sessionSignal);
    }
  }

  private async openSingleConnection(
    streamUrl: string,
    attemptController: AbortController,
    handlers: StreamHandlers,
  ): Promise<boolean> {
    if (!this.auth) {
      return false;
    }
    const signal = attemptController.signal;
    const current = () => !signal.aborted && handlers.isCurrent?.() !== false;
    const refresh = this.forceTokenRefresh;
    this.forceTokenRefresh = false;
    const headersMap = await firstValueFrom(
      buildAuthHeaders$(this.auth, refresh, { method: 'GET', url: streamUrl }).pipe(
        timeout(SSE_OPEN_TIMEOUT_MS),
      ),
    );
    if (!current()) return false;
    if (!headersMap.Authorization) {
      this.forceTokenRefresh = true;
      throw new Error('Missing access token for notification stream');
    }

    const headers: Record<string, string> = {
      Accept: 'text/event-stream',
      Authorization: headersMap.Authorization,
      ...(headersMap.DPoP ? { DPoP: headersMap.DPoP } : {}),
      ...(this.lastEventId ? { 'Last-Event-ID': this.lastEventId } : {}),
    };

    const response = await this.openResponse(streamUrl, headers, attemptController);
    if (!current()) {
      void response.body?.cancel().catch(() => undefined);
      return false;
    }
    const mediaType = response.headers.get('Content-Type')?.split(';', 1)[0]?.trim().toLowerCase();
    if (!response.ok || !response.body || mediaType !== 'text/event-stream') {
      void response.body?.cancel().catch(() => undefined);
      if (response.status === 401 || response.status === 403) {
        this.forceTokenRefresh = true;
      } else if (response.status === 429) {
        this.retryAfterOverrideMs = parseRetryAfterMs(response.headers.get('Retry-After'));
      }
      throw new Error(`Invalid SSE response (HTTP ${response.status})`);
    }

    this.streamEstablishedState.set(true);
    let demonstrated = false;
    let deadline = Date.now() + SSE_HANDSHAKE_TIMEOUT_MS;
    const noteActivity = () => {
      deadline = Date.now() + SSE_IDLE_TIMEOUT_MS;
      const firstActivity = !demonstrated;
      if (firstActivity) {
        demonstrated = true;
        const reconnecting = this.hasOpenedOnce || this.sawSiblingActivity;
        this.hasOpenedOnce = true;
        this.streamHealthyState.set(true);
        this.retryAttempt = 0;
        this.retryAfterOverrideMs = null;
        if (reconnecting) {
          handlers.onReconnect?.();
          handlers.onDmReconnect?.();
          if (current()) this.broadcast({ type: 'DM_INVALIDATED' });
        } else {
          handlers.onOpen?.();
        }
      }
      if (current()) this.emitLeaderHeartbeat(firstActivity);
    };

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (current()) {
        const remaining = deadline - Date.now();
        if (remaining <= 0) throw new Error('Notification SSE heartbeat timeout');
        const { done, value } = await this.readChunkWithIdleTimeout(
          reader,
          attemptController,
          remaining,
        );
        if (!current()) break;
        buffer += decoder.decode(value, { stream: !done });
        const parsed = parseSseFrames(buffer, done);
        buffer = parsed.remainder;
        if (buffer.length > SSE_MAX_REMAINDER)
          throw new Error('Notification SSE frame exceeds the retained buffer limit');
        if (parsed.heartbeat) noteActivity();

        for (const frame of parsed.events) {
          if (!current()) break;
          // Private chat events now belong exclusively to the authenticated chat socket.
          if (frame.event?.startsWith('messaging.')) continue;
          try {
            if (frame.event?.startsWith('DM_')) {
              const payload: unknown = JSON.parse(frame.data);
              if (
                !payload ||
                typeof payload !== 'object' ||
                Reflect.get(payload, 'type') !== frame.event
              )
                continue;
              noteActivity();
              if (!current()) break;
              handlers.onDmEvent?.(payload);
              // Same-account sibling tabs refetch with authorization; never relay message bodies or signed URLs.
              if (frame.event !== 'DM_TYPING' && frame.event !== 'DM_READ' && current()) {
                const change = dmInvalidation(payload);
                this.broadcast(
                  change ? { type: 'DM_INVALIDATED', change } : { type: 'DM_INVALIDATED' },
                );
              }
              continue;
            }
            if (frame.event === 'relationship') {
              const rel = JSON.parse(frame.data) as RelationshipChangedDto;
              if (rel && typeof rel.userId === 'string') {
                noteActivity();
                if (!current()) break;
                handlers.onRelationshipChanged?.(rel);
                if (current()) this.broadcast({ type: 'RELATIONSHIP_CHANGED', item: rel });
              }
              continue;
            }
            if (frame.event !== null && frame.event !== 'notification') continue;
            const payload = JSON.parse(frame.data) as NotificationDto;
            if (payload && typeof payload.id === 'string') {
              noteActivity();
              if (!current()) break;
              if (frame.id !== null) this.lastEventId = frame.id || null;
              handlers.onNotification(payload, false);
              if (current())
                this.broadcast({
                  type: 'NEW_NOTIFICATION',
                  item: payload,
                  ...(frame.id ? { eventId: frame.id } : {}),
                });
            }
          } catch {
            // Ignore non-JSON frames (e.g. heartbeat comments).
          }
        }
        if (done) break;
      }
    } finally {
      attemptController.abort();
      reader.releaseLock();
    }
    return demonstrated;
  }

  private async openResponse(
    url: string,
    headers: Record<string, string>,
    controller: AbortController,
  ): Promise<Response> {
    const timer = setTimeout(() => controller.abort(), SSE_OPEN_TIMEOUT_MS);
    try {
      // Streaming responses must bypass Angular's service worker, without adding a CORS header.
      const separator = url.includes('?') ? '&' : '?';
      return await fetch(`${url}${separator}ngsw-bypass=true`, {
        method: 'GET',
        headers,
        cache: 'no-store',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async readChunkWithIdleTimeout(
    reader: ReadableStreamDefaultReader<Uint8Array>,
    attemptController: AbortController,
    remaining: number,
  ): Promise<ReadableStreamReadResult<Uint8Array>> {
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    try {
      return await Promise.race([
        reader.read(),
        new Promise<ReadableStreamReadResult<Uint8Array>>((_, reject) => {
          idleTimer = setTimeout(() => {
            attemptController.abort();
            reject(new Error('Notification SSE heartbeat timeout'));
          }, remaining);
        }),
      ]);
    } finally {
      if (idleTimer !== null) {
        clearTimeout(idleTimer);
      }
    }
  }

  private sleepOrWake(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      if (signal.aborted) {
        resolve();
        return;
      }
      const finish = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', finish);
        if (this.wakeBackoff === finish) {
          this.wakeBackoff = null;
        }
        resolve();
      };
      const timer = setTimeout(finish, ms);
      this.wakeBackoff = finish;
      signal.addEventListener('abort', finish, { once: true });
    });
  }

  private waitForOnlineOrAbort(signal: AbortSignal): Promise<void> {
    const win = this.document.defaultView;
    if (!win || signal.aborted) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const finish = () => {
        win.removeEventListener('online', finish);
        signal.removeEventListener('abort', finish);
        if (this.wakeBackoff === finish) {
          this.wakeBackoff = null;
        }
        resolve();
      };
      this.wakeBackoff = finish;
      win.addEventListener('online', finish, { once: true });
      signal.addEventListener('abort', finish, { once: true });
    });
  }
}
