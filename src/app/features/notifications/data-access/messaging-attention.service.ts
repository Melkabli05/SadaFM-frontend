import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { OverlayContainer } from '@angular/cdk/overlay';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  PLATFORM_ID,
  Service,
  signal,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  firstValueFrom,
  fromEvent,
  retry,
  takeUntil,
  tap,
  throwError,
  timeout,
  TimeoutError,
  timer,
} from 'rxjs';
import { Router } from '@angular/router';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import {
  PreferencesStore,
  type UserPreferences,
} from '../../../core/preferences/preferences.store';
import { ChatsAvailability } from '../../../core/services/chats-availability';
import { PrivateChatAttention } from '../../../core/services/private-chat-attention';
import { ChatsApi } from '../../chats/data-access/chats.api';
import type { MessagingNoticeDto } from '../models/notification.model';
import { ChatSocketService, type UnreadSummary } from '../../chats/data-access/chat-socket.service';

export interface MessagingContext {
  readonly surface: 'CHAT' | 'INBOX' | 'OTHER';
  readonly conversationId?: string;
  readonly voice: 'NONE' | 'LISTENING' | 'SPEAKING';
}

export interface MessagingPreview {
  readonly senderName: string;
  readonly senderAvatarUrl: string | null;
  readonly text: string | null;
  readonly durationMs?: number | null;
}

interface Banner {
  readonly account: string;
  readonly notice: MessagingNoticeDto;
  readonly count: number;
  readonly grouped: boolean;
  readonly preview?: MessagingPreview;
}
type MessagingPreferences = UserPreferences['notifications'] & {
  readonly privateMessages?: boolean;
  readonly messageRequests?: boolean;
  readonly messagePreviews?: boolean;
  readonly messageSounds?: boolean;
};

const UUID = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const HEARTBEAT_MS = 12_000;
const SUMMARY_COALESCE_MS = 200;
const SUMMARY_RETRY_DELAYS_MS = [1_000, 3_000] as const;
const GROUP_WINDOW_MS = 650;
const BANNER_DURATION_MS = 10_000;
const SOUND_INTERVAL_MS = 8_000;

function count(value: number | undefined): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0;
}

export function acceptsMessagingNotice(
  context: MessagingContext,
  foreground: boolean,
  notice: Pick<MessagingNoticeDto, 'conversationId' | 'kind'>,
  preferences?: MessagingPreferences,
): boolean {
  return (
    foreground &&
    context.surface !== 'INBOX' &&
    context.voice !== 'SPEAKING' &&
    context.conversationId !== notice.conversationId &&
    (notice.kind === 'REQUEST' ? preferences?.messageRequests : preferences?.privateMessages) !==
      false
  );
}

