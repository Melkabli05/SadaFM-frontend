import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID, Service } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { buildAuthHeaders$, isDpopProtectedUrl } from '../../../core/auth/dpop-headers';
import type {
  NotificationBroadcastMessage,
  NotificationDto,
} from '../models/notification.model';

const LOCK_NAME = 'sadafm-notifications-sse';
const CHANNEL_NAME = 'sadafm-notifications';
const BASE_RETRY_MS = 2_000;
const MAX_RETRY_MS = 30_000;

export interface ParsedSseResult {
  readonly events: readonly { readonly id: string | null; readonly event: string | null; readonly data: string }[];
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

export interface StreamHandlers {
  readonly onNotification: (item: NotificationDto, fromSiblingTab: boolean) => void;
  readonly onMarkOneRead: (id: string) => void;
  readonly onMarkAllRead: () => void;
}

/**
 * Maintains a single authenticated `fetch()` SSE connection per browser session across tabs
 * using Web Locks (`navigator.locks`) and relays state updates to sibling tabs via `BroadcastChannel`.
 */
@Service()
export class NotificationStreamService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly auth = inject(AuthService, { optional: true });

  private activeController: AbortController | null = null;
  private channel: BroadcastChannel | null = null;
  private lastEventId: string | null = null;
  private retryAttempt = 0;
  private forceTokenRefresh = false;
  private running = false;

  start(handlers: StreamHandlers): () => void {
    if (!isPlatformBrowser(this.platformId) || this.running) {
      return () => undefined;
    }
    this.running = true;
    const sessionController = new AbortController();
    this.activeController = sessionController;

    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      this.channel = bc;
      bc.addEventListener('message', (event: MessageEvent<NotificationBroadcastMessage>) => {
        const msg = event.data;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'NEW_NOTIFICATION') {
          handlers.onNotification(msg.item, true);
        } else if (msg.type === 'MARK_ONE_READ') {
          handlers.onMarkOneRead(msg.id);
        } else if (msg.type === 'MARK_ALL_READ') {
          handlers.onMarkAllRead();
        }
      });
    }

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
    this.channel?.postMessage(message);
  }

  stop(): void {
    this.running = false;
    this.activeController?.abort();
    this.activeController = null;
    this.channel?.close();
    this.channel = null;
    this.lastEventId = null;
    this.retryAttempt = 0;
    this.forceTokenRefresh = false;
  }

  private async connectLoop(signal: AbortSignal, handlers: StreamHandlers): Promise<void> {
    while (!signal.aborted && this.running) {
      try {
        await this.openSingleConnection(signal, handlers);
      } catch {
        // Reconnect below with jittered exponential backoff.
      }
      if (signal.aborted || !this.running) {
        break;
      }
      const delayMs = computeBackoffWithJitterMs(this.retryAttempt++);
      await sleepWithSignal(delayMs, signal);
    }
  }

  private async openSingleConnection(signal: AbortSignal, handlers: StreamHandlers): Promise<void> {
    if (!this.auth) {
      return;
    }
    const streamUrl = environment.notificationsStreamUrl || '/api/v1/notifications/stream';
    const refresh = this.forceTokenRefresh;
    this.forceTokenRefresh = false;
    const headersMap = await firstValueFrom(
      buildAuthHeaders$(this.auth, streamUrl, 'GET', isDpopProtectedUrl(streamUrl), refresh),
    );
    if (!headersMap.Authorization) {
      throw new Error('Missing access token for notification stream');
    }

    const headers: Record<string, string> = {
      Accept: 'text/event-stream',
      Authorization: headersMap.Authorization,
      ...(headersMap.DPoP ? { DPoP: headersMap.DPoP } : {}),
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
      }
      throw new Error(`Notification SSE stream returned ${response.status}`);
    }

    this.retryAttempt = 0;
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
              this.broadcast({ type: 'NEW_NOTIFICATION', item: payload });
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
}

function sleepWithSignal(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}
