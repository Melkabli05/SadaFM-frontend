import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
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
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import type { NewFollowerNotice, UserSummaryResponse } from '../../../core/auth/auth.models';
import { IdentityStore } from '../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { UsersApi } from '../../../core/auth/users-api';
import { ApiError, errorMessage } from '../../../core/http/http-error.interceptor';
import { ToastNotifier } from '../../../core/services/toast-notifier';
import { GoogleAnalyticsService } from '../../../core/services/google-analytics';
import { ProfilePreviewService } from '../../../shared/services/profile-preview';
import { openHostProfileDialog } from '../../../shared/ui/host-profile-dialog/host-profile-dialog';
import { DmStore } from '../../dm/store/dm.store';
import { NotificationStreamService } from '../data-access/notification-stream.service';
import { NOTIFICATIONS_PAGE_SIZE, NotificationsApi } from '../data-access/notifications-api';
import { PushNotificationsService } from '../data-access/push-notifications.service';
import { firstValueFrom } from 'rxjs';
import type {
  NotificationDto,
  NotificationFilter,
  NotificationRoomStatus,
} from '../models/notification.model';
import {
  formatNotificationTitle,
  isRoomNotification,
  isSocialNotification,
  matchesNotificationFilter,
} from '../utils/notification.utils';

import { NotificationToast, type NotificationToastData } from '../ui/notification-toast';
import {
  canOpenNotification,
  resolveNotificationAction,
  type NotificationAction,
  type NotificationActionContext,
} from '../utils/notification-action';

