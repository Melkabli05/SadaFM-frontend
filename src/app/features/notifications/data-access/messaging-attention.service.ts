import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { OverlayContainer } from '@angular/cdk/overlay';
import {
  computed,
  DestroyRef,
  effect,
  inject,
  PLATFORM_ID,
  Service,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { ChatsAvailability } from '../../../core/services/chats-availability';
import { PreferencesStore } from '../../../core/preferences/preferences.store';
import { PrivateChatAttention } from '../../../core/services/private-chat-attention';
import { DmApi } from '../../dm/data-access/dm.api';
import { DmSseBridgeService } from '../../dm/data-access/dm-sse-bridge.service';
import { DmStore } from '../../dm/store/dm.store';
import { dmRequest, isDmStreamEvent } from '../../dm/utils/dm.utils';
import { NotificationStreamService } from './notification-stream.service';

export interface MessagingContext {
  readonly surface: 'CHAT' | 'INBOX' | 'ROOM' | 'OTHER';
  readonly conversationId?: string;
  readonly voice: 'NONE' | 'LISTENING' | 'SPEAKING';
}
interface MessagingPreferences {
  readonly privateMessages?: boolean;
}
interface Notice {
  readonly id: string;
  readonly conversationId: string;
  readonly kind: 'MESSAGE' | 'REQUEST' | 'ROOM_INVITE';
}
interface Banner {
  readonly account: string;
  readonly notice: Notice;
  readonly count: number;
  readonly grouped: boolean;
}

export function acceptsMessagingNotice(
  context: MessagingContext,
  foreground: boolean,
  notice: Pick<Notice, 'conversationId' | 'kind'>,
  preferences?: MessagingPreferences,
): boolean {
  return (
    foreground &&
    context.surface !== 'INBOX' &&
    context.surface !== 'ROOM' &&
    notice.kind !== 'REQUEST' &&
    context.voice !== 'SPEAKING' &&
    context.conversationId !== notice.conversationId &&
    preferences?.privateMessages !== false
  );
}

@Service()
export class MessagingAttentionService {
  private readonly document = inject(DOCUMENT);
  private readonly destroy = inject(DestroyRef);
  private readonly dm = inject(DmStore);
  private readonly api = inject(DmApi);
  private readonly router = inject(Router);
  private readonly availability = inject(ChatsAvailability);
  private readonly preferences = inject(PreferencesStore);
  private readonly privateChat = inject(PrivateChatAttention);
  private readonly context = signal<MessagingContext | null>(null);
  private readonly foreground = signal(false);
  private readonly modal = signal(false);
  private readonly current = signal<Banner | null>(null);
  private readonly interacting = signal(false);
  private readonly openingState = signal(false);
  private readonly account = computed(() => this.availability.accountId());
  private readonly lifetime = new AbortController();
  private dismissTimer?: ReturnType<typeof setTimeout>;

  readonly opening = this.openingState.asReadonly();
  readonly badgeCount = computed(() =>
    this.account() && this.account() === this.dm.currentUserId()
      ? this.dm.unreadConversations()
      : 0,
  );
  readonly badgeLabel = computed(() => {
    const count = this.badgeCount();
    return count ? `Chats, ${count} unread conversation${count === 1 ? '' : 's'}` : 'Chats';
  });
  readonly banner = computed(() => {
    const item = this.current();
    return item?.account === this.account() && this.canShow(item.notice) ? item : null;
  });

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    const window = this.document.defaultView;
    if (!window) return;
    inject(DmSseBridgeService); // Shares the signed-in notification stream; never starts a socket.
    this.destroy.onDestroy(
      inject(NotificationStreamService).subscribeDm({
        event: (account, payload) => {
          if (!isDmStreamEvent(payload) || account !== this.account()) return;
          if (
            payload.type === 'DM_MESSAGE_CREATED' &&
            payload.message &&
            payload.actorId !== account &&
            payload.muted === false &&
            payload.archived !== true &&
            typeof payload.request === 'boolean'
          ) {
            this.receive(account, {
              id: payload.message.id,
              conversationId: payload.conversationId,
              kind: payload.request
                ? 'REQUEST'
                : payload.message.kind === 'ROOM_INVITE'
                  ? 'ROOM_INVITE'
                  : 'MESSAGE',
            });
          } else if (
            payload.type === 'DM_MESSAGE_DELETED' &&
            payload.targetMessageId === this.current()?.notice.id
          ) {
            this.dismiss();
          }
        },
        refresh: () => undefined, // DmSseBridgeService already handles invalidations and reconnect.
      }),
    );
    const syncForeground = () => {
      this.foreground.set(this.document.visibilityState === 'visible' && this.document.hasFocus());
    };
    syncForeground();
    const opts = { signal: this.lifetime.signal };
    for (const type of ['focus', 'blur', 'pageshow'])
      window.addEventListener(type, syncForeground, opts);
    this.document.addEventListener('visibilitychange', syncForeground, opts);
    window.addEventListener(
      'pagehide',
      () => {
        this.foreground.set(false);
        this.dismiss();
      },
      opts,
    );
    const overlays = inject(OverlayContainer).getContainerElement();
    const syncModal = () =>
      this.modal.set(
        !!overlays.querySelector('mat-dialog-container, mat-bottom-sheet-container, [role=dialog]'),
      );
    const observer = new MutationObserver(syncModal);
    observer.observe(overlays, { childList: true, subtree: true });
    syncModal();
    effect(() => {
      const account = this.account();
      untracked(() => this.dm.setCurrentUser(account));
    });
    effect(() => {
      if (this.current() && !this.banner()) untracked(() => this.dismiss());
    });
    this.destroy.onDestroy(() => {
      this.lifetime.abort();
      observer.disconnect();
      this.dismiss();
    });
  }

  updateContext(context: MessagingContext | null): void {
    this.context.set(context);
  }

  private canShow(notice: Notice): boolean {
    const context = this.context();
    return (
      !!context &&
      !this.privateChat.busy() &&
      !this.modal() &&
      acceptsMessagingNotice(
        context,
        this.foreground(),
        notice,
        this.preferences.preferences()?.notifications,
      )
    );
  }

  private receive(account: string, notice: Notice): void {
    if (!this.canShow(notice)) return;
    const previous = this.banner();
    if (previous?.notice.id === notice.id) return;
    this.current.set({
      account,
      notice,
      count: (previous?.count ?? 0) + 1,
      grouped:
        !!previous &&
        (previous.grouped || previous.notice.conversationId !== notice.conversationId),
    });
    this.scheduleDismiss();
  }

  setInteracting(value: boolean): void {
    this.interacting.set(value);
    this.scheduleDismiss();
  }

  dismiss(): void {
    clearTimeout(this.dismissTimer);
    this.current.set(null);
    this.interacting.set(false);
  }

  private scheduleDismiss(): void {
    clearTimeout(this.dismissTimer);
    if (this.current() && !this.interacting())
      this.dismissTimer = setTimeout(() => this.dismiss(), 10_000);
  }

  async activate(): Promise<void> {
    const item = this.banner();
    if (!item || this.opening()) return;
    if (item.grouped) {
      this.dismiss();
      await this.router.navigate(['/chats']);
      return;
    }
    this.openingState.set(true);
    const url = this.router.url;
    try {
      const summary = await dmRequest(
        this.api.summary(item.notice.conversationId),
        this.lifetime.signal,
      );
      if (
        this.banner()?.notice.id !== item.notice.id ||
        item.account !== this.account() ||
        url !== this.router.url ||
        summary.id !== item.notice.conversationId
      )
        return;
      this.dismiss();
      if (summary.state === 'ACTIVE') await this.router.navigate(['/chats', summary.id]);
      else if (summary.state === 'PENDING_REQUEST' && summary.incomingRequest) {
        await this.router.navigate(['/chats', summary.id], { queryParams: { view: 'requests' } });
      }
    } catch {
      if (this.current()?.notice.id === item.notice.id) this.dismiss();
    } finally {
      this.openingState.set(false);
    }
  }
}