@Service()
export class MessagingAttentionService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly http = inject(HttpClient);
  private readonly chatsApi = inject(ChatsApi);
  private readonly router = inject(Router);
  private readonly privateChat = inject(PrivateChatAttention);
  private readonly overlay = inject(OverlayContainer);
  private readonly overlayBusy = signal(false);
  private readonly endpoint = `${inject(API_BASE_URL)}/v1/conversations`;
  private readonly availability = inject(ChatsAvailability);
  private readonly stream = inject(ChatSocketService);
  private readonly preferences = inject(PreferencesStore);
  private readonly scope = signal<MessagingContext | null>(null);
  private readonly foreground = signal(false);
  private readonly account = computed(() => (this.scope() ? this.availability.accountId() : null));
  private readonly summaryRevision = signal(0);
  private readonly liveSummary = computed(() => {
    const state = this.stream.unreadSummary();
    return this.stream.streamHealthy() && state?.account === this.account() ? state.summary : null;
  });
  // A refresh failure is not an authoritative empty inbox. Retain the last
  // server counts within this account only, independently of resource status.
  private readonly totals = linkedSignal<string | null, UnreadSummary | null>({
    source: this.account,
    computation: () => null,
  });
  private readonly currentTotals = computed(() => this.liveSummary() ?? this.totals());
  readonly unreadMessages = computed(() => count(this.currentTotals()?.unreadMessages));
  readonly unreadConversations = computed(() => count(this.currentTotals()?.unreadConversations));
  readonly pendingRequests = computed(() => count(this.currentTotals()?.pendingRequests));
  readonly unseenRequests = computed(() => count(this.currentTotals()?.unseenRequests));
  readonly badgeCount = computed(() => this.unreadConversations() + this.unseenRequests());
  readonly badgeLabel = computed(() => {
    const unread = this.unreadConversations();
    const requests = this.unseenRequests();
    const parts = [
      unread ? `${unread} unread ${unread === 1 ? 'conversation' : 'conversations'}` : '',
      requests ? `${requests} new ${requests === 1 ? 'request' : 'requests'}` : '',
    ].filter(Boolean);
    return parts.length ? `Chats, ${parts.join(', ')}` : 'Chats';
  });

  private readonly current = signal<Banner | null>(null);
  readonly banner = computed(() => {
    const candidate = this.current();
    if (!candidate || candidate.account !== this.account() || !this.canShow(candidate.notice))
      return null;
    const permitted = this.messagingPreferences()?.messagePreviews === true;
    return permitted ? candidate : { ...candidate, preview: undefined };
  });
  private leaseRequest?: AbortController;
  private clientId: string | undefined;
  private leaseAccount: string | null = null;
  private refreshTimer: ReturnType<typeof setTimeout> | undefined;
  private pendingRefreshAccount: string | null = null;
  private dismissTimer: ReturnType<typeof setTimeout> | undefined;
  private groupTimer: ReturnType<typeof setTimeout> | undefined;
  private pendingNotices: MessagingNoticeDto[] = [];
  private pendingAccount: string | null = null;
  private readonly announcementState = signal('');
  readonly announcement = this.announcementState.asReadonly();
  private readonly openingState = signal(false);
  readonly opening = this.openingState.asReadonly();
  private previewRequest?: AbortController;
  private readonly lifetime = new AbortController();
  private alertAudio: HTMLAudioElement | undefined;
  private lastSound = 0;
  private readonly interacting = signal(false);

  private readonly summaryResource = rxResource({
      params: () => {
        const account = this.account();
        return account && !this.liveSummary() ? { account, revision: this.summaryRevision() } : undefined;
      },
      stream: ({ params }) =>
        this.http
          .get<UnreadSummary>(`${this.endpoint}/unread-summary`, {
            transferCache: false,
            cache: 'no-store',
          })
          .pipe(
            timeout({ first: 8_000 }),
            retry({
              count: SUMMARY_RETRY_DELAYS_MS.length,
              delay: (error: unknown, attempt) => {
                const retryable =
                  error instanceof TimeoutError ||
                  (error instanceof HttpErrorResponse &&
                    (error.status === 0 ||
                      error.status === 408 ||
                      (error.status >= 500 && error.status < 600)));
                return retryable
                  ? timer(SUMMARY_RETRY_DELAYS_MS[attempt - 1] ?? SUMMARY_RETRY_DELAYS_MS[1])
                  : throwError(() => error);
              },
            }),
            tap((summary) => {
              if (params.account === this.account() && params.revision === this.summaryRevision() && !this.liveSummary())
                this.totals.set(summary);
            }),
          ),
  });

  constructor() {
    const window = this.browser ? this.document.defaultView : null;
    if (!window) return;
    this.clientId = globalThis.crypto?.randomUUID?.();
    const overlayContainer = this.overlay.getContainerElement();
    const updateOverlay = () =>
      this.overlayBusy.set(
        !!overlayContainer.querySelector(
          'mat-dialog-container, mat-bottom-sheet-container, [role="dialog"]',
        ),
      );
    const modalObserver = new MutationObserver(updateOverlay);
    modalObserver.observe(overlayContainer, { childList: true, subtree: true });
    updateOverlay();
    this.destroyRef.onDestroy(() => modalObserver.disconnect());

    const syncForeground = () => {
      const wasForeground = this.foreground();
      const foreground = this.isForeground();
      this.foreground.set(foreground);
      // A healthy socket already delivers revision changes and detects missed hints via PING.
      // Only use foreground REST recovery when realtime is unavailable.
      if (foreground && !wasForeground && !this.stream.streamHealthy()) this.invalidateUnread();
    };
    syncForeground();
    const lifecycle = new AbortController();
    for (const event of ['focus', 'blur', 'online', 'pageshow'])
      window.addEventListener(event, syncForeground, { signal: lifecycle.signal });
    this.document.addEventListener('visibilitychange', syncForeground, { signal: lifecycle.signal });
    window.addEventListener('pagehide', () => {
        this.foreground.set(false);
        this.dismiss();
        const context = this.scope();
        const account = this.leaseAccount;
        const clientId = this.clientId;
        this.leaseAccount = null;
        if (context && account && clientId)
          this.renewLease(account, clientId, context, false);
    }, { signal: lifecycle.signal });
    this.destroyRef.onDestroy(() => {
      lifecycle.abort();
      this.lifetime.abort();
      this.leaseRequest?.abort();
    });

    this.destroyRef.onDestroy(this.stream.onNotice((notice) => this.receive(notice)));
    let previousAccount: string | null = null;
    let previousRevision = 0;
    let wasHealthy = false;
    let hadLiveSummary = false;
    effect(() => {
      const account = this.account();
      const revision = this.stream.messagingRefresh();
      const healthy = this.stream.streamHealthy();
      const summary = this.liveSummary();
      const loading = this.summaryResource.isLoading();
      const changed = revision !== previousRevision || (healthy && !wasHealthy);
      untracked(() => {
        if (account !== previousAccount) {
          this.pendingRefreshAccount = null;
          clearTimeout(this.refreshTimer);
          this.refreshTimer = undefined;
        }
        if (summary) {
          this.totals.set(summary);
          this.pendingRefreshAccount = null;
          clearTimeout(this.refreshTimer);
          this.refreshTimer = undefined;
        } else if (changed && account && account === previousAccount && !hadLiveSummary) {
          this.invalidateUnread();
        }
        if (!loading && account && this.pendingRefreshAccount === account) {
          this.pendingRefreshAccount = null;
          this.invalidateUnread();
        }
      });
      // A transition from live state to REST already activates the resource.
      hadLiveSummary = summary !== null;
      previousRevision = revision;
      wasHealthy = healthy;
      previousAccount = account;
    });
    this.destroyRef.onDestroy(this.stream.onRevision(event => {
      if (event.account === this.account() && (!event.live || event.invalidateHistory || !event.conversationId))
        this.revalidateBanner();
    }));
    effect((onCleanup) => {
      const account = this.account();
      const context = this.scope();
      const foreground = this.foreground() && this.stream.streamHealthy();
      const clientId = this.clientId;
      if (!account || !context || !clientId) {
        this.leaseAccount = null;
        return;
      }
      if (!foreground && this.leaseAccount !== account) return;
      const renew = () => this.renewLease(account, clientId, context, foreground);
      this.leaseAccount = foreground ? account : null;
      renew();
      if (foreground) {
        const timer = setInterval(renew, HEARTBEAT_MS);
        onCleanup(() => clearInterval(timer));
      }
    });
    effect(() => {
      const candidate = this.current();
      if (
        !this.foreground() ||
        this.privateChat.busy() ||
        this.overlayBusy() ||
        this.scope()?.voice === 'SPEAKING'
      ) {
        this.clearPendingNotices();
      }
      if (candidate && !this.banner()) untracked(() => this.dismiss());
      else if (candidate && this.messagingPreferences()?.messagePreviews !== true) {
        this.previewRequest?.abort();
        if (candidate.preview) this.current.set({ ...candidate, preview: undefined });
      }
      if (
        this.scope()?.voice !== 'NONE' ||
        this.privateChat.busy() ||
        this.overlayBusy() ||
        !this.foreground() ||
        !this.account() ||
        this.messagingPreferences()?.messageSounds !== true
      ) {
        this.alertAudio?.pause();
      }
    });
    this.destroyRef.onDestroy(() => {
      clearTimeout(this.refreshTimer);
      this.dismiss();
    });
  }

  private renewLease(account: string, clientId: string, context: MessagingContext, foreground: boolean): void {
    this.leaseRequest?.abort();
    if (account !== this.availability.accountId()) return;
    const request = new AbortController();
    this.leaseRequest = request;
    this.stream.command<void>({
      operation: 'ACTIVITY', activity: { clientId, ...context, foreground },
    }, () => {
      if (this.leaseRequest === request) this.leaseRequest = undefined;
    }, request.signal);
  }

  updateContext(context: MessagingContext | null): void {
    this.scope.set(context);
  }

  invalidateUnread(): void {
    const account = this.account();
    if (!account || this.liveSummary() || this.refreshTimer !== undefined) return;
    if (this.summaryResource.isLoading()) {
      // Do not abort a signed request just to start the same read again.
      // Keep one trailing invalidation to recover changes after it began.
      this.pendingRefreshAccount = account;
      return;
    }
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = undefined;
      if (account !== this.account() || this.liveSummary()) return;
      if (this.summaryResource.isLoading()) {
        this.pendingRefreshAccount = account;
      } else {
        this.summaryRevision.update(value => value + 1);
      }
    }, SUMMARY_COALESCE_MS);
  }

  setInteracting(value: boolean): void {
    this.interacting.set(value);
    this.scheduleDismiss();
  }

  dismiss(): void {
    clearTimeout(this.dismissTimer);
    this.previewRequest?.abort();
    this.current.set(null);
    this.clearPendingNotices();
    this.announcementState.set('');
    this.interacting.set(false);
    this.alertAudio?.pause();
  }

  private isForeground(): boolean {
    return this.document.visibilityState === 'visible' && this.document.hasFocus();
  }

  private messagingPreferences(): MessagingPreferences | undefined {
    return this.preferences.preferences()?.notifications;
  }

  private canShow(notice: MessagingNoticeDto): boolean {
    const context = this.scope();
    return (
      !!context &&
      !this.privateChat.busy() &&
      !this.overlayBusy() &&
      acceptsMessagingNotice(context, this.foreground(), notice, this.messagingPreferences())
    );
  }

  private receive(notice: MessagingNoticeDto): void {
    const account = this.account();
    if (
      !account ||
      !this.isForeground() ||
      !this.canShow(notice) ||
      !UUID.test(notice.conversationId)
    )
      return;
    this.invalidateUnread();
    if (this.pendingAccount !== account) this.clearPendingNotices();
    this.pendingAccount = account;
    if (
      this.current()?.notice.id === notice.id ||
      this.pendingNotices.some((item) => item.id === notice.id)
    )
      return;
    this.pendingNotices = [...this.pendingNotices.slice(-63), notice];
    if (this.groupTimer === undefined) {
      this.groupTimer = setTimeout(() => this.presentPendingNotices(account), GROUP_WINDOW_MS);
    }
  }

  private clearPendingNotices(): void {
    clearTimeout(this.groupTimer);
    this.groupTimer = undefined;
    this.pendingNotices = [];
    this.pendingAccount = null;
  }

  private presentPendingNotices(account: string): void {
    const notices = this.pendingNotices.filter((item) => this.canShow(item));
    this.clearPendingNotices();
    const notice = notices.at(-1);
    if (!notice || account !== this.account() || !this.isForeground()) return;
    const previous = this.banner();
    this.previewRequest?.abort();
    const grouped =
      !!previous?.grouped ||
      [...(previous ? [previous.notice] : []), ...notices].some(
        (item) => item.conversationId !== notice.conversationId || item.kind !== notice.kind,
      );
    const next: Banner = {
      account,
      notice,
      grouped,
      count: (previous?.count ?? 0) + notices.length,
    };
    this.current.set(next);
    if (!previous) {
      this.announcementState.set(
        next.count > 1
          ? `${next.count} new chat updates`
          : notice.kind === 'REQUEST'
            ? 'New message request'
            : 'New private message',
      );
    }
    this.scheduleDismiss();

    const preferences = this.messagingPreferences();
    if (
      !grouped &&
      notice.previewAllowed &&
      preferences?.messagePreviews === true &&
      UUID.test(notice.messageId)
    ) {
      const request = new AbortController();
      this.previewRequest = request;
      void firstValueFrom(this.http
        .get<MessagingPreview>(
          `${this.endpoint}/${notice.conversationId}/notification-preview/${notice.messageId}`,
          { transferCache: false, cache: 'no-store' },
        )
        .pipe(takeUntil(fromEvent(request.signal, 'abort'))))
        .then((preview) => {
          if (
            request.signal.aborted || this.current() !== next ||
            this.account() !== account ||
            !this.isForeground() ||
            !this.canShow(notice) ||
            this.messagingPreferences()?.messagePreviews !== true
          )
            return;
          this.current.set({ ...next, preview });
        }).catch(() => undefined);
    }
    if (notice.soundAllowed && preferences?.messageSounds && this.scope()?.voice === 'NONE') {
      this.playSound();
    }
  }

  async activate(): Promise<void> {
    const item = this.banner();
    if (!item || this.opening()) return;
    const priorUrl = this.router.url;
    if (item.grouped) {
      this.dismiss();
      await this.router.navigate(['/chats']);
      return;
    }
    this.openingState.set(true);
    try {
      const detail = await this.chatsApi.details(item.notice.conversationId, { timeoutMs: 8000, signal: this.lifetime.signal });
      if (
        item.account !== this.account() ||
        this.router.url !== priorUrl ||
        !this.isForeground() ||
        this.current()?.notice.id !== item.notice.id
      )
        return;
      this.dismiss();
      if (detail.conversationId !== item.notice.conversationId) return;
      if (detail.status === 'ACTIVE') {
        await this.router.navigate(['/chats', detail.conversationId]);
      } else if (detail.status === 'PENDING' && item.notice.kind === 'REQUEST') {
        await this.router.navigate(['/chats', detail.conversationId], {
          queryParams: { view: 'requests' },
        });
      }
    } catch (error) {
      if (
        this.current()?.notice.id === item.notice.id &&
        item.account === this.account() &&
        this.isTerminal(error)
      ) {
        this.dismiss();
      }
    } finally {
      this.openingState.set(false);
    }
  }

  private revalidateBanner(): void {
    const item = this.banner();
    if (!item || item.grouped || this.opening()) return;
    void this.chatsApi.details(item.notice.conversationId, { timeoutMs: 8000, signal: this.lifetime.signal })
      .then((detail) => {
          if (this.current()?.notice.id !== item.notice.id || item.account !== this.account())
            return;
          const active = this.current();
          if (detail.status === 'ACTIVE' && active?.notice.kind === 'REQUEST') {
            this.current.set({ ...active, notice: { ...active.notice, kind: 'MESSAGE' } });
          } else if (detail.status !== 'ACTIVE' && detail.status !== 'PENDING') this.dismiss();
      }).catch((error) => {
          if (
            this.current()?.notice.id === item.notice.id &&
            item.account === this.account() &&
            this.isTerminal(error)
          ) {
            this.dismiss();
          }
      });
  }

  private isTerminal(error: unknown): boolean {
    const status = (error as { readonly status?: number } | null)?.status;
    return status === 403 || status === 404 || status === 410;
  }

  private scheduleDismiss(): void {
    clearTimeout(this.dismissTimer);
    if (!this.current() || this.interacting()) return;
    this.dismissTimer = setTimeout(() => this.dismiss(), BANNER_DURATION_MS);
  }

  private playSound(): void {
    const now = Date.now();
    if (now - this.lastSound < SOUND_INTERVAL_MS) return;
    this.lastSound = now;
    // A blocked autoplay is silent, never queued into the next route or audio session.
    this.alertAudio ??= this.document.createElement('audio');
    this.alertAudio.src = '/assets/audio/answer-submit.mp3';
    this.alertAudio.volume = 0.25;
    void this.alertAudio.play().catch(() => undefined);
  }
}
