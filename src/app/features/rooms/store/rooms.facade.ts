import { computed, DestroyRef, inject, Service, type Signal } from '@angular/core';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { IdentityStore } from '../../../core/auth/identity';
import { RoomLauncher } from '../../../core/services/room-launcher';
import { GoogleAnalyticsService } from '../../../core/services/google-analytics';
import { ToastNotifier } from '../../../core/services/toast-notifier';
import type { VoiceRoomDto } from '../../../shared/models/voice-room.model';
import { ProfilePreviewService } from '../../../shared/services/profile-preview';
import { openHostProfileDialog } from '../../../shared/ui/host-profile-dialog/host-profile-dialog';
import { LiveRoomStore } from '../../room/store/live-room-store';
import type { RoomLangFilter } from '../constants/rooms.constants';
import type { RoomFeedEvent } from '../models/room-feed.model';
import { RoomsStore } from './rooms.store';

/**
 * Rooms feature facade: coordinates view-level navigation, toasts, and room launching
 * on top of {@link RoomsStore}.
 */
@Service()
export class RoomsFacade {
  private readonly store = inject(RoomsStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly identity = inject(IdentityStore, { optional: true });
  private readonly dialog = inject(MatDialog, { optional: true });
  private readonly bottomSheet = inject(MatBottomSheet, { optional: true });
  private readonly profilePreviews = inject(ProfilePreviewService, { optional: true });
  private readonly toast = inject(ToastNotifier, { optional: true });
  private readonly analytics = inject(GoogleAnalyticsService);
  private readonly router = inject(Router, { optional: true });
  private readonly roomLauncher = inject(RoomLauncher, { optional: true });
  private readonly liveRoomStore = inject(LiveRoomStore, { optional: true });

  readonly targetLanguage: Signal<RoomLangFilter> = this.store.targetLanguage;
  readonly hasLoaded: Signal<boolean> = this.store.hasLoaded;
  readonly error: Signal<string | null> = this.store.error;
  readonly pinnedIdsSet: Signal<ReadonlySet<string>> = this.store.pinnedIdsSet;
  readonly loading: Signal<boolean> = this.store.loading;
  readonly rooms: Signal<readonly VoiceRoomDto[]> = this.store.rooms;
  readonly directoryConfirmed = this.store.directoryConfirmed;
  readonly liveCount: Signal<number> = this.store.liveCount;
  readonly activeRoomId: Signal<string | null> = computed(
    () => this.liveRoomStore?.roomId() ?? null,
  );

  ensureLoaded(): void {
    this.store.ensureLoaded();
  }

  setTargetLanguage(filter: RoomLangFilter, route?: ActivatedRoute): void {
    this.store.setTargetLanguage(filter);
    if (route && this.router) {
      void this.router.navigate([], {
        relativeTo: route,
        queryParams: { lang: filter === 'all' ? null : filter },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  refresh(onDone?: (ok: boolean) => void): void {
    this.store.refresh(onDone);
  }

  startRoom(destroyRef?: DestroyRef): void {
    const activeFilter = this.store.targetLanguage();
    this.roomLauncher?.openStartRoom(
      destroyRef ?? this.destroyRef,
      activeFilter === 'all' ? null : activeFilter,
    );
  }

  startRoomWithTopic(topic: string, language: string, destroyRef?: DestroyRef): void {
    this.roomLauncher?.openStartRoom(destroyRef ?? this.destroyRef, language, topic);
  }

  joinRoom(roomId: string): Promise<boolean> {
    if (roomId !== this.activeRoomId() && !this.store.canJoinRoom(roomId)) {
      return Promise.resolve(false);
    }
    this.analytics.sendEvent('select_content', { content_type: 'room', content_id: roomId });
    return this.router?.navigate(['/room', roomId]) ?? Promise.resolve(false);
  }

  pinRoom(roomId: string): void {
    this.store.togglePin(roomId);
  }

  hideRoom(roomId: string): void {
    this.store.hideRoom(roomId);
    if (typeof this.toast?.showAction === 'function') {
      this.toast.showAction('Hidden.', 'Undo', () => this.unhideRoom(roomId));
    } else {
      this.toast?.show('Hidden.');
    }
  }

  unhideRoom(roomId: string): void {
    this.store.unhideRoom(roomId);
  }

  openUserProfile(userId: string): void {
    const trimmed = userId.trim();
    if (!trimmed || !this.dialog || !this.profilePreviews) return;
    // A profile id is a user identifier, not a content id: content_type
    // alone distinguishes the click. The view itself is profile_viewed,
    // fired once in ProfilePreviewService.loadPreview.
    this.analytics.sendEvent('select_content', { content_type: 'profile' });
    const dialog = this.dialog;
    const currentUserId = this.identity?.userId?.() ?? this.identity?.me?.()?.id ?? null;
    this.profilePreviews.loadPreview({
      userId: trimmed,
      target: { kind: 'member' },
      currentUserId,
      destroyRef: this.destroyRef,
      notFoundMessage: "That profile isn't available anymore.",
      onReady: (data) => {
        if (this.destroyRef.destroyed) return;
        openHostProfileDialog(
          dialog,
          data,
          (profileId?: string) => {
            if (!this.destroyRef.destroyed) {
              void this.router?.navigate(profileId ? ['/people', profileId] : ['/profile']);
            }
          },
          this.bottomSheet ?? undefined,
        );
      },
    });
  }

  applyFeedEvent(event: RoomFeedEvent): void {
    this.store.applyFeedEvent(event);
  }
}
