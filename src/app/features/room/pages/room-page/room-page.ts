import { BreakpointObserver } from '@angular/cdk/layout';
import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { map } from 'rxjs';
import { ToastNotifier } from '../../../../core/services/toast-notifier';
import { BackendReaction } from '../../../../shared/models/voice-room.model';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import { KEYBOARD_OFFSET_THRESHOLD_PX } from '../../constants/room.constants';
import {
  CommentActionEvent,
  DiscussionMessage,
  ListenerMenuAction,
  MicroMicIntent,
  ProfilePreviewTarget,
  RoomListener,
  RoomSpeaker,
  SpeakerMenuAction,
} from '../../models/live-room.model';
import { RoomDialogController } from '../../services/room-dialog-controller';
import { StageInviteDialogController } from '../../services/stage-invite-dialog-controller';
import { AudioRecoveryBanner } from '../../../../layout/ui/audio-recovery-banner/audio-recovery-banner';
import { RoomFacade } from '../../store/room.facade';
import { RoomAudience } from '../../ui/room-audience/room-audience';
import { RoomControls } from '../../ui/room-controls/room-controls';
import { RoomDiscussion } from '../../ui/room-discussion/room-discussion';
import { RoomEngagementPanel } from '../../ui/room-engagement-panel/room-engagement-panel';
import { RoomEngagementPeek } from '../../ui/room-engagement-peek/room-engagement-peek';
import { openRoomRecapDialog } from '../../ui/room-recap-dialog/room-recap-dialog';
import { RoomStage } from '../../ui/room-stage/room-stage';
import { RoomToolbar } from '../../ui/room-toolbar/room-toolbar';
import {
  RoomInviteDialog,
  type RoomInviteDialogData,
} from '../../ui/room-invite-dialog/room-invite-dialog';

@Component({
  selector: 'app-room-page',
  providers: [RoomDialogController, StageInviteDialogController],
  imports: [
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    AudioRecoveryBanner,
    RoomToolbar,
    RoomStage,
    RoomAudience,
    RoomControls,
    RoomDiscussion,
    RoomEngagementPanel,
    RoomEngagementPeek,
    SkeletonLoader,
  ],
  templateUrl: './room-page.html',
  styleUrl: './room-page.scss',
})
export class RoomPage {
  readonly id = input.required<string>();
  readonly facade = inject(RoomFacade);
  private readonly dialogs = inject(RoomDialogController);
  private readonly stageInviteDialogs = inject(StageInviteDialogController);
  private readonly dialog = inject(MatDialog);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly toast = inject(ToastNotifier);
  private readonly destroyRef = inject(DestroyRef);

  private readonly roomStageRef = viewChild<RoomStage>('roomStage');
  private readonly discussion = viewChild(RoomDiscussion);
  private readonly engagementPanel = viewChild(RoomEngagementPanel);
  private readonly engagementPanelElement = viewChild(RoomEngagementPanel, { read: ElementRef });

