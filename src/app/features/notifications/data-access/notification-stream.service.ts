import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID, Service } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { buildAuthHeaders$ } from '../../../core/auth/dpop-headers';
import type {
  NotificationBroadcastMessage,
  NotificationDto,
} from '../models/notification.model';

const LOCK_NAME = 'sadafm-notifications-sse';
const CHANNEL_NAME = 'sadafm-notifications';
const BASE_RETRY_MS = 2_000;
const MAX_RETRY_MS = 30_000;
const RESUME_RECONCILE_THRESHOLD_MS = 3_000;

export interface ParsedSseResult {
  readonly events: readonly {
    readonly id: string | null;
    readonly event: string | null;
    readonly data: string;
  }[];
  readonly remainder: string;
}

/** Parses complete SSE frames from a text buffer while retaining incomplete trailing bytes. */
export function parseSseFrames(buffer: string): ParsedSseResult {
  const normalized = buffer.replace(/\r\n?/g, '\n');
  const events: { id: string | null; event: string | null; data: string }[] = [];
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
        continue;
      }
      const colon = line.indexOf(':');
      const field = colon === -1 ? line : line.slice(0, colon);
      const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
      if (field === 'id') {
        id = value;
      } else if (field === 'event') {
        event = value;
      } else if (field === 'data') {
        dataLines.push(value);
      }
    }

    if (dataLines.length > 0) {
      events.push({ id, event, data: dataLines.join('\n') });
    }
  }

  return { events, remainder: normalized.slice(start) };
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

export interface StreamHandlers {
  readonly onNotification: (item: NotificationDto, fromSiblingTab: boolean) => void;
  readonly onMarkOneRead: (id: string) => void;
  readonly onMarkAllRead: () => void;
  readonly onRollbackOneRead?: (id: string) => void;
  readonly onSyncInbox?: () => void;
  readonly onOpen?: () => void;
  readonly onReconnect?: () => void;
}

/**
 * Maintains a single authenticated `fetch()` SSE connection per browser session across tabs
 * using Web Locks (`navigator.locks`), pauses cleanly when offline, wakes immediately on
 * network/visibility restoration, and relays updates to sibling tabs via `BroadcastChannel`.
 */