const RECONCILE_MIN_GAP_MS = 10_000;
const FORCE_RECONCILE_MIN_GAP_MS = 1_500;
const PAGE_SAFETY_POLL_MS = 15_000;
const DEGRADED_PAGE_POLL_MS = 4_000;
const DEGRADED_BG_POLL_MS = 15_000;
const MIN_PEOPLE_SEARCH_LENGTH = 2;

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
  return merged.sort((a, b) => {
    const ta = Date.parse(a.createdAt);
    const tb = Date.parse(b.createdAt);
    if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) {
      return tb - ta;
    }
    if (!Number.isNaN(ta) && ta === tb) {
      // Java's Instant can carry sub-millisecond precision. Match the server cursor's
      // (created_at, id) ordering even when Date.parse collapses the timestamps.
      const fraction = (value: string) => (/\.(\d+)/.exec(value)?.[1] ?? '').padEnd(9, '0');
      return fraction(b.createdAt).localeCompare(fraction(a.createdAt)) || b.id.localeCompare(a.id);
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

function mergeIncomingNotification(
  existing: NotificationDto,
  incoming: NotificationDto,
): NotificationDto {
  const actorId = existing.actorId?.trim() || incoming.actorId?.trim() || '';
  const actorName = incoming.actorName?.trim() || existing.actorName?.trim() || null;
  const actorAvatar = incoming.actorAvatar?.trim() || existing.actorAvatar?.trim() || null;
  const referenceId = existing.referenceId?.trim() || incoming.referenceId?.trim() || null;
  const title =
    existing.title?.trim() && existing.title.trim().toLowerCase() !== 'notification'
      ? existing.title
      : incoming.title?.trim() || existing.title;
  const body = existing.body?.trim() ? existing.body : incoming.body?.trim() || existing.body;
  const read = existing.read || incoming.read;
  if (
    actorId === existing.actorId &&
    actorName === existing.actorName &&
    actorAvatar === existing.actorAvatar &&
    referenceId === existing.referenceId &&
    title === existing.title &&
    body === existing.body &&
    read === existing.read
  ) {
    return existing;
  }
  return {
    ...existing,
    actorId,
    actorName,
    actorAvatar,
    referenceId,
    title,
    body,
    read,
  };
}

function overlayItemActor(
  item: NotificationDto,
  directory: ReadonlyMap<string, UserSummaryResponse> | undefined,
): NotificationDto {
  if (!directory || !item.actorId) return item;
  const profile = directory.get(item.actorId);
  if (!profile) return item;
  const nextName = profile.displayName?.trim() || item.actorName;
  const profileAvatar = profile.avatarUrl?.trim() || null;
  const itemAvatar = item.actorAvatar?.trim() || null;
  const nextAvatar = profileAvatar ?? itemAvatar;
  if (nextName === item.actorName && nextAvatar === item.actorAvatar) {
    return item;
  }
  return {
    ...item,
    actorName: nextName,
    actorAvatar: nextAvatar,
  };
}

@Service()
export class NotificationsStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly identity = inject(IdentityStore);
  private readonly usersApi = inject(UsersApi);
  private readonly relationships = inject(SocialRelationshipStore);
  private readonly api = inject(NotificationsApi);
  private readonly stream = inject(NotificationStreamService);
  private readonly push = inject(PushNotificationsService);
  private readonly dm = inject(DmStore);
  private readonly snackbar = inject(MatSnackBar, { optional: true });
  private readonly toast = inject(ToastNotifier, { optional: true });
  private readonly dialog = inject(MatDialog, { optional: true });
  private readonly bottomSheet = inject(MatBottomSheet, { optional: true });
  private readonly profilePreviews = inject(ProfilePreviewService, {
    optional: true,
  });
  private readonly router = inject(Router);
  private readonly analytics = inject(GoogleAnalyticsService);

  private readonly enabled = computed(
    () => isPlatformBrowser(this.platformId) && this.identity.hasProfile(),
  );

  readonly accountId = computed(() => this.identity.userId?.() ?? null);

  private readonly unreadResource = this.api.unreadCountResource(() => {
    // Make a direct A → B account switch invalidate the authenticated count request.
    this.accountId();
    return this.enabled();
  });
  private readonly inboxResource = this.api.inboxResource(() => this.enabled());

  private readonly pendingReadIds = new Set<string>();
  private readonly pendingDeleteIds = new Set<string>();
  private readonly followBackPendingIds = signal<ReadonlySet<string>>(new Set());
  private readonly relationshipAttempted = new Map<string, number>();
  private readonly followerRelationshipInFlight = new Set<string>();
  /** Per-host live-alert mute (server: follows.live_notifications_muted). */
  private readonly liveMutedHostIds = signal<ReadonlySet<string>>(new Set());
  private readonly liveMuteKnownHostIds = signal<ReadonlySet<string>>(new Set());
  private readonly liveMutePendingIds = signal<ReadonlySet<string>>(new Set());
  private readonly liveMuteHydrationInFlight = new Set<string>();
  private markAllReadInFlight = false;
  private readonly markAllPendingIds = new Set<string>();
  private pendingClearFilter: NotificationFilter | null = null;

  private readonly unreadState = linkedSignal<
    { account: string | null; fetched: { count: number } | undefined },
    number
  >({
    source: () => ({
      account: this.accountId(),
      fetched: this.unreadResource.hasValue() ? this.unreadResource.value() : undefined,
    }),
    computation: ({ account, fetched }, previous) => {
      if (!this.enabled()) return 0;
      const sameAccount = previous?.source.account === account;
      if (this.pendingClearFilter === 'all' || this.pendingClearFilter === 'unread') return 0;
      if (fetched === undefined || this.markAllReadInFlight) {
        return sameAccount ? (previous?.value ?? 0) : 0;
      }
      const base = Math.max(0, fetched.count);
      if (this.pendingReadIds.size === 0 && this.pendingDeleteIds.size === 0) return base;
      const pendingInList = untracked(
        () =>
          this.itemsState().filter(
            (item) => this.pendingReadIds.has(item.id) || this.pendingDeleteIds.has(item.id),
          ).length,
      );
      return Math.max(0, base - pendingInList);
    },
  });

  private readonly itemsState = linkedSignal<
    readonly NotificationDto[] | undefined,
    readonly NotificationDto[]
  >({
    source: () => {
      if (this.inboxResource.isLoading() || !this.inboxResource.hasValue()) return undefined;
      const page = this.inboxResource.value();
      return Array.isArray(page?.content) ? page.content : [];
    },
    computation: (fetched, previous) => {
      if (!this.enabled()) return [];
      if (fetched === undefined) return previous?.value ?? [];
      let merged = mergeDeduplicated(fetched, previous?.value ?? [], false);
      if (this.pendingDeleteIds.size > 0) {
        merged = merged.filter((item) => !this.pendingDeleteIds.has(item.id));
      }
      if (this.pendingClearFilter) {
        const activeClear = this.pendingClearFilter;
        merged = merged.filter((item) => !matchesNotificationFilter(item, activeClear));
      }
      if (this.markAllPendingIds.size > 0 || this.pendingReadIds.size > 0) {
        return merged.map((item) =>
          !item.read && (this.pendingReadIds.has(item.id) || this.markAllPendingIds.has(item.id))
            ? { ...item, read: true }
            : item,
        );
      }
      return merged;
    },
  });

  private readonly filterState = signal<NotificationFilter>('all');
  private readonly clearingState = signal(false);
  private readonly loadingMoreState = signal(false);
  private readonly hasMoreState = signal(true);
  private readonly liveRoomIdsState = signal<ReadonlySet<string>>(new Set());
  private readonly closedRoomIdsState = signal<ReadonlySet<string>>(new Set());
  private readonly navigationPendingRoom = signal<string | null>(null);
  private readonly joiningRoomId = signal<string | null>(null);
  private readonly deniedRoomId = signal<string | null>(null);
  private readonly relationshipRetry = signal(0);
  private readonly inaccessibleActors = signal<ReadonlySet<string>>(new Set());
  private readonly activeRoomIdState = signal<string | null>(null);
  private readonly notificationsPageActiveState = signal(false);
  private readonly pageVisibleState = signal(
    isPlatformBrowser(this.platformId) ? this.document.visibilityState !== 'hidden' : true,
  );
  private readonly attemptedAvatarLookupIds = new Set<string>();
  private readonly seenFollowerIds = new Set<string>();
  private hydratedInboxOnce = false;
  private lastReconcileMs = 0;

  /**
   * Unread count for display (nav badges, filter chip, app badge).
   * While a reload is in flight — or the profile is still rehydrating
   * after sign-in, which briefly disables the resources and zeroes
   * `unreadState` — keep showing the last known count instead of
   * flickering to 0 / hiding the badge. A genuine drop to 0 is applied
   * as soon as loading settles; signing out (not authenticated, not
   * loading) clears it immediately.
   */
  readonly unreadCount = linkedSignal<
    { readonly count: number; readonly settling: boolean },
    number
  >({
    source: () => ({
      count: this.unreadState(),
      settling: !this.enabled() && (this.identity.isAuthenticated?.() ?? false),
    }),
    computation: ({ count, settling }, previous) =>
      settling && count === 0 ? (previous?.value ?? 0) : count,
  }).asReadonly();
  readonly filter = this.filterState.asReadonly();

  readonly items = computed<readonly NotificationDto[]>(() => {
    const directory = this.identity.userDirectory?.();
    const raw = this.itemsState();
    if (!directory || directory.size === 0) return raw;
    let changed = false;
    const next = raw.map((item) => {
      const updated = overlayItemActor(item, directory);
      if (updated !== item) changed = true;
      return updated;
    });
    return changed ? next : raw;
  });

  readonly filteredItems = computed(() => {
    const active = this.filterState();
    const all = this.items();
    return active === 'all' ? all : all.filter((item) => matchesNotificationFilter(item, active));
  });

  readonly filterCounts = computed(() => {
    const all = this.items();
    let unread = 0;
    let live = 0;
    let social = 0;
    for (const item of all) {
      if (!item.read) unread++;
      if (isRoomNotification(item.type)) live++;
      if (isSocialNotification(item.type)) social++;
    }
    return {
      all: all.length,
      unread: Math.max(unread, this.unreadCount()),
      live,
      social,
    };
  });

  readonly unreadFollowerNotifications = computed<readonly NotificationDto[]>(() =>
    this.items().filter((item) => item.type === 'NEW_FOLLOWER' && !item.read),
  );

  readonly loading = computed(
    () => this.inboxResource.isLoading() && this.itemsState().length === 0,
  );
  readonly clearing = this.clearingState.asReadonly();
  readonly refreshing = computed(
    () => this.inboxResource.isLoading() && this.itemsState().length > 0,
  );
  readonly loadingMore = this.loadingMoreState.asReadonly();
  readonly hasMore = computed(
    () => this.hasMoreState() && this.itemsState().length >= NOTIFICATIONS_PAGE_SIZE,
  );
  readonly error = computed<string | null>(() => {
    const err = this.inboxResource.error();
    return err ? errorMessage(err, "Couldn't load notifications right now.") : null;
  });

  readonly pushCapability = this.push.capability;
  readonly pushSubscribing = this.push.subscribing;
  readonly pushSubscribed = this.push.isSubscribed ?? signal(false).asReadonly();
  readonly pushDismissed = this.push.dismissed ?? signal(false).asReadonly();
  readonly showPushSoftAsk = computed(() => this.enabled() && this.push.shouldShowSoftAsk());
  readonly showInboxPushBanner = computed(() => {
    if (!this.enabled() || this.pushDismissed()) {
      return false;
    }
    const cap = this.pushCapability();
    return cap === 'promptable' || cap === 'ios-browser-tab';
  });

  constructor() {
    effect((onCleanup) => {
      if (!this.enabled()) {
        const signedOut = this.identity.isLoading?.() === false &&
          this.identity.isAuthenticated?.() === false;
        untracked(() => {
          this.resetEphemeralState();
          if (signedOut) this.push.setMessagingPushAccount?.(null);
        });
        return;
      }
      const accountId = this.identity.userId?.() ?? null;
      untracked(() => {
        void this.push.syncIfGranted?.(true, accountId);
      });
      const stop = this.stream.start({
        onNotification: (item, fromSiblingTab) =>
          untracked(() => this.handleIncoming(item, fromSiblingTab)),
        onRelationshipChanged: (rel) =>
          untracked(() => {
            this.relationships.applyRemote(rel.userId, {
              following: rel.following,
              followsMe: rel.followsMe,
            });
            if (this.inaccessibleActors().has(rel.userId)) {
              this.inaccessibleActors.update((known) => {
                const next = new Set(known);
                next.delete(rel.userId);
                return next;
              });
            }
          }),
        onLiveMuteChanged: (actorId, muted) =>
          untracked(() => this.rememberLiveMute(actorId, muted)),
        onMarkOneRead: (id) => untracked(() => this.applyLocalMarkRead(id)),
        onRollbackOneRead: (id) => untracked(() => this.applyLocalMarkUnread(id)),
        onMarkAllRead: () => untracked(() => this.applyLocalMarkAllRead()),
        onDeleteOne: (id) => untracked(() => this.applyLocalDeleteOne(id)),
        onClearFilter: (filter) => untracked(() => this.applyLocalClearFilter(filter)),
        onSyncInbox: () =>
          untracked(() => {
            if (!this.enabled()) return;
            this.unreadResource.reload();
            this.inboxResource.reload();
          }),
        onOpen: () =>
          untracked(() => {
            if (this.inboxResource.hasValue()) {
              this.reconcileOnResume(true);
            }
          }),
        onReconnect: () =>
          untracked(() => {
            this.inaccessibleActors.set(new Set());
            this.relationshipRetry.update((value) => value + 1);
            this.reconcileOnResume(true);
          }),
      }, accountId ?? undefined, () => !accountId || this.identity.userId?.() === accountId);
      onCleanup(stop);
    });

    if (isPlatformBrowser(this.platformId)) {
      const onVisibilityChange = (): void => {
        this.pageVisibleState.set(this.document.visibilityState !== 'hidden');
      };
      this.document.addEventListener('visibilitychange', onVisibilityChange);
      this.destroyRef.onDestroy(() =>
        this.document.removeEventListener('visibilitychange', onVisibilityChange),
      );
    }

    effect((onCleanup) => {
      if (!this.enabled() || !this.pageVisibleState()) {
        return;
      }
      const onPage = this.notificationsPageActiveState();
      const streamHealthy = this.stream.streamHealthy ? this.stream.streamHealthy() : true;
      const intervalMs = onPage
        ? streamHealthy
          ? PAGE_SAFETY_POLL_MS
          : DEGRADED_PAGE_POLL_MS
        : streamHealthy
          ? 0
          : DEGRADED_BG_POLL_MS;
      if (intervalMs <= 0) {
        return;
      }
      const timer = setInterval(() => {
        untracked(() => this.reconcileOnResume(true, true));
      }, intervalMs);
      onCleanup(() => clearInterval(timer));
    });

    effect(() => {
      const account = this.accountId();
      const alerts = this.enabled() && account ? this.unreadState() : 0;
      const chats =
        this.enabled() && account && account === this.dm.currentUserId()
          ? this.dm.unreadConversations()
          : 0;
      this.push.syncAppBadge(alerts + chats);
    });

    // Automatically clear unread alerts for the room the user is currently inside.
    effect(() => {
      const enabled = this.enabled();
      const activeRoomId = this.activeRoomIdState();
      const items = this.itemsState();
      if (!enabled || !activeRoomId) return;
      const unreadInActiveRoom = items.filter(
        (item) => !item.read && item.type !== 'NEW_FOLLOWER' && item.referenceId === activeRoomId,
      );
      if (unreadInActiveRoom.length === 0) return;
      untracked(() => {
        for (const item of unreadInActiveRoom) {
          this.markRead(item.id);
        }
      });
    });

    // Tapping an OS push notification marks that notification read and avoids dead room pages.
    effect(() => {
      const clicked = this.push.clickedNotification?.() ?? null;
      if (!clicked || !this.enabled()) return;
      untracked(() => {
        if (clicked.id) {
          this.markRead(clicked.id);
        }
        if (
          clicked.referenceId &&
          clicked.type &&
          clicked.type !== 'NEW_FOLLOWER' &&
          this.closedRoomIdsState().has(clicked.referenceId)
        ) {
          this.toast?.show('That room has ended.');
          void this.router.navigate(['/rooms']);
        }
      });
    });

    // Foreground OS push deliveries update or reconcile the inbox immediately even if SSE lagged.
    effect(() => {
      const incoming = this.push.incomingPush?.() ?? null;
      if (!incoming || !this.enabled()) return;
      untracked(() => {
        if (incoming.item) {
          this.handleIncoming(incoming.item, false);
          if (!incoming.item.actorId?.trim() || !incoming.item.actorName?.trim()) {
            this.reconcileOnResume(true);
          }
        } else {
          this.reconcileOnResume(true);
        }
      });
    });

    // Batch-resolve actors missing cached directory metadata or avatar URLs.
    effect(() => {
      const enabled = this.enabled();
      const items = this.itemsState();
      const directory = this.identity.userDirectory?.();
      if (!enabled || !this.identity.resolveUsers || items.length === 0) return;

      const uncachedIds = new Set<string>();
      const forceRefreshIds = new Set<string>();

      for (const item of items) {
        if (!item.actorId) continue;
        const missingItemFields = !item.actorName?.trim() || !item.actorAvatar?.trim();
        if (!missingItemFields) continue;

        const cached = directory?.get(item.actorId);
        if (!cached) {
          uncachedIds.add(item.actorId);
        } else if (!cached.avatarUrl?.trim() && !this.attemptedAvatarLookupIds.has(item.actorId)) {
          this.attemptedAvatarLookupIds.add(item.actorId);
          forceRefreshIds.add(item.actorId);
        }
      }

      if (uncachedIds.size > 0) {
        untracked(() => this.identity.resolveUsers?.(Array.from(uncachedIds)));
      }
      if (forceRefreshIds.size > 0) {
        untracked(() => this.identity.resolveUsers?.(Array.from(forceRefreshIds), true));
      }
    });

    // Sync unread NEW_FOLLOWER notices to IdentityStore so ProfileHeader reflects new followers immediately.
    effect(() => {
      if (!this.enabled()) {
        untracked(() => this.identity.syncNewFollowerNotices?.([]));
        return;
      }
      const notices: NewFollowerNotice[] = this.unreadFollowerNotifications().map((item) => ({
        id: item.actorId?.trim() || item.referenceId?.trim() || item.id,
        notificationId: item.id,
        displayName: item.actorName?.trim() || 'Someone',
        avatarUrl: item.actorAvatar?.trim() || null,
        createdAt: item.createdAt,
      }));
      untracked(() => this.identity.syncNewFollowerNotices?.(notices));
    });

    // Trigger social-stats refresh when post-hydration inbox reconciliation discovers a new follower.
    effect(() => {
      if (!this.enabled() || !this.inboxResource.hasValue()) return;
      const rawContent = this.inboxResource.value()?.content;
      const content = Array.isArray(rawContent) ? rawContent : [];
      untracked(() => {
        let foundNewFollowerAfterInit = false;
        for (const item of content) {
          if (item.type !== 'NEW_FOLLOWER') continue;
          if (!this.seenFollowerIds.has(item.id)) {
            this.seenFollowerIds.add(item.id);
            if (this.hydratedInboxOnce && !item.read) {
              foundNewFollowerAfterInit = true;
            }
          }
        }
        this.hydratedInboxOnce = true;
        if (foundNewFollowerAfterInit) {
          this.identity.refreshSocialStats?.();
        }
      });
    });

    let lastRelationshipRefresh = 0;
    // Hydrate the real follow relationship for NEW_FOLLOWER actors. The
    // notification payload carries no following flag, so without this the
    // row defaulted to "Follow back" even when already following (state
    // was only set after clicking the button). Runs on inbox load, SSE
    // arrivals and load-more; one request per distinct unknown actor.
    // Follow/unfollow elsewhere still wins instantly via
    // SocialRelationshipStore overrides in isFollowingActor().
    effect(() => {
      if (!this.enabled()) return;
      const items = this.itemsState();
      const me = this.identity.userId();
      const revision = this.relationshipRetry();
      const revalidate = revision !== lastRelationshipRefresh;
      lastRelationshipRefresh = revision;
      const unknown = new Set<string>();
      for (const item of items) {
        const actorId = item.actorId?.trim();
        if (
          item.type === 'NEW_FOLLOWER' &&
          actorId &&
          actorId !== me &&
          (revalidate || !this.relationships.relationship(actorId)) &&
          !this.inaccessibleActors().has(actorId) &&
          !this.relationships.isBlocked?.(actorId) &&
          this.relationshipAttempted.get(actorId) !== revision &&
          !this.followerRelationshipInFlight.has(actorId)
        ) {
          unknown.add(actorId);
        }
      }
      if (unknown.size === 0) return;
      untracked(() => {
        for (const actorId of unknown) {
          this.relationshipAttempted.set(actorId, revision);
          void this.hydrateFollowerRelationship(actorId, me);
        }
      });
    });

    const unregisterFollowerAck = this.identity.registerFollowerNoticeAckHandler?.(() =>
      this.markFollowerNotificationsRead(),
    );
    if (unregisterFollowerAck) {
      this.destroyRef.onDestroy(unregisterFollowerAck);
    }

    this.destroyRef.onDestroy(() => this.stream.stop());
  }

  setFilter(filter: NotificationFilter): void {
    this.filterState.set(filter);
  }

  syncActiveRoom(roomId: string | null): void {
    this.activeRoomIdState.set(roomId);
    if (roomId && roomId === this.deniedRoomId()) this.deniedRoomId.set(null);
  }

  syncRoomTransition(joining: string | null, denied: string | null): void {
    this.joiningRoomId.set(joining);
    if (denied) this.deniedRoomId.set(denied);
  }

  syncLiveRooms(
    rooms: readonly { readonly id: string }[],
    closedRoomIds: ReadonlySet<string> = new Set(),
  ): void {
    this.liveRoomIdsState.set(new Set(rooms.map((room) => room.id)));
    this.closedRoomIdsState.set(new Set(closedRoomIds));
  }

  roomStatusFor(item: NotificationDto): NotificationRoomStatus {
    const roomId = item.referenceId?.trim();
    if (item.type === 'NEW_FOLLOWER' || !roomId) {
      return 'unknown';
    }
    if (this.closedRoomIdsState().has(roomId)) return 'ended';
    if (item.type === 'HOST_WENT_LIVE' && this.relationships.isBlocked?.(item.actorId))
      return 'unavailable';
    if (this.deniedRoomId() === roomId) return 'unavailable';
    if (this.liveRoomIdsState().has(roomId)) return 'live';
    return 'unknown';
  }

  actionContextFor(item: NotificationDto): NotificationActionContext {
    if (item.type === 'NEW_FOLLOWER') {
      const relationship = this.relationships.relationship(item.actorId);
      return {
        following: relationship?.following,
        followsMe: relationship?.followsMe,
        actorAccessible: this.canOpenActor(item),
      };
    }
    return {
      room: this.roomStatusFor(item),
      inRoom: this.activeRoomIdState() === item.referenceId?.trim(),
      joiningRoom:
        this.joiningRoomId() === item.referenceId?.trim() ||
        this.navigationPendingRoom() === item.referenceId?.trim(),
    };
  }

  actionFor(item: NotificationDto): NotificationAction | null {
    return resolveNotificationAction(item, this.actionContextFor(item));
  }

  canOpenActor(item: NotificationDto): boolean {
    const id = item.actorId?.trim();
    return Boolean(id && !this.inaccessibleActors().has(id) && !this.relationships.isBlocked?.(id));
  }

  refresh(): void {
    if (!this.enabled()) return;
    this.lastReconcileMs = Date.now();
    this.inaccessibleActors.set(new Set());
    this.relationshipRetry.update((value) => value + 1);
    this.deniedRoomId.set(null);
    this.hasMoreState.set(true);
    this.unreadResource.reload();
    this.inboxResource.reload();
  }

  syncOnFocus(): void {
    this.reconcileOnResume(false);
  }

  setNotificationsPageActive(active: boolean): void {
    this.notificationsPageActiveState.set(active);
    if (active && this.enabled() && this.inboxResource.hasValue()) {
      this.reconcileOnResume(true, true);
    }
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
        const content = Array.isArray(page?.content) ? page.content : [];
        this.itemsState.update((existing) => mergeDeduplicated(existing, content, false));
        if (content.length < NOTIFICATIONS_PAGE_SIZE) {
          this.hasMoreState.set(false);
        }
      },
      error: (err: unknown) => {
        this.loadingMoreState.set(false);
        this.toast?.show(errorMessage(err, "Couldn't load older notifications."));
      },
    });
  }

  markRead(id: string): void {
    const target = this.itemsState().find((item) => item.id === id);
    if (!target || target.read || this.pendingReadIds.has(id)) {
      return;
    }
    this.pendingReadIds.add(id);
    this.applyLocalMarkRead(id);
    this.stream.broadcast({ type: 'MARK_ONE_READ', id });
    this.api.markRead(id).subscribe({
      next: () => {
        this.pendingReadIds.delete(id);
      },
      error: () => {
        this.pendingReadIds.delete(id);
        this.applyLocalMarkUnread(id);
        this.stream.broadcast({ type: 'ROLLBACK_ONE_READ', id });
        this.unreadResource.reload();
        this.toast?.show("Couldn't mark notification read.");
      },
    });
  }

  markAllRead(): void {
    if (this.markAllReadInFlight) return;
    const items = this.itemsState();
    if (this.unreadState() === 0 && items.every((item) => item.read)) {
      return;
    }
    const newest = items[0];
    if (!newest) {
      this.refresh();
      return;
    }
    const accountId = this.identity.userId();
    const unreadIdsBefore = new Set(items.filter((item) => !item.read).map((item) => item.id));
    const unreadCountBefore = this.unreadState();

    this.markAllReadInFlight = true;
    for (const id of unreadIdsBefore) this.markAllPendingIds.add(id);
    this.applyLocalMarkAllRead();
    this.api.markReadThrough(newest.id).subscribe({
      next: () => {
        if (this.identity.userId() !== accountId) return;
        this.markAllReadInFlight = false;
        this.markAllPendingIds.clear();
        this.stream.broadcast({ type: 'SYNC_INBOX' });
        this.unreadResource.reload();
        this.inboxResource.reload();
      },
      error: () => {
        if (this.identity.userId() !== accountId) return;
        this.markAllReadInFlight = false;
        this.markAllPendingIds.clear();
        this.restoreUnreadBatch(unreadIdsBefore, unreadCountBefore);
        this.stream.broadcast({ type: 'SYNC_INBOX' });
        this.unreadResource.reload();
        this.inboxResource.reload();
        this.toast?.show("Couldn't mark notifications read.");
      },
    });
  }

  markFollowerNotificationsRead(): void {
    const unreadFollowers = this.unreadFollowerNotifications();
    for (const item of unreadFollowers) {
      this.markRead(item.id);
    }
  }

  isFollowingActor(actorId: string): boolean {
    return Boolean(actorId) && this.relationships.followedByMe(actorId, false);
  }

  isFollowingActorBusy(actorId: string): boolean {
    return Boolean(
      actorId &&
      (this.followBackPendingIds().has(actorId) || this.relationships.busyIds().has(actorId)),
    );
  }

  private async hydrateFollowerRelationship(
    actorId: string,
    accountId: string | null,
  ): Promise<void> {
    if (this.followerRelationshipInFlight.has(actorId)) return;
    this.followerRelationshipInFlight.add(actorId);
    try {
      await this.readFollowerRelationship(actorId, accountId);
    } catch {
      // Leave an unverified relationship unknown.
    } finally {
      this.followerRelationshipInFlight.delete(actorId);
    }
  }

  private async readFollowerRelationship(actorId: string, accountId: string | null): Promise<void> {
    const latest = this.relationships.relationshipRevision?.(actorId);
    try {
      const stats = await firstValueFrom(this.usersApi.getSocialStats(actorId));
      if (!this.enabled() || this.identity.userId() !== accountId) return;
      if (
        latest === this.relationships.relationshipRevision?.(actorId) &&
        !this.relationships.isBlocked?.(actorId)
      ) {
        this.relationships.confirmRelationship(actorId, {
          followsMe: stats.followsMe,
          following: stats.followedByMe,
        });
      }
    } catch (error: unknown) {
      if (
        error instanceof ApiError &&
        (error.status === 403 || error.status === 404) &&
        this.enabled() &&
        this.identity.userId() === accountId &&
        latest === this.relationships.relationshipRevision?.(actorId)
      ) {
        this.inaccessibleActors.update((ids) => new Set(ids).add(actorId));
      }
      throw error;
    }
  }

  followBack(item: NotificationDto): Promise<void> {
    return this.changeFollowing(item, true);
  }

  unfollow(item: NotificationDto): Promise<void> {
    return this.changeFollowing(item, false);
  }

  private async changeFollowing(item: NotificationDto, next: boolean): Promise<void> {
    const actorId = item.actorId?.trim();
    const accountId = this.identity.userId();
    const expected = next ? 'followBack' : 'following';
    if (
      !actorId ||
      actorId === accountId ||
      this.isFollowingActorBusy(actorId) ||
      this.actionFor(item)?.kind !== expected
    )
      return;

    this.followBackPendingIds.update((current) => new Set(current).add(actorId));
    try {
      await this.readFollowerRelationship(actorId, accountId);
      if (this.identity.userId() !== accountId || this.actionFor(item)?.kind !== expected) return;
      const updated = await this.relationships.setFollowing(
        actorId,
        !next,
        next,
        next ? 'notification_follow_back' : 'notification_unfollow',
      );
      if (updated && this.identity.userId() === accountId) this.markRead(item.id);
    } catch (error: unknown) {
      if (this.identity.userId() === accountId) {
        this.toast?.show(errorMessage(error, "Couldn't update follow."));
      }
    } finally {
      if (this.identity.userId() === accountId) {
        this.followBackPendingIds.update((current) => {
          const ids = new Set(current);
          ids.delete(actorId);
          return ids;
        });
      }
    }
  }

  /** null while the mute state for this host has not loaded yet. */
  liveMutedFor(actorId: string): boolean | null {
    if (!actorId || !this.liveMuteKnownHostIds().has(actorId)) return null;
    return this.liveMutedHostIds().has(actorId);
  }

  isLiveMuteBusy(actorId: string): boolean {
    return Boolean(actorId && this.liveMutePendingIds().has(actorId));
  }

  async toggleLiveMute(item: NotificationDto): Promise<void> {
    const actorId = item.actorId?.trim();
    if (!actorId || actorId === this.identity.userId() || this.isLiveMuteBusy(actorId)) {
      return;
    }
    const expected = this.liveMutedFor(actorId);
    const accountId = this.identity.userId();
    if (expected === null || !this.canOpenActor(item)) return;
    this.liveMutePendingIds.update((current) => new Set(current).add(actorId));
    try {
      // Re-read server truth first: mute may have been set from the profile.
      const current = await firstValueFrom(this.usersApi.getFollowLiveNotifications(actorId));
      if (this.identity.userId() !== accountId) return;
      this.rememberLiveMute(actorId, current.muted);
      if (current.muted !== expected) return;
      const next = !expected;
      await firstValueFrom(this.usersApi.updateFollowLiveNotifications(actorId, next));
      if (this.identity.userId() !== accountId) return;
      this.rememberLiveMute(actorId, next);
      this.stream.broadcast({
        type: 'LIVE_MUTE_CHANGED',
        actorId,
        muted: next,
      });
      const actor = item.actorName?.trim() || 'this host';
      this.toast?.show(
        next ? `Live alerts from ${actor} muted.` : `Live alerts from ${actor} unmuted.`,
      );
    } catch (error: unknown) {
      this.toast?.show(errorMessage(error, "Couldn't update live alerts for this host."));
    } finally {
      this.liveMutePendingIds.update((current) => {
        const next = new Set(current);
        next.delete(actorId);
        return next;
      });
    }
  }

  markGroupRead(items: readonly NotificationDto[]): void {
    for (const item of items) {
      if (!item.read) this.markRead(item.id);
    }
  }

  verifyLiveMute(item: NotificationDto): void {
    if (
      item.type !== 'HOST_WENT_LIVE' ||
      !this.canOpenActor(item) ||
      this.isLiveMuteBusy(item.actorId)
    )
      return;
    void this.hydrateLiveMute(item.actorId, this.identity.userId());
  }

  private async hydrateLiveMute(actorId: string, accountId: string | null): Promise<void> {
    if (this.liveMuteHydrationInFlight.has(actorId)) return;
    this.liveMuteHydrationInFlight.add(actorId);
    try {
      const state = await firstValueFrom(this.usersApi.getFollowLiveNotifications(actorId));
      if (!this.enabled() || this.identity.userId() !== accountId || this.isLiveMuteBusy(actorId))
        return;
      this.rememberLiveMute(actorId, state.muted);
    } catch {
      // Leave unknown rather than offering an unverified mute action.
    } finally {
      this.liveMuteHydrationInFlight.delete(actorId);
    }
  }

  private rememberLiveMute(actorId: string, muted: boolean): void {
    this.liveMuteKnownHostIds.update((current) =>
      current.has(actorId) ? current : new Set(current).add(actorId),
    );
    this.liveMutedHostIds.update((current) => {
      if (muted === current.has(actorId)) return current;
      const next = new Set(current);
      if (muted) next.add(actorId);
      else next.delete(actorId);
      return next;
    });
  }

  deleteNotification(id: string): void {
    const target = this.itemsState().find((item) => item.id === id);
    if (!target || this.pendingDeleteIds.has(id)) {
      return;
    }
    this.pendingDeleteIds.add(id);
    this.applyLocalDeleteOne(id);
    this.stream.broadcast({ type: 'DELETE_ONE', id });
    this.api.deleteOne(id).subscribe({
      next: () => {
        this.pendingDeleteIds.delete(id);
      },
      error: () => {
        this.pendingDeleteIds.delete(id);
        this.itemsState.update((existing) => mergeDeduplicated(existing, [target], true));
        if (!target.read) {
          this.unreadState.update((count) => count + 1);
        }
        this.stream.broadcast({ type: 'SYNC_INBOX' });
        this.unreadResource.reload();
        this.toast?.show("Couldn't clear notification.");
      },
    });
  }

  clearNotifications(filter: NotificationFilter = this.filterState()): void {
    if (this.clearingState()) {
      return;
    }
    const items = this.itemsState();
    const removed =
      filter === 'all' ? items : items.filter((item) => matchesNotificationFilter(item, filter));
    const hasUnreadRemaining = (filter === 'all' || filter === 'unread') && this.unreadState() > 0;
    if (removed.length === 0 && !hasUnreadRemaining) {
      return;
    }

    const unreadBefore = this.unreadState();
    this.clearingState.set(true);
    this.pendingClearFilter = filter;
    this.applyLocalClearFilter(filter);
    this.stream.broadcast({ type: 'CLEAR_FILTER', filter });

    this.api.clearFilter(filter).subscribe({
      next: () => {
        this.clearingState.set(false);
        this.pendingClearFilter = null;
        this.lastReconcileMs = Date.now();
        this.unreadResource.reload();
        this.inboxResource.reload();
      },
      error: () => {
        this.clearingState.set(false);
        this.pendingClearFilter = null;
        if (removed.length > 0) {
          this.itemsState.update((existing) => mergeDeduplicated(existing, removed, true));
        }
        this.unreadState.set(unreadBefore);
        if (filter === 'all') {
          this.hasMoreState.set(true);
        }
        this.stream.broadcast({ type: 'SYNC_INBOX' });
        this.unreadResource.reload();
        this.inboxResource.reload();
        this.toast?.show("Couldn't clear notifications.");
      },
    });
  }

  openActorProfile(item: NotificationDto): void {
    if (!this.canOpenActor(item)) return;
    const targetUserId =
      item.actorId?.trim() || (item.type === 'NEW_FOLLOWER' ? item.referenceId?.trim() : '') || '';
    if (targetUserId && this.dialog && this.profilePreviews) {
      const dialog = this.dialog;
      this.profilePreviews.loadPreview({
        userId: targetUserId,
        target: { kind: 'member' },
        currentUserId: this.identity.userId?.() ?? null,
        destroyRef: this.destroyRef,
        notFoundMessage: "That profile isn't available anymore.",
        onReady: (data) => {
          if (this.destroyRef.destroyed) return;
          openHostProfileDialog(
            dialog,
            data,
            (profileId?: string) => {
              if (!this.destroyRef.destroyed) {
                void this.router.navigate(profileId ? ['/people', profileId] : ['/profile']);
              }
            },
            this.bottomSheet ?? undefined,
          );
        },
      });
      return;
    }
    const searchQuery = item.actorName?.trim() ?? '';
    void this.router.navigate(
      ['/people'],
      searchQuery.length >= MIN_PEOPLE_SEARCH_LENGTH
        ? { queryParams: { q: searchQuery } }
        : undefined,
    );
  }

  openNotification(item: NotificationDto, source = 'inbox', confirmedInvite = false): boolean {
    const context = this.actionContextFor(item);
    const action = resolveNotificationAction(item,
      item.type === 'ROOM_DIRECT_INVITE' && confirmedInvite &&
      context.room !== 'ended' && context.room !== 'unavailable'
        ? { ...context, room: 'live' } : context);
    if (!canOpenNotification(action)) return false;
    this.analytics.sendEvent('notification_opened', {
      notification_type: item.type,
      source,
    });
    if (item.type === 'NEW_FOLLOWER') {
      this.markRead(item.id);
      this.openActorProfile(item);
      return true;
    }
    const roomId = item.referenceId?.trim();
    if (!roomId || this.joiningRoomId() === roomId || this.navigationPendingRoom()) return false;
    this.markRead(item.id);
    // Block double activation before route or voice-store state catches up.
    this.navigationPendingRoom.set(roomId);
    const clearPending = () => {
      if (this.navigationPendingRoom() === roomId) this.navigationPendingRoom.set(null);
    };
    const navigation = item.type === 'ROOM_DIRECT_INVITE'
      ? this.router.navigate(['/room', roomId], { state: { roomInviteFromAlerts: true } })
      : this.router.navigate(['/room', roomId]);
    void navigation.then(clearPending, clearPending);
    return true;
  }

  browseAfterEnded(item: NotificationDto): boolean {
    if (item.type === 'NEW_FOLLOWER' || this.roomStatusFor(item) !== 'ended') return false;
    this.markRead(item.id);
    this.toast?.show('That room has ended.');
    void this.router.navigate(['/rooms']);
    return true;
  }

  enablePushFromClick(onDone?: (ok: boolean) => void): void {
    this.push.requestAndSubscribe(onDone);
  }

  enablePushWithFeedback(): void {
    this.enablePushFromClick((ok) => {
      if (ok) {
        this.toast?.show('Push alerts enabled on this browser.');
        return;
      }
      const cap = this.pushCapability();
      if (cap === 'denied') {
        this.toast?.show('Notifications are blocked in your browser settings.');
      } else if (cap === 'unsupported') {
        this.toast?.show('Push notifications are not available on this browser.');
      } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        this.toast?.show("Couldn't turn on push alerts right now. Try again.");
      }
    });
  }

  disablePushWithFeedback(): void {
    const disable = this.push.disablePush;
    if (!disable) return;
    void disable.call(this.push).then((ok) => {
      if (ok) {
        this.toast?.show('Push alerts paused on this browser.');
      } else {
        this.toast?.show("Couldn't pause push alerts right now.");
      }
    });
  }

  dismissPushSoftAsk(): void {
    this.push.dismissSoftAsk();
  }

  recordHighIntent(): void {
    this.push.recordHighIntent();
  }

  private reconcileOnResume(force = false, skipIfLoading = false): void {
    if (!this.enabled()) return;
    if (skipIfLoading && (this.inboxResource.isLoading() || this.unreadResource.isLoading())) {
      return;
    }
    const now = Date.now();
    const minGap = force ? FORCE_RECONCILE_MIN_GAP_MS : RECONCILE_MIN_GAP_MS;
    if (now - this.lastReconcileMs < minGap) {
      return;
    }
    this.lastReconcileMs = now;
    this.unreadResource.reload();
    this.inboxResource.reload();
  }

  private handleIncoming(rawItem: NotificationDto, fromSiblingTab: boolean): void {
    const item: NotificationDto = {
      ...rawItem,
      actorId: rawItem.actorId?.trim() || '',
      actorName: rawItem.actorName?.trim() || null,
      actorAvatar: rawItem.actorAvatar?.trim() || null,
    };
    const existing = this.itemsState().find((entry) => entry.id === item.id);
    if (existing) {
      const enriched = mergeIncomingNotification(existing, item);
      if (enriched !== existing) {
        this.itemsState.update((items) =>
          items.map((entry) => (entry.id === item.id ? enriched : entry)),
        );
      }
      if (
        enriched.actorId &&
        (!enriched.actorName || !enriched.actorAvatar) &&
        this.identity.resolveUsers
      ) {
        const cached = this.identity.userDirectory?.()?.get(enriched.actorId);
        if (!cached || !cached.avatarUrl?.trim()) {
          this.attemptedAvatarLookupIds.add(enriched.actorId);
          this.identity.resolveUsers([enriched.actorId], true);
        }
      }
      return;
    }
    this.itemsState.update((items) => mergeDeduplicated(items, [item], true));
    if (!item.read) {
      this.unreadState.update((count) => count + 1);
    }

    if (item.actorId && (!item.actorName || !item.actorAvatar) && this.identity.resolveUsers) {
      const cached = this.identity.userDirectory?.()?.get(item.actorId);
      if (!cached || !cached.avatarUrl?.trim()) {
        this.attemptedAvatarLookupIds.add(item.actorId);
        this.identity.resolveUsers([item.actorId], true);
      }
    }

    if (item.type === 'NEW_FOLLOWER') {
      this.seenFollowerIds.add(item.id);
      this.identity.refreshSocialStats?.();
    }

    const activeRoomId = this.activeRoomIdState();
    if (activeRoomId && item.referenceId === activeRoomId && item.type !== 'NEW_FOLLOWER') {
      if (!item.read && !fromSiblingTab) {
        this.markRead(item.id);
      }
      return;
    }

    if (!fromSiblingTab && !this.isRepeatForBanner(item)) {
      this.maybeShowInAppBanner(item);
    }
  }

  /**
   * Noise control for in-app banners: a host going live again within
   * 30 minutes, or the same actor mentioning/replying again in the same
   * room within 10 minutes, still lands in the inbox (collapsed there)
   * but does not banner again. Mirrors the server dispatch dedup.
   */
  private isRepeatForBanner(item: NotificationDto): boolean {
    const actorId = item.actorId?.trim();
    if (!actorId) return false;
    const windowMs =
      item.type === 'HOST_WENT_LIVE'
        ? 30 * 60 * 1000
        : item.type === 'COMMENT_MENTION' || item.type === 'COMMENT_REPLY'
          ? 10 * 60 * 1000
          : 0;
    if (windowMs === 0) return false;
    const itemTs = Date.parse(item.createdAt);
    return this.itemsState().some((existing) => {
      if (existing.id === item.id || existing.actorId !== actorId) return false;
      const sameKind =
        item.type === 'HOST_WENT_LIVE'
          ? existing.type === 'HOST_WENT_LIVE'
          : (existing.type === 'COMMENT_MENTION' || existing.type === 'COMMENT_REPLY') &&
            existing.referenceId !== null &&
            existing.referenceId === item.referenceId;
      if (!sameKind) return false;
      const existingTs = Date.parse(existing.createdAt);
      return (
        !Number.isNaN(existingTs) &&
        !Number.isNaN(itemTs) &&
        itemTs - existingTs >= 0 &&
        itemTs - existingTs <= windowMs
      );
    });
  }

  private maybeShowInAppBanner(item: NotificationDto): void {
    if (!this.snackbar && !this.toast) return;
    if (this.document.visibilityState === 'hidden') {
      return;
    }
    const activeRoomId = this.activeRoomIdState();
    if (activeRoomId && item.referenceId === activeRoomId && item.type !== 'NEW_FOLLOWER') {
      return;
    }
    if (this.notificationsPageActiveState()) {
      return;
    }
    const url = this.router.url;
    if (/^\/notifications(\/|$|\?)/.test(url)) {
      return;
    }
    const inRoom = /^\/room(\/|$)/.test(url);
    if (inRoom && (item.type === 'HOST_WENT_LIVE' || item.type === 'NEW_FOLLOWER')) {
      return;
    }
    if (inRoom && item.type !== 'ROOM_DIRECT_INVITE' && item.type !== 'COMMENT_MENTION') {
      return;
    }
    const action = computed(() => {
      const current = this.itemsState().find((entry) => entry.id === item.id);
      const result = current && this.actionFor(current);
      // Leave social mutations to the inbox; a transient banner is not a follow control.
      return result &&
        result.kind !== 'followBack' &&
        result.kind !== 'following' &&
        canOpenNotification(result)
        ? result
        : null;
    });
    const data: NotificationToastData = {
      title: formatNotificationTitle(item),
      label: computed(() => action()?.label ?? 'Open alerts'),
      activate: () => {
        if (action() && this.openNotification(item, 'toast')) return;
        void this.router.navigate(['/notifications']);
      },
    };
    if (this.snackbar) {
      this.snackbar.openFromComponent(NotificationToast, {
        data,
        duration: 4500,
        horizontalPosition: 'center',
        verticalPosition: 'bottom',
        panelClass: ['SadaFM-snackbar'],
      });
    } else {
      this.toast?.showAction(data.title, 'Open alerts', () => {
        void this.router.navigate(['/notifications']);
      });
    }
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

  private applyLocalMarkUnread(id: string): void {
    let incremented = false;
    this.itemsState.update((items) =>
      items.map((item) => {
        if (item.id === id && item.read) {
          incremented = true;
          return { ...item, read: false };
        }
        return item;
      }),
    );
    if (incremented) {
      this.unreadState.update((count) => count + 1);
    }
  }

  private restoreUnreadBatch(unreadIds: ReadonlySet<string>, unreadCount: number): void {
    if (unreadIds.size > 0) {
      this.itemsState.update((items) =>
        items.map((item) =>
          unreadIds.has(item.id) && item.read ? { ...item, read: false } : item,
        ),
      );
    }
    this.unreadState.update((count) => count + Math.max(unreadCount, unreadIds.size));
  }

  private applyLocalMarkAllRead(): void {
    this.itemsState.update((items) =>
      items.map((item) => (item.read ? item : { ...item, read: true })),
    );
    this.unreadState.set(0);
  }

  private applyLocalDeleteOne(id: string): void {
    let removedUnread = false;
    this.itemsState.update((items) => {
      const target = items.find((item) => item.id === id);
      if (!target) return items;
      if (!target.read) removedUnread = true;
      return items.filter((item) => item.id !== id);
    });
    if (removedUnread) {
      this.unreadState.update((count) => Math.max(0, count - 1));
    }
  }

  private applyLocalClearFilter(filter: NotificationFilter): void {
    if (filter === 'all') {
      this.itemsState.set([]);
      this.unreadState.set(0);
      this.hasMoreState.set(false);
      return;
    }
    let removedUnreadCount = 0;
    this.itemsState.update((items) =>
      items.filter((item) => {
        const match = matchesNotificationFilter(item, filter);
        if (match && !item.read) removedUnreadCount++;
        return !match;
      }),
    );
    if (filter === 'unread') {
      this.unreadState.set(0);
    } else if (removedUnreadCount > 0) {
      this.unreadState.update((count) => Math.max(0, count - removedUnreadCount));
    }
  }

  private resetEphemeralState(): void {
    this.filterState.set('all');
    this.clearingState.set(false);
    this.loadingMoreState.set(false);
    this.hasMoreState.set(true);
    this.liveRoomIdsState.set(new Set());
    this.closedRoomIdsState.set(new Set());
    this.activeRoomIdState.set(null);
    this.pendingReadIds.clear();
    this.pendingDeleteIds.clear();
    this.followerRelationshipInFlight.clear();
    this.relationshipAttempted.clear();
    this.navigationPendingRoom.set(null);
    this.inaccessibleActors.set(new Set());
    this.joiningRoomId.set(null);
    this.deniedRoomId.set(null);
    this.markAllPendingIds.clear();
    this.followBackPendingIds.set(new Set());
    this.liveMutedHostIds.set(new Set());
    this.liveMuteKnownHostIds.set(new Set());
    this.liveMutePendingIds.set(new Set());
    this.liveMuteHydrationInFlight.clear();
    this.pendingClearFilter = null;
    this.attemptedAvatarLookupIds.clear();
    this.seenFollowerIds.clear();
    this.hydratedInboxOnce = false;
    this.markAllReadInFlight = false;
    this.lastReconcileMs = 0;
  }
}