  readonly keyboardOffset = signal(0);
  readonly engagementCardsCollapsed = signal(false);
  readonly mobilePeekFocus = signal<'activity' | 'poll'>('activity');
  readonly dismissedPeekPollId = signal<string | null>(null);
  readonly activeTurnSpeakerId = signal<string | null>(null);
  readonly nextTurnSpeakerId = signal<string | null>(null);
  readonly selfMicroMicIntent = signal<MicroMicIntent | null>(null);
  private lastFocusTick = this.facade.focusStageTick();
  readonly isCompactMobile = toSignal(
    this.breakpoints.observe('(max-width: 47.99rem)').pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  readonly peekEngagementSnapshot = this.facade.engagement;
  readonly peekWordMeta = computed(() => this.engagementPanel()?.wordPeekMeta() ?? null);
  readonly peekQuizMeta = computed(() => this.engagementPanel()?.quizPeekMeta() ?? null);
  readonly peekTruthsMeta = computed(() => this.engagementPanel()?.truthsPeekMeta() ?? null);
  readonly peekStoryMeta = computed(() => this.engagementPanel()?.storyPeekMeta() ?? null);
  readonly peekHotSeatMeta = computed(() => this.engagementPanel()?.hotSeatPeekMeta() ?? null);
  readonly activeActivityMode = computed(() => this.facade.engagement()?.activity?.type ?? null);
  readonly compactMobileStage = computed(
    () =>
      this.isCompactMobile() &&
      (this.keyboardOffset() > 0 ||
        (Boolean(this.facade.engagement()?.activity) && !this.engagementCardsCollapsed())),
  );
  readonly storyComposerRoundKey = computed(() => {
    const activity = this.facade.engagement()?.activity;
    return activity?.type === 'FINISH_SENTENCE' ? `${activity.id}:${activity.turn ?? 0}` : null;
  });
  readonly isMyStoryTurn = computed(() => {
    const act = this.facade.engagement()?.activity;
    const uid = this.facade.currentUserId();
    return Boolean(
      act?.type === 'FINISH_SENTENCE' &&
      uid &&
      act.speakerUserId === uid &&
      !act.storyLineSubmitted &&
      this.isCurrentUserOnStage(),
    );
  });
  readonly peekVisiblePoll = computed(() => {
    const activePoll = this.facade.engagement()?.poll ?? null;
    return activePoll?.status === 'CLOSED' && this.dismissedPeekPollId() === activePoll.id
      ? null
      : activePoll;
  });
  readonly liveDockActivity = computed<'activity' | 'poll' | null>(() => {
    const hasActivity = Boolean(this.facade.engagement()?.activity);
    const hasPoll = this.peekVisiblePoll()?.status === 'OPEN';
    if (hasActivity && hasPoll) return this.mobilePeekFocus();
    if (hasActivity) return 'activity';
    return hasPoll ? 'poll' : null;
  });
  readonly showMobileDiscussionPeek = computed(
    () =>
      this.isCompactMobile() &&
      Boolean(this.peekEngagementSnapshot()?.activity || this.peekVisiblePoll()) &&
      (this.keyboardOffset() > 0 || this.engagementCardsCollapsed()),
  );
  readonly isCurrentRoom = computed(() => this.facade.roomId() === this.id());
  readonly stageSpeakerIds = computed<ReadonlySet<string>>(
    () => new Set(this.facade.speakers().map((s) => s.id)),
  );
  readonly isCurrentUserOnStage = computed(() => {
    const uid = this.facade.currentUserId();
    return Boolean(uid && this.facade.speakers().some((s) => s.id === uid));
  });

  constructor() {
    this.dialogs.bindReactivePrompts(this.id);

    effect(() => {
      const status = this.facade.connectionState().status;
      if (status === 'ended' || status === 'kicked') {
        untracked(() => this.dialog.closeAll());
      }
    });

    let previousRoomId: string | null = null;
    effect(() => {
      const roomId = this.id();
      if (previousRoomId && previousRoomId !== roomId) {
        untracked(() => this.dialog.closeAll());
      }
      previousRoomId = roomId;
    });

    this.destroyRef.onDestroy(() => this.dialog.closeAll());

    effect(() => {
      const currentRoom = this.isCurrentRoom();
      const invite = currentRoom ? this.facade.activeSelfInvite() : null;
      untracked(() => this.stageInviteDialogs.sync(invite, () => this.id()));
    });

    let wasOnMicroMic = false;
    effect(() => {
      const nowOnMicroMic = this.facade
        .speakers()
        .some((speaker) => speaker.isYou && speaker.seatMode === 'MICRO_MIC');
      if (wasOnMicroMic && !nowOnMicroMic) {
        untracked(() => this.selfMicroMicIntent.set(null));
      }
      wasOnMicroMic = nowOnMicroMic;
    });

    effect(() => {
      const roomId = this.id();
      untracked(() => this.facade.enterRoom(roomId));
    });

    effect(() => {
      const activeId = this.id();
      this.facade.syncPageTitle(activeId);
    });

    afterNextRender(() => {
      this.bindVisualViewportKeyboard();
    });

    afterRenderEffect({
      write: () => {
        const tick = this.facade.focusStageTick();
        const stage = this.roomStageRef();
        if (stage && tick > this.lastFocusTick) {
          this.lastFocusTick = tick;
          stage.focusStage();
        }
      },
    });
  }

  openEditRoomDialog(): void {
    const roomId = this.id();
    this.dialogs.openEditRoom(roomId, () => this.isStillInRoom(roomId));
  }

  openRoomInviteDialog(): void {
    const compact = this.isCompactMobile();
    const activeParticipantIds = new Set([
      this.facade.currentUserId(),
      ...this.facade.speakers().map((speaker) => speaker.id),
      ...this.facade.listeners().map((listener) => listener.id),
    ]);
    const data: RoomInviteDialogData = {
      roomId: this.id(),
      roomTitle: this.facade.effectiveRoomTitle(),
      practiseLang: this.facade.practiseLangLabel(),
      currentUserId: this.facade.currentUserId(),
      excludedUserIds: activeParticipantIds,
      onCopyLink: () => this.facade.copyRoomLink(),
      onShareLink: () => this.facade.shareRoomLink(),
    };

    this.dialog.open<RoomInviteDialog, RoomInviteDialogData, void>(RoomInviteDialog, {
      data,
      autoFocus: 'dialog',
      width: compact ? '100%' : 'min(520px, 92vw)',
      maxWidth: compact ? '100vw' : '92vw',
      maxHeight: compact ? '90dvh' : '84dvh',
      ...(compact ? { panelClass: 'spd-sheet-panel', position: { bottom: '0px' } } : {}),
    });
  }

  openEndRoomDialog(): void {
    const roomId = this.id();
    this.dialogs.openEndRoom(roomId, () => this.isStillInRoom(roomId));
  }

  openSessionRecap(): void {
    const recap = this.facade.getLiveRecapSnapshot();
    if (!recap) return;
    openRoomRecapDialog(this.dialog, this.breakpoints, recap, this.toast, { isLive: true });
  }

  toggleMiniPlayer(): void {
    this.facade.toggleMiniPlayer(this.id(), () => this.openEndRoomDialog());
  }

  openProfilePreview(id: string, target: ProfilePreviewTarget): void {
    this.dialogs.openProfilePreview(id, target);
  }

  onOpenCommentProfile(msg: DiscussionMessage): void {
    if (!msg.authorId) return;
    this.onOpenParticipantProfile(msg.authorId);
  }

  onOpenParticipantProfile(userId: string): void {
    if (!userId) return;
    const speaker = this.facade.speakers().find((s) => s.id === userId);
    const target: ProfilePreviewTarget = speaker
      ? { kind: speaker.role, muted: speaker.muted }
      : this.facade.listeners().some((l) => l.id === userId)
        ? { kind: 'listener' }
        : { kind: 'member' };
    this.openProfilePreview(userId, target);
  }

  onSendMessage(text: string): void {
    const discussion = this.discussion();
    const draftContext = discussion?.draftContextKey();
    const tip = discussion?.consumeTip();
    const mentions = discussion?.consumeMentions(text);
    this.facade.sendMessage(
      this.id(),
      text,
      () => {
        discussion?.clearSentDraft(text, draftContext);
      },
      tip,
      mentions,
    );
  }

  onSubmitStoryLine(text: string): void {
    const discussion = this.discussion();
    const draftContext = discussion?.draftContextKey();
    this.facade.appendStoryLine(this.id(), text, () =>
      discussion?.clearSentDraft(text, draftContext),
    );
  }

  onSuggestStoryTwist(twist: string): void {
    this.discussion()?.suggestStoryTwist(twist);
  }

  onCommentAction(event: CommentActionEvent): void {
    if (event.action === 'invite-mic') {
      const authorId = event.message.authorId;
      if (!authorId) return;
      const snippet = (event.message.text || '').trim().replace(/\s+/g, ' ').slice(0, 56);
      const note = snippet
        ? `Loved your note “${snippet}” — want to share it aloud?`
        : 'Great point in chat — want to share it aloud?';
      this.engagementPanel()?.openInviteStudio(authorId, note);
      return;
    }
    this.facade.commentAction(this.id(), {
      action: event.action,
      message: event.message,
    });
  }

  onPracticePinned(phrase: string): void {
    this.facade.practicePinnedPhrase(this.id(), phrase);
  }

  onTryPinnedMicroMic(): void {
    if (!this.selfMicroMicIntent()) {
      this.selfMicroMicIntent.set('pronunciation');
    }
    this.facade.joinMicroMic(this.id(), {
      intent: this.selfMicroMicIntent(),
      requestedMode: 'MICRO_MIC',
      shareIntent: false,
    });
  }

  onTurnSpotlightChange(turn: {
    readonly activeId: string | null;
    readonly nextId: string | null;
  }): void {
    this.activeTurnSpeakerId.set(turn.activeId);
    this.nextTurnSpeakerId.set(turn.nextId);
  }

  onStageReaction(reaction: BackendReaction): void {
    this.facade.sendStageReaction(this.id(), reaction);
  }

  onPeekFocusChange(focus: 'activity' | 'poll'): void {
    this.mobilePeekFocus.set(focus);
    this.engagementPanel()?.selectMobileCard(focus);
  }

  onPeekGuess(event: { readonly activityId: string; readonly choice: number }): void {
    const panel = this.engagementPanel();
    if (panel) {
      panel.onSelectActivityOption(event.activityId, event.choice);
      return;
    }
    this.facade.guessActivity(this.id(), event.activityId, event.choice);
  }

  onExpandEngagementPeek(): void {
    this.engagementPanel()?.expandCards();
    if (this.keyboardOffset() > 0 && typeof document !== 'undefined') {
      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLElement) {
        activeEl.blur();
      }
    }
  }

