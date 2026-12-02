import { isPlatformBrowser } from '@angular/common';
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
import { Router } from '@angular/router';
import { IdentityStore } from '../../../core/auth/identity';
import { errorMessage } from '../../../core/http/http-error.interceptor';
import { ToastNotifier } from '../../../core/services/toast-notifier';
import { NotificationStreamService } from '../data-access/notification-stream.service';
import { NOTIFICATIONS_PAGE_SIZE, NotificationsApi } from '../data-access/notifications-api';
import { PushNotificationsService } from '../data-access/push-notifications.service';
import type { NotificationDto } from '../models/notification.model';

function mergeDeduplicated(
  existing: readonly NotificationDto[],
  incoming: readonly NotificationDto[],
  prepend = false,
): readonly NotificationDto[] {
  if (incoming.length === 0) return existing;
  const seen = new Set(existing.map((item) => item.id));
  const additions = incoming.filter((item) => !seen.has(item.id));
  if (additions.length === 0) return existing;
  const merged = prepend ? [...additions, ...existing] : [...existing, ...additions];
  return merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

@Service()
export class NotificationsStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly identity = inject(IdentityStore);
  private readonly api = inject(NotificationsApi);
  private readonly stream = inject(NotificationStreamService);
  private readonly push = inject(PushNotificationsService);
  private readonly toast = inject(ToastNotifier, { optional: true });
  private readonly router = inject(Router);

  private readonly enabled = computed(
    () => isPlatformBrowser(this.platformId) && this.identity.hasProfile(),
  );

  private readonly unreadResource = this.api.unreadCountResource(() => this.enabled());
  private readonly inboxResource = this.api.inboxResource(() => this.enabled());

  private readonly unreadState = linkedSignal<number | undefined, number>({
    source: () => (this.unreadResource.hasValue() ? this.unreadResource.value().count : undefined),
    computation: (fetched, previous) => {
      if (!this.enabled()) return 0;
      return fetched !== undefined ? Math.max(0, fetched) : (previous?.value ?? 0);
    },
  });

  private readonly itemsState = linkedSignal<
    readonly NotificationDto[] | undefined,
    readonly NotificationDto[]
  >({
    source: () => (this.inboxResource.hasValue() ? this.inboxResource.value().content : undefined),
    computation: (fetched, previous) => {
      if (!this.enabled()) return [];
      if (fetched === undefined) return previous?.value ?? [];
      return mergeDeduplicated(fetched, previous?.value ?? [], false);
    },
  });

  private readonly loadingMoreState = signal(false);
  private readonly hasMoreState = signal(true);

  readonly unreadCount = this.unreadState.asReadonly();
  readonly items = this.itemsState.asReadonly();
  readonly loading = computed(
    () => this.inboxResource.isLoading() && this.itemsState().length === 0,
  );
  readonly loadingMore = this.loadingMoreState.asReadonly();
  readonly hasMore = computed(
    () => this.hasMoreState() && this.itemsState().length >= NOTIFICATIONS_PAGE_SIZE,
  );
  readonly error = computed<string | null>(() => {
    const err = this.inboxResource.error();
    return err ? errorMessage(err, "Couldn't load notifications. Render may be waking up.") : null;
  });

  readonly pushCapability = this.push.capability;
  readonly pushSubscribing = this.push.subscribing;
  readonly pushDismissed = this.push.dismissed ?? signal(false).asReadonly();
  readonly showPushSoftAsk = computed(() => this.enabled() && this.push.shouldShowSoftAsk());

  constructor() {
    effect((onCleanup) => {
      if (!this.enabled()) {
        return;
      }
      const stop = this.stream.start({
        onNotification: (item, fromSiblingTab) =>
          untracked(() => this.handleIncoming(item, fromSiblingTab)),
        onMarkOneRead: (id) => untracked(() => this.applyLocalMarkRead(id)),
        onMarkAllRead: () => untracked(() => this.applyLocalMarkAllRead()),
      });
      onCleanup(stop);
    });

    effect(() => {
      const count = this.enabled() ? this.unreadCount() : 0;
      this.push.syncAppBadge(count);
    });

    this.destroyRef.onDestroy(() => this.stream.stop());
  }

  refresh(): void {
    if (!this.enabled()) return;
    this.hasMoreState.set(true);
    this.unreadResource.reload();
    this.inboxResource.reload();
  }

  loadMore(): void {
    if (!this.enabled() || this.loadingMoreState() || !this.hasMore()) return;
    const current = this.itemsState();
    const last = current[current.length - 1];
    if (!last) return;

    this.loadingMoreState.set(true);
    this.api.fetchPage(last.createdAt, last.id, NOTIFICATIONS_PAGE_SIZE).subscribe({
      next: (page) => {
        this.loadingMoreState.set(false);
        this.itemsState.update((existing) => mergeDeduplicated(existing, page.content, false));
        if (page.content.length < NOTIFICATIONS_PAGE_SIZE) {
          this.hasMoreState.set(false);
        }
      },
      error: () => {
        this.loadingMoreState.set(false);
      },
    });
  }

  markRead(id: string): void {
    const target = this.itemsState().find((item) => item.id === id);
    if (target && !target.read) {
      this.applyLocalMarkRead(id);
      this.stream.broadcast({ type: 'MARK_ONE_READ', id });
    }
    this.api.markRead(id).subscribe({
      error: () => {
        // Optimistic update remains; next refresh reconciles if server failed.
      },
    });
  }

  markAllRead(): void {
    if (this.unreadState() === 0 && this.itemsState().every((item) => item.read)) {
      return;
    }
    this.applyLocalMarkAllRead();
    this.stream.broadcast({ type: 'MARK_ALL_READ' });
    this.api.markAllRead().subscribe({
      error: () => {
        this.unreadResource.reload();
      },
    });
  }

  openNotification(item: NotificationDto): void {
    this.markRead(item.id);
    if (item.type === 'NEW_FOLLOWER') {
      void this.router.navigate(['/people']);
      return;
    }
    if (item.referenceId) {
      void this.router.navigate(['/room', item.referenceId]);
      return;
    }
    void this.router.navigate(['/rooms']);
  }

  enablePushFromClick(onDone?: (ok: boolean) => void): void {
    this.push.requestAndSubscribe(onDone);
  }

  dismissPushSoftAsk(): void {
    this.push.dismissSoftAsk();
  }

  recordHighIntent(): void {
    this.push.recordHighIntent();
  }

  private handleIncoming(item: NotificationDto, fromSiblingTab: boolean): void {
    const alreadyExists = this.itemsState().some((existing) => existing.id === item.id);
    if (alreadyExists) {
      return;
    }
    this.itemsState.update((existing) => mergeDeduplicated(existing, [item], true));
    if (!item.read) {
      this.unreadState.update((count) => count + 1);
    }
    if (!fromSiblingTab) {
      this.maybeShowInAppBanner(item);
    }
  }

  private maybeShowInAppBanner(item: NotificationDto): void {
    if (!this.toast) return;
    const inRoom = /^\/room(\/|$)/.test(this.router.url);
    if (inRoom && (item.type === 'HOST_WENT_LIVE' || item.type === 'NEW_FOLLOWER')) {
      // Suppress routine alerts to silent badge updates while inside a voice room.
      return;
    }
    if (inRoom && item.type !== 'ROOM_DIRECT_INVITE' && item.type !== 'COMMENT_MENTION') {
      return;
    }
    const label = item.title || 'New notification';
    const action = item.referenceId && item.type !== 'NEW_FOLLOWER' ? 'Open' : 'View';
    this.toast.showAction(label, action, () => this.openNotification(item));
  }

  private applyLocalMarkRead(id: string): void {
    let decremented = false;
    this.itemsState.update((items) =>
      items.map((item) => {
        if (item.id === id && !item.read) {
          decremented = true;
          return { ...item, read: true };
        }
        return item;
      }),
    );
    if (decremented) {
      this.unreadState.update((count) => Math.max(0, count - 1));
    }
  }

  private applyLocalMarkAllRead(): void {
    this.itemsState.update((items) =>
      items.map((item) => (item.read ? item : { ...item, read: true })),
    );
    this.unreadState.set(0);
  }
}
