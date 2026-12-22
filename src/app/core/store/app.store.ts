import { computed, DestroyRef, effect, inject, Service, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { Router } from '@angular/router';
import type { ColorScheme, ThemePreference } from '../models/theme.model';
import { IdentityStore } from '../auth/identity';
import { PwaService } from '../services/pwa';
import { RoomLauncher } from '../services/room-launcher';
import { ThemeService } from '../services/theme';
import { ToastNotifier } from '../services/toast-notifier';
import { ProfilePreviewService } from '../../shared/services/profile-preview';
import { openHostProfileDialog } from '../../shared/ui/host-profile-dialog/host-profile-dialog';
import type {
  AudioSessionState,
  LiveKitConnectionStatus,
} from '../../features/room/models/livekit.model';
import { LiveRoomStore } from '../../features/room/store/live-room-store';
import {
  ChooseSuccessorDialog,
  type ChooseSuccessorDialogData,
  type ChooseSuccessorDialogResult,
  type SuccessorCandidate,
} from '../../features/room/ui/choose-successor-dialog/choose-successor-dialog';

export type ActiveRoomRole = 'host' | 'speaker' | 'listener';

/**
 * Global application state store: composes identity, theme, connectivity,
 * active room summary, and shell layout state using Angular Signals.
 */
@Service()
export class AppStore {
  private readonly identity = inject(IdentityStore);
  private readonly roomStore = inject(LiveRoomStore);
  private readonly theme = inject(ThemeService);
  private readonly pwa = inject(PwaService);
  private readonly roomLauncher = inject(RoomLauncher);
  readonly startRoomOpening = this.roomLauncher.startRoomOpening;
  private readonly dialog = inject(MatDialog);
  private readonly bottomSheet = inject(MatBottomSheet);
  private readonly profilePreviews = inject(ProfilePreviewService, {
    optional: true,
  });
  private readonly toast = inject(ToastNotifier);
  private readonly router = inject(Router);

  // ---- Layout UI state ----------------------------------------------------
  private readonly sidebarCollapsedState = signal(false);
  readonly sidebarCollapsed = this.sidebarCollapsedState.asReadonly();

  // ---- Identity & Profile -------------------------------------------------
  readonly isAuthenticated = this.identity.isAuthenticated;
  readonly isAuthLoading = this.identity.isLoading;
  readonly authUser = this.identity.authUser;
  readonly userId = this.identity.userId;
  readonly me = this.identity.me;
  readonly displayNameFallback = this.identity.displayNameFallback;
  readonly socialStats = this.identity.socialStats;
  readonly userDirectory = this.identity.userDirectory;
  readonly profileStatus = this.identity.profileStatus;
  readonly profileError = this.identity.profileError;
  readonly hasProfile = this.identity.hasProfile;
  readonly needsOnboarding = this.identity.needsOnboarding;
  readonly meRetrying = this.identity.meRetrying;
  readonly savingProfile = this.identity.savingProfile;
  readonly deletingAccount = this.identity.deletingAccount;

  // ---- Theme & Connectivity -----------------------------------------------
  readonly colorScheme = this.theme.colorScheme;
  readonly themePreference = this.theme.preference;
  readonly isDark = this.theme.isDark;
  readonly isOnline = this.pwa.isOnline;
  readonly canInstall = this.pwa.canInstall;
  readonly isIosInstallable = this.pwa.isIosInstallable;

  // ---- Active Room Summary ------------------------------------------------
  readonly voiceRoomConnection = this.roomStore.connectionState;
  readonly activeRoomId = this.roomStore.roomId;
  readonly activeRoom = this.roomStore.room;
  readonly inRoom = computed(() => this.activeRoom() !== null);
  readonly activeRoomTitle = computed(() => this.activeRoom()?.title ?? 'Live room');
  readonly activeRoomParticipantIds = computed(() => new Set([
    ...(this.roomStore.stage.speakers?.() ?? []).map(participant => participant.id),
    ...(this.roomStore.stage.listeners?.() ?? []).map(participant => participant.id),
  ]));
  readonly activeRoomLang = this.roomStore.practiseLangLabel;
  readonly activeRoomSeats = computed(() => this.activeRoom()?.maxStageSeats ?? 8);
  readonly activeRoomRole = computed<ActiveRoomRole>(() =>
    this.roomStore.stage.isHost()
      ? 'host'
      : this.roomStore.stage.isCurrentUserOnStage()
        ? 'speaker'
        : 'listener',
  );
  readonly activeRoomHost = computed(
    () => this.roomStore.stage.speakers?.().find((s) => s.role === 'host') ?? null,
  );
  readonly activeRoomHostId = computed(
    () => this.activeRoomHost()?.id ?? this.activeRoom()?.hostId ?? null,
  );
  readonly activeRoomHostName = computed(
    () =>
      this.activeRoomHost()?.name ??
      this.activeRoom()?.host?.displayName ??
      this.displayNameFallback(),
  );
  readonly activeRoomHostAvatarUrl = computed(
    () =>
      this.activeRoomHost()?.avatarUrl ??
      this.activeRoom()?.host?.avatarUrl ??
      (this.roomStore.stage.isHost() ? (this.me()?.avatarUrl ?? null) : null),
  );

  // ---- Background Audio & Controls ---------------------------------------
  readonly audioSessionState = computed<AudioSessionState>(() =>
    this.roomStore.audioSessionState ? this.roomStore.audioSessionState() : { status: 'idle' },
  );
  readonly activeRoomMicOn = computed(() =>
    this.roomStore.audio?.micOn ? this.roomStore.audio.micOn() : false,
  );
  readonly activeRoomCanPublish = computed(() =>
    this.roomStore.audio?.canPublish ? this.roomStore.audio.canPublish() : false,
  );
  readonly activeRoomAudioStatus = computed<LiveKitConnectionStatus>(() =>
    this.roomStore.audio?.status ? this.roomStore.audio.status() : 'idle',
  );
  readonly activeRoomMutedByHost = computed(() => {
    const isMuted = this.roomStore.audio?.isMutedByHost
      ? this.roomStore.audio.isMutedByHost()
      : false;
    return (
      this.roomStore.stage.isCurrentUserOnStage() &&
      (isMuted || (this.activeRoomAudioStatus() === 'connected' && !this.activeRoomCanPublish()))
    );
  });

  constructor() {
    effect(() => {
      this.pwa.setDeferUpdatePrompt?.(this.inRoom());
    });
  }

  // ---- Actions ------------------------------------------------------------
  toggleSidebar(): void {
    this.sidebarCollapsedState.update((collapsed) => !collapsed);
  }

  setSidebarCollapsed(collapsed: boolean): void {
    this.sidebarCollapsedState.set(collapsed);
  }

  toggleTheme(): void {
    this.theme.toggle();
  }

  setThemePreference(preference: ThemePreference): void {
    this.theme.setPreference(preference);
  }

  setColorScheme(scheme: ColorScheme): void {
    this.theme.setPreference(scheme);
  }

  openStartRoom(destroyRef: DestroyRef): void {
    this.roomLauncher.openStartRoom(destroyRef);
  }

  backToRoom(destroyRef: DestroyRef): void {
    const roomId = this.activeRoomId();
    void this.router.navigate(roomId ? ['/room', roomId] : ['/rooms']).then(() => {
      if (roomId && !destroyRef.destroyed) {
        this.roomStore.triggerStageFocus?.();
      }
    });
  }

  openActiveRoomHostProfile(destroyRef: DestroyRef): void {
    const hostId = this.activeRoomHostId()?.trim();
    if (!hostId || !this.profilePreviews) return;
    const hostSpeaker = this.activeRoomHost();
    this.profilePreviews.loadPreview({
      userId: hostId,
      target: { kind: 'host', muted: hostSpeaker?.muted ?? false },
      currentUserId: this.userId() ?? null,
      destroyRef,
      notFoundMessage: "That profile isn't available anymore.",
      onReady: (data) => {
        if (destroyRef.destroyed) return;
        openHostProfileDialog(
          this.dialog,
          data,
          (profileId?: string) => {
            if (!destroyRef.destroyed) {
              void this.router.navigate(profileId ? ['/people', profileId] : ['/profile']);
            }
          },
          this.bottomSheet,
        );
      },
    });
  }

  toggleActiveRoomMic(): void {
    this.roomStore.toggleSelfMic?.((res) => {
      if (!res.ok && res.message) {
        this.toast.show(res.message);
      }
    });
  }

  resumeActiveRoomAudio(): void {
    this.roomStore.resumeAudioRecovery?.();
  }

  leaveActiveRoom(destroyRef: DestroyRef): void {
    const roomId = this.activeRoomId();
    if (!roomId) return;

    const candidates = this.buildSuccessorCandidates();
    if (this.roomStore.stage.isHost() && candidates.length > 0) {
      this.promptSuccessorAndLeave(roomId, candidates, destroyRef);
      return;
    }

    this.roomStore.leaveRoom?.((res) => {
      if (!res.ok && res.code === 'HOST_SUCCESSOR_REQUIRED') {
        const retryCandidates = this.buildSuccessorCandidates();
        if (retryCandidates.length > 0 && !destroyRef.destroyed) {
          this.promptSuccessorAndLeave(roomId, retryCandidates, destroyRef);
          return;
        }
      }
      if (!res.ok && !destroyRef.destroyed) {
        this.toast.show(res.message ?? "Couldn't leave the room.");
      }
    });
  }

  loadMe(): void {
    this.identity.loadMe();
  }

  refreshSocialStats(): void {
    this.identity.refreshSocialStats();
  }

  signOut(): void {
    this.roomStore.signOut();
  }

  private buildSuccessorCandidates(): readonly SuccessorCandidate[] {
    const myId = this.roomStore.stage.currentUserId?.() ?? this.userId() ?? '';
    const mods = this.roomStore.stage.moderatorIds?.() ?? new Set<string>();
    const speakers = (this.roomStore.stage.speakers?.() ?? [])
      .filter((s) => s.id !== myId)
      .map((s) => ({
        id: s.id,
        name: s.name,
        initial: s.initial,
        avatarUrl: s.avatarUrl ?? null,
        chipClass: s.chipClass,
        roleLabel: mods.has(s.id) ? 'Moderator · Speaker' : 'Speaker',
      }));
    const listeners = (this.roomStore.stage.listeners?.() ?? [])
      .filter((l) => l.id !== myId)
      .map((l) => ({
        id: l.id,
        name: l.name,
        initial: l.initial,
        avatarUrl: l.avatarUrl ?? null,
        chipClass: l.chipClass,
        roleLabel: mods.has(l.id) ? 'Moderator · Listener' : 'Listener',
      }));
    return [...speakers, ...listeners];
  }

  private promptSuccessorAndLeave(
    roomId: string,
    candidates: readonly SuccessorCandidate[],
    destroyRef: DestroyRef,
  ): void {
    const ref = this.dialog.open<
      ChooseSuccessorDialog,
      ChooseSuccessorDialogData,
      ChooseSuccessorDialogResult
    >(ChooseSuccessorDialog, {
      width: '440px',
      maxWidth: 'calc(100vw - 24px)',
      data: { candidates },
    });
    ref.afterClosed().subscribe((result) => {
      if (!result || destroyRef.destroyed || this.activeRoomId() !== roomId) return;
      if (result.action === 'end-room') {
        this.roomStore.endRoom?.((res) => {
          if (!res.ok && !destroyRef.destroyed) {
            this.toast.show(res.message ?? "Couldn't end the room.");
          }
        });
        return;
      }
      this.roomStore.leaveRoom?.((res) => {
        if (!res.ok && !destroyRef.destroyed) {
          this.toast.show(res.message ?? "Couldn't leave the room.");
        }
      }, result.successorUserId);
    });
  }
}