@Service()
export class NotificationStreamService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly auth = inject(AuthService, { optional: true });

  private sessionController: AbortController | null = null;
  private attemptController: AbortController | null = null;
  private channel: BroadcastChannel | null = null;
  private wakeBackoff: (() => void) | null = null;
  private cleanupListeners: (() => void) | null = null;
  private lastEventId: string | null = null;
  private retryAttempt = 0;
  private retryAfterOverrideMs: number | null = null;
  private forceTokenRefresh = false;
  private hasOpenedOnce = false;
  private sawSiblingActivity = false;
  private streamConnected = false;
  private hiddenSinceMs: number | null = null;
  private running = false;

  start(handlers: StreamHandlers): () => void {
    if (!isPlatformBrowser(this.platformId) || this.running) {
      return () => undefined;
    }
    this.running = true;
    const sessionController = new AbortController();
    this.sessionController = sessionController;

    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      this.channel = bc;
      bc.addEventListener('message', (event: MessageEvent<NotificationBroadcastMessage>) => {
        const msg = event.data;
        if (!msg || typeof msg !== 'object') return;
        this.sawSiblingActivity = true;
        if (msg.type === 'NEW_NOTIFICATION') {
          if (msg.eventId) {
            this.lastEventId = msg.eventId;
          }
          handlers.onNotification(msg.item, true);
        } else if (msg.type === 'MARK_ONE_READ') {
          handlers.onMarkOneRead(msg.id);
        } else if (msg.type === 'ROLLBACK_ONE_READ') {
          handlers.onRollbackOneRead?.(msg.id);
        } else if (msg.type === 'MARK_ALL_READ') {
          handlers.onMarkAllRead();
        } else if (msg.type === 'SYNC_INBOX') {
          handlers.onSyncInbox?.();
        }
      });
    }

    this.attachLifecycleListeners(handlers);

    const runLeaderLoop = () => this.connectLoop(sessionController.signal, handlers);

    if (typeof navigator !== 'undefined' && navigator.locks?.request) {
      void navigator.locks
        .request(LOCK_NAME, { mode: 'exclusive', signal: sessionController.signal }, () =>
          runLeaderLoop(),
        )
        .catch(() => {
          // AbortError on stop/unmount is expected when releasing lock request.
        });
    } else {
      void runLeaderLoop();
    }

    return () => this.stop();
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
    this.cleanupListeners?.();
    this.cleanupListeners = null;
    this.attemptController?.abort();
    this.attemptController = null;
    this.sessionController?.abort();
    this.sessionController = null;
    this.wakeBackoff?.();
    this.wakeBackoff = null;
    this.channel?.close();
    this.channel = null;
    this.lastEventId = null;
    this.retryAttempt = 0;
    this.retryAfterOverrideMs = null;
    this.forceTokenRefresh = false;
    this.hasOpenedOnce = false;
    this.sawSiblingActivity = false;
    this.streamConnected = false;
    this.hiddenSinceMs = null;
  }

  private attachLifecycleListeners(handlers: StreamHandlers): void {
    const win = this.document.defaultView;
    const onOffline = (): void => {
      this.attemptController?.abort();
    };
    const onOnline = (): void => {
      if (!this.running) return;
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
      const hiddenDuration =
        this.hiddenSinceMs !== null ? Date.now() - this.hiddenSinceMs : 0;
      this.hiddenSinceMs = null;
      if (!this.streamConnected) {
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
        await this.waitForOnlineOrAbort(sessionSignal);
        continue;
      }

      const attemptController = new AbortController();
      this.attemptController = attemptController;
      const onSessionAbort = () => attemptController.abort();
      sessionSignal.addEventListener('abort', onSessionAbort, { once: true });

      try {
        await this.openSingleConnection(attemptController.signal, handlers);
      } catch {
        // Reconnect below with jittered exponential backoff unless stopped.
      } finally {
        this.streamConnected = false;
        sessionSignal.removeEventListener('abort', onSessionAbort);
        if (this.attemptController === attemptController) {
          this.attemptController = null;
        }
      }

      if (sessionSignal.aborted || !this.running) {
        break;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        await this.waitForOnlineOrAbort(sessionSignal);
        continue;
      }

      const delayMs =
        this.retryAfterOverrideMs ?? computeBackoffWithJitterMs(this.retryAttempt++);
      this.retryAfterOverrideMs = null;
      await this.sleepOrWake(delayMs, sessionSignal);
    }
  }

  private async openSingleConnection(signal: AbortSignal, handlers: StreamHandlers): Promise<void> {
    if (!this.auth) {
      return;
    }
    const streamUrl = environment.notificationsStreamUrl || '/api/v1/notifications/stream';
    const refresh = this.forceTokenRefresh;
    this.forceTokenRefresh = false;
    const headersMap = await firstValueFrom(buildAuthHeaders$(this.auth, refresh));
    if (!headersMap.Authorization) {
      this.forceTokenRefresh = true;
      throw new Error('Missing access token for notification stream');
    }

    const headers: Record<string, string> = {
      Accept: 'text/event-stream',
      Authorization: headersMap.Authorization,
      ...(this.lastEventId ? { 'Last-Event-ID': this.lastEventId } : {}),
    };

    const response = await fetch(streamUrl, {
      method: 'GET',
      headers,
      cache: 'no-store',
      signal,
    });
    if (!response.ok || !response.body) {
      if (response.status === 401 || response.status === 403) {
        this.forceTokenRefresh = true;
      } else if (response.status === 429) {
        this.retryAfterOverrideMs = parseRetryAfterMs(response.headers?.get?.('Retry-After') ?? null);
      }
      throw new Error(`Notification SSE stream returned ${response.status}`);
    }

    const reconnecting = this.hasOpenedOnce || this.sawSiblingActivity;
    this.hasOpenedOnce = true;
    this.streamConnected = true;
    this.retryAttempt = 0;
    this.retryAfterOverrideMs = null;
    if (reconnecting) {
      handlers.onReconnect?.();
    } else {
      handlers.onOpen?.();
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (!signal.aborted) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        const parsed = parseSseFrames(buffer);
        buffer = parsed.remainder;

        for (const frame of parsed.events) {
          if (frame.id) {
            this.lastEventId = frame.id;
          }
          try {
            const payload = JSON.parse(frame.data) as NotificationDto;
            if (payload && typeof payload.id === 'string') {
              handlers.onNotification(payload, false);
              this.broadcast({
                type: 'NEW_NOTIFICATION',
                item: payload,
                ...(frame.id ? { eventId: frame.id } : {}),
              });
            }
          } catch {
            // Ignore non-JSON frames.
          }
        }
      }
    } finally {
      reader.releaseLock();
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