  prepareRoomActivity(): void {
    const live = this.liveDockActivity();
    if (live) {
      this.onPeekFocusChange(live);
      this.onExpandEngagementPeek();
      const element = this.engagementPanelElement()?.nativeElement as HTMLElement | undefined;
      element?.scrollIntoView?.({ block: 'nearest' });
    } else if (this.facade.canModerate()) {
      this.engagementPanel()?.openStudio('warmup');
    }
  }

  openMicroMicSettings(): void {
    this.engagementPanel()?.openStudio('mic');
  }

  onListenerAction(event: { action: ListenerMenuAction; listener: RoomListener }): void {
    if (event.action === 'invite-mic') {
      this.engagementPanel()?.openInviteStudio(event.listener.id);
      return;
    }

    const roomId = this.id();
    const dispatch = () =>
      this.facade.listenerAction(roomId, event, (id, target) =>
        this.openProfilePreview(id, target),
      );

    if (event.action === 'remove') {
      this.dialogs.confirmRemoveParticipant(
        event.listener.name,
        () => this.isStillInRoom(roomId),
        dispatch,
      );
      return;
    }
    if (event.action === 'transfer-host') {
      const fullStageNote = this.facade.isStageFull()
        ? " The stage is full, so they'll stay listeners until a speaker leaves."
        : '';
      this.dialogs.confirmTransferHost(
        event.listener.name,
        `You'll hand over control of this room to ${event.listener.name}.${fullStageNote}`,
        () => this.isStillInRoom(roomId),
        dispatch,
      );
      return;
    }
    dispatch();
  }

