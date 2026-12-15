import { isPlatformBrowser } from '@angular/common';
import {
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  PLATFORM_ID,
  Service,
  type Signal,
  signal,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { finalize, tap } from 'rxjs';
import { IdentityStore } from '../../../core/auth/identity';
import { errorMessage } from '../../../core/http/http-error.interceptor';
import { PwaService } from '../../../core/services/pwa';
import type { VoiceRoomDto } from '../../../shared/models/voice-room.model';
import {
  overlayUserSummary,
  overlayUserSummaryList,
} from '../../../shared/utils/user-summary.utils';
import {
  type RoomLangFilter,
  ROOMS_POLL_AFTER_ATTEMPTS,
  ROOMS_POLL_INTERVAL_MS,
  ROOMS_RECONNECT_BASE_DELAY_MS,
  ROOMS_RECONNECT_POLL_DELAY_MS,
  ROOMS_SSE_FIRST_EVENT_TIMEOUT_MS,
  ROOMS_SSE_IDLE_TIMEOUT_MS,
} from '../constants/rooms.constants';
import { RoomsApi } from '../data-access/rooms-api';
import type { RoomFeedEvent } from '../models/room-feed.model';

/**
 * Rooms feature store: owns live rooms state, SSE feed subscription, polling fallback,
 * pinning, hiding, and language filter state.
 */
/** Settings updates and late list responses must not erase a newer engagement event. */
function preserveDirectoryEngagement(
  incoming: VoiceRoomDto,
  current: VoiceRoomDto | undefined,
  keepWhenMissing = true,
): VoiceRoomDto {
  const known = current?.engagement;
  if (!known) return incoming;
  if (!incoming.engagement ? keepWhenMissing : known.revision > incoming.engagement.revision) {
    return { ...incoming, engagement: known };
  }
  return incoming;
}

@Service()
export class RoomsStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly roomsApi = inject(RoomsApi);
  private readonly identity = inject(IdentityStore);
  private readonly pwa = inject(PwaService, { optional: true });

  private readonly targetLanguageState = signal<RoomLangFilter>('all');
  private readonly activeTargetLanguage = computed<string | undefined>(() => {
    const lang = this.targetLanguageState();
    return lang === 'all' ? undefined : lang;
  });

  private readonly rawRooms = linkedSignal<boolean, readonly VoiceRoomDto[] | null>({
    source: () => this.identity.isAuthenticated(),
    computation: (signedIn, previous) => (signedIn ? (previous?.value ?? null) : null),
  });
  private readonly pinnedIds = linkedSignal<boolean, readonly string[]>({
    source: () => this.identity.isAuthenticated(),
    computation: (signedIn, previous) => (signedIn ? (previous?.value ?? []) : []),
  });
  private readonly hiddenIds = linkedSignal<boolean, ReadonlySet<string>>({
    source: () => this.identity.isAuthenticated(),
    computation: (signedIn, previous) => (signedIn ? (previous?.value ?? new Set()) : new Set()),
  });
  private readonly errorState = linkedSignal<boolean, string | null>({
    source: () => this.identity.isAuthenticated(),
    computation: (signedIn, previous) => (signedIn ? (previous?.value ?? null) : null),
  });
  private readonly listLoading = signal(false);
  private readonly switchingFilterState = signal(false);
  private readonly availabilityFresh = signal(false);
  private readonly feedActive = signal(false);
  private readonly feedRequested = signal(false);
  private readonly closedRoomIdsState = signal<ReadonlySet<string>>(new Set());

  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectAttempts = 0;
  private feedRevision = 0;
  private wasOffline = false;

  private readonly feedResource = rxResource({
    params: () =>
      this.canFetch() && this.feedRequested()
        ? { targetLanguage: this.activeTargetLanguage() }
        : undefined,
    equal: () => false,
    stream: ({ params }) => {
      let receivedSnapshot = false;
      const disconnected = (): void => this.handleFeedDisconnect();
      let timer = setTimeout(disconnected, ROOMS_SSE_FIRST_EVENT_TIMEOUT_MS);
      const activity = (): void => {
        if (!receivedSnapshot) return;
        clearTimeout(timer);
        timer = setTimeout(disconnected, ROOMS_SSE_IDLE_TIMEOUT_MS);
      };
      return this.roomsApi.roomFeed({ activity, disconnected }, params.targetLanguage).pipe(
        tap({
          next: (event) => {
            if (!this.canFetch() || !this.feedRequested()) return;
            if (!receivedSnapshot) {
              if (event.type !== 'SNAPSHOT') return;
              receivedSnapshot = true;
              activity();
              this.reconnectAttempts = 0;
              this.stopPollingFallback();
            }
            this.applyFeedEvent(event);
          },
          error: disconnected,
          complete: disconnected,
        }),
        finalize(() => clearTimeout(timer)),
      );
    },
  });

  readonly targetLanguage: Signal<RoomLangFilter> = this.targetLanguageState.asReadonly();
  readonly hasLoaded: Signal<boolean> = computed((): boolean => this.rawRooms() !== null);
  readonly error: Signal<string | null> = this.errorState.asReadonly();
  readonly pinnedIdsSet: Signal<ReadonlySet<string>> = computed(
    (): ReadonlySet<string> => new Set(this.pinnedIds()),
  );

  readonly loading: Signal<boolean> = computed(
    (): boolean =>
      this.listLoading() ||
      this.switchingFilterState() ||
      (this.feedRequested() && !this.hasLoaded()),
  );

  readonly rooms: Signal<readonly VoiceRoomDto[]> = computed((): readonly VoiceRoomDto[] => {
    const hidden = this.hiddenIds();
    const directory = this.identity.userDirectory();
    const visible = (this.rawRooms() ?? [])
      .filter((room) => !hidden.has(room.id))
      .map((room) => {
        const host = room.host ? overlayUserSummary(room.host, directory) : room.host;
        const speakerProfiles = overlayUserSummaryList(room.speakerProfiles, directory);
        const participantProfiles = overlayUserSummaryList(room.participantProfiles, directory);
        if (
          host === room.host &&
          speakerProfiles === room.speakerProfiles &&
          participantProfiles === room.participantProfiles
        ) {
          return room;
        }
        return { ...room, host, speakerProfiles, participantProfiles };
      });
    const pinned = this.pinnedIds();
    if (pinned.length === 0 || visible.length <= 1) return visible;
    const byId = new Map(visible.map((room) => [room.id, room]));
    const ordered: VoiceRoomDto[] = [];
    for (const id of pinned) {
      const match = byId.get(id);
      if (match) {
        ordered.push(match);
        byId.delete(id);
      }
    }
    return ordered.length === 0 ? visible : [...ordered, ...byId.values()];
  });
  readonly closedRoomIds: Signal<ReadonlySet<string>> = this.closedRoomIdsState.asReadonly();

  readonly directoryConfirmed = computed(() => this.availabilityFresh() && this.isOnline());

  /** Server-visible rooms before personal hide/pin preferences, only while confirmed. */
  readonly alertLiveRooms = computed(() =>
    this.directoryConfirmed() ? (this.rawRooms() ?? []) : [],
  );

  private readonly confirmedRoomIds = computed(
    () => new Set(this.alertLiveRooms().map(({ id }) => id)),
  );

  canJoinRoom(id: string): boolean {
    return !this.closedRoomIds().has(id) && this.confirmedRoomIds().has(id);
  }

  readonly liveCount: Signal<number> = computed((): number => this.rooms().length);

  constructor() {
    effect(() => {
      if (isPlatformBrowser(this.platformId) && !this.identity.isAuthenticated()) {
        untracked(() => {
          this.closedRoomIdsState.set(new Set());
          this.stopLiveFeed();
        });
      }
    });

    effect(() => {
      const online = this.isOnline();
      if (!online) {
        this.wasOffline = true;
        untracked(() => {
          this.availabilityFresh.set(false);
          this.feedRequested.set(false);
          if (this.reconnectTimer !== null) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
          }
          this.stopPollingFallback();
        });
        return;
      }
      if (this.wasOffline) {
        this.wasOffline = false;
        untracked(() => {
          if (this.feedActive() && this.canFetch()) {
            this.reconnectAttempts = 0;
            this.errorState.set(null);
            if (this.reconnectTimer !== null) {
              clearTimeout(this.reconnectTimer);
              this.reconnectTimer = null;
            }
            this.stopPollingFallback();
            this.feedRequested.set(true);
          }
        });
      }
    });

    this.destroyRef.onDestroy(() => this.stopLiveFeed());
  }

  ensureLoaded(): void {
    if (!this.canFetch() || this.feedActive()) return;
    this.feedRevision++;
    this.feedActive.set(true);
    this.errorState.set(null);
    if (this.isOnline()) {
      this.feedRequested.set(true);
    }
  }

  setTargetLanguage(filter: RoomLangFilter): void {
    if (filter === this.targetLanguageState()) return;
    this.availabilityFresh.set(false);
    this.targetLanguageState.set(filter);
    this.feedRevision++;
    this.errorState.set(null);
    if (this.feedActive()) {
      this.switchingFilterState.set(true);
      this.reconnectAttempts = 0;
      if (this.reconnectTimer !== null) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.stopPollingFallback();
      if (this.isOnline()) {
        this.feedRequested.set(true);
      } else {
        this.switchingFilterState.set(false);
      }
    }
  }

  refresh(onDone?: (ok: boolean) => void): void {
    if (!this.canFetch()) {
      onDone?.(false);
      return;
    }
    this.hiddenIds.set(new Set());
    this.loadRoomsList(true, onDone);
  }

  togglePin(roomId: string): boolean {
    if (this.pinnedIds().includes(roomId)) {
      this.pinnedIds.update((list): readonly string[] => list.filter((id) => id !== roomId));
      return false;
    }
    this.pinnedIds.update((list): readonly string[] => [
      roomId,
      ...list.filter((id) => id !== roomId),
    ]);
    return true;
  }

  hideRoom(roomId: string): void {
    this.hiddenIds.update((prev): ReadonlySet<string> => new Set(prev).add(roomId));
  }

  unhideRoom(roomId: string): void {
    this.hiddenIds.update((prev): ReadonlySet<string> => {
      const next = new Set(prev);
      next.delete(roomId);
      return next;
    });
  }

  applyFeedEvent(event: RoomFeedEvent): void {
    this.feedRevision++;
    switch (event.type) {
      case 'SNAPSHOT':
        this.availabilityFresh.set(true);
        this.rawRooms.set(event.rooms);
        this.closedRoomIdsState.update((closedIds) => {
          const liveIds = new Set(event.rooms.map((room) => room.id));
          const remaining = new Set([...closedIds].filter((id) => !liveIds.has(id)));
          return remaining.size === closedIds.size ? closedIds : remaining;
        });
        this.switchingFilterState.set(false);
        this.errorState.set(null);
        return;
      case 'ROOM_OPENED':
        this.closedRoomIdsState.update((ids) => {
          if (!ids.has(event.room.id)) return ids;
          const next = new Set(ids);
          next.delete(event.room.id);
          return next;
        });
        this.rawRooms.update((list): readonly VoiceRoomDto[] => [
          preserveDirectoryEngagement(
            event.room,
            list?.find((room) => room.id === event.room.id),
          ),
          ...(list ?? []).filter((room) => room.id !== event.room.id),
        ]);
        return;
      case 'ROOM_UPDATED':
        this.closedRoomIdsState.update((ids) => {
          if (!ids.has(event.room.id)) return ids;
          const next = new Set(ids);
          next.delete(event.room.id);
          return next;
        });
        this.rawRooms.update((list): readonly VoiceRoomDto[] => {
          const current = list ?? [];
          return current.some((room) => room.id === event.room.id)
            ? current.map((room) =>
                room.id === event.room.id ? preserveDirectoryEngagement(event.room, room) : room,
              )
            : [event.room, ...current];
        });
        return;
      case 'ROOM_CLOSED':
        this.closedRoomIdsState.update((ids) => new Set(ids).add(event.roomId));
        this.rawRooms.update((list): readonly VoiceRoomDto[] =>
          (list ?? []).filter((room) => room.id !== event.roomId),
        );
        return;
      case 'ROOM_ENGAGEMENT':
        this.rawRooms.update((list) => {
          if (!list || this.closedRoomIdsState().has(event.roomId)) return list;
          const index = list.findIndex((room) => room.id === event.roomId);
          const current = list[index];
          if (
            !current ||
            (current.engagement && current.engagement.revision >= event.engagement.revision)
          ) {
            return list;
          }
          const next = [...list];
          next[index] = { ...current, engagement: event.engagement };
          return next;
        });
        return;
      case 'ROOM_STATS':
        this.rawRooms.update((list): readonly VoiceRoomDto[] =>
          (list ?? []).map((room) =>
            room.id === event.roomId
              ? {
                  ...room,
                  speakers: event.live.speakers,
                  participantCount: event.live.participantCount,
                  handRaiseCount: event.live.handRaiseCount,
                  ...(event.speakerProfiles ? { speakerProfiles: event.speakerProfiles } : {}),
                }
              : room,
          ),
        );
    }
  }

  private isOnline(): boolean {
    return this.pwa?.isOnline() ?? true;
  }

  private canFetch(): boolean {
    return isPlatformBrowser(this.platformId) && this.identity.isAuthenticated();
  }

  private handleFeedDisconnect(): void {
    if (!this.feedRequested() || !this.canFetch()) return;

    this.availabilityFresh.set(false);
    this.feedRequested.set(false);
    this.switchingFilterState.set(false);
    if (!this.isOnline()) return;

    this.reconnectAttempts++;
    this.loadRoomsList(false);

    const polling = this.reconnectAttempts >= ROOMS_POLL_AFTER_ATTEMPTS;
    if (polling) this.startPollingFallback();

    const delayMs = polling
      ? ROOMS_RECONNECT_POLL_DELAY_MS
      : ROOMS_RECONNECT_BASE_DELAY_MS * 2 ** (this.reconnectAttempts - 1);
    if (this.reconnectTimer !== null) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      if (this.feedActive() && this.canFetch() && this.isOnline()) this.feedRequested.set(true);
    }, delayMs);
  }

  private loadRoomsList(ensureFeed: boolean, onDone?: (ok: boolean) => void): void {
    if (this.listLoading() || !this.canFetch()) {
      onDone?.(false);
      return;
    }
    const revision = this.feedRevision;
    const targetLanguage = this.activeTargetLanguage();
    this.listLoading.set(true);
    this.errorState.set(null);
    this.roomsApi
      .listRooms(targetLanguage)
      .pipe(finalize(() => this.listLoading.set(false)))
      .subscribe({
        next: (rooms) => {
          if (!this.identity.isAuthenticated() || revision !== this.feedRevision) {
            onDone?.(false);
            return;
          }
          this.rawRooms.update((current) => {
            const known = new Map((current ?? []).map((room) => [room.id, room]));
            return rooms.map((room) =>
              preserveDirectoryEngagement(room, known.get(room.id), false),
            );
          });
          this.availabilityFresh.set(true);
          this.switchingFilterState.set(false);
          if (ensureFeed) this.ensureLoaded();
          onDone?.(true);
        },
        error: (err: unknown) => {
          if (this.identity.isAuthenticated() && revision === this.feedRevision) {
            this.switchingFilterState.set(false);
            if (!this.feedRequested()) this.availabilityFresh.set(false);
            this.errorState.set(errorMessage(err, "Couldn't load rooms right now."));
          }
          onDone?.(false);
        },
      });
  }

  private startPollingFallback(): void {
    if (this.pollTimer !== null) return;
    this.pollTimer = setInterval(() => {
      if (this.feedActive() && this.identity.isAuthenticated() && this.isOnline()) {
        this.loadRoomsList(false);
      }
    }, ROOMS_POLL_INTERVAL_MS);
  }

  private stopPollingFallback(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private stopLiveFeed(): void {
    this.availabilityFresh.set(false);
    this.feedActive.set(false);
    this.availabilityFresh.set(false);
    this.feedRequested.set(false);
    this.switchingFilterState.set(false);
    this.feedRevision++;
    this.reconnectAttempts = 0;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopPollingFallback();
  }
}