  onSpeakerAction(event: { action: SpeakerMenuAction; speaker: RoomSpeaker }): void {
    const roomId = this.id();
    const dispatch = () =>
      this.facade.speakerAction(roomId, event, (id, target) => this.openProfilePreview(id, target));

    if (event.action === 'remove') {
      this.dialogs.confirmRemoveParticipant(
        event.speaker.name,
        () => this.isStillInRoom(roomId),
        dispatch,
      );
      return;
    }
    if (event.action === 'transfer-host') {
      this.dialogs.confirmTransferHost(
        event.speaker.name,
        `You'll stay on stage as a speaker while ${event.speaker.name} takes over as host.`,
        () => this.isStillInRoom(roomId),
        dispatch,
      );
      return;
    }
    dispatch();
  }

  private isStillInRoom(roomId: string): boolean {
    return this.id() === roomId && this.isCurrentRoom();
  }

  private bindVisualViewportKeyboard(): void {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const updateOffset = () => {
      // Keyboard height = how much the visual viewport shrank. Do NOT subtract
      // vv.offsetTop: on iOS Safari the browser pans the visual viewport down by
      // roughly the keyboard height to keep the focused input visible, so
      // subtracting offsetTop cancels the keyboard out and the offset stays 0 —
      // that is what left the composer behind the keyboard. This page never
      // scrolls the document (fixed full-screen layout), so there is no
      // page-scroll offset to account for.
      const diff = Math.max(0, window.innerHeight - vv.height);
      this.keyboardOffset.set(diff > KEYBOARD_OFFSET_THRESHOLD_PX ? Math.round(diff) : 0);
    };
    const updateSoon = () => {
      // The keyboard animates in/out; recompute on the next frame too, so the
      // offset tracks the animation even if a resize event is missed.
      updateOffset();
      requestAnimationFrame(updateOffset);
    };
    vv.addEventListener('resize', updateOffset);
    vv.addEventListener('scroll', updateOffset);
    window.addEventListener('focusin', updateSoon);
    window.addEventListener('focusout', updateSoon);
    this.destroyRef.onDestroy(() => {
      vv.removeEventListener('resize', updateOffset);
      vv.removeEventListener('scroll', updateOffset);
      window.removeEventListener('focusin', updateSoon);
      window.removeEventListener('focusout', updateSoon);
    });
  }
}
