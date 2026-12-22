import { NgTemplateOutlet } from '@angular/common';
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
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatBottomSheet, type MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { map } from 'rxjs';
import type { UserSummaryResponse } from '../../../../core/auth/auth.models';
import { BackendReaction } from '../../../../shared/models/voice-room.model';
import { PEOPLE_PICKER_SHEET } from '../../../../shared/utils/people-picker-sheet';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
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
import { RoomInviteSuggestions } from '../../services/room-invite-suggestions';
import { RoomDialogController } from '../../services/room-dialog-controller';
import { StageInviteDialogController } from '../../services/stage-invite-dialog-controller';
import { AudioRecoveryBanner } from '../../../../layout/ui/audio-recovery-banner/audio-recovery-banner';
import { RoomFacade } from '../../store/room.facade';
import { RoomAudience } from '../../ui/room-audience/room-audience';
import { RoomControls } from '../../ui/room-controls/room-controls';
import { RoomDiscussion } from '../../ui/room-discussion/room-discussion';
import { RoomEngagementPanel } from '../../ui/room-engagement-panel/room-engagement-panel';
import { RoomStage } from '../../ui/room-stage/room-stage';
import { RoomToolbar } from '../../ui/room-toolbar/room-toolbar';
import {
  RoomInviteDialog,
  type RoomInviteDialogData,
} from '../../ui/room-invite-dialog/room-invite-dialog';

@Component({
  selector: 'app-room-page',
  providers: [RoomDialogController, StageInviteDialogController, RoomInviteSuggestions],
  imports: [
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    NgTemplateOutlet,
    AudioRecoveryBanner,
    AppButton,
    RoomToolbar,
    RoomStage,
    RoomAudience,
    RoomControls,
    RoomDiscussion,
    RoomEngagementPanel,
    SkeletonLoader,
  ],
  templateUrl: './room-page.html',
  styleUrl: './room-page.scss',
})
export class RoomPage {
  readonly id = input.required<string>();
  readonly facade = inject(RoomFacade);
  private readonly roomInviteHistory = linkedSignal({
    source: () => ({ room: this.id(), account: this.facade.currentUserId() }),
    computation: () => signal<ReadonlyMap<string, UserSummaryResponse>>(new Map()),
  });
  private readonly inviteSuggestions = inject(RoomInviteSuggestions);
  private readonly dialogs = inject(RoomDialogController);
  private readonly stageInviteDialogs = inject(StageInviteDialogController);
  readonly showStageInviteShortcut = computed(() => {
    const invite = this.facade.activeSelfInvite();
    return (
      !!invite &&
      invite.roomId === this.id() &&
      this.stageInviteDialogs.reviewableInviteId() === invite.inviteId
    );
  });
  private readonly dialog = inject(MatDialog);
  private readonly bottomSheet = inject(MatBottomSheet);
  private inviteSheet?: MatBottomSheetRef<RoomInviteDialog>;
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly roomStageRef = viewChild<RoomStage>('roomStage');
  private readonly discussion = viewChild(RoomDiscussion);
  private readonly engagementPanel = viewChild(RoomEngagementPanel);
  private readonly engagementPanelElement = viewChild(RoomEngagementPanel, {
    read: ElementRef,
  });

  private readonly keyboardViewport = signal({ open: false, offset: 0 });
  readonly keyboardOpen = computed(() => this.keyboardViewport().open);
  readonly keyboardOffset = computed(() => this.keyboardViewport().offset);
  readonly engagementCardsCollapsed = signal(false);
  readonly mobilePeekFocus = signal<'activity' | 'poll'>('activity');
  readonly activeTurnSpeakerId = signal<string | null>(null);
  readonly nextTurnSpeakerId = signal<string | null>(null);
  readonly selfMicroMicIntent = signal<MicroMicIntent | null>(null);
  private lastFocusTick = this.facade.focusStageTick();
  readonly isCompactMobile = toSignal(
    this.breakpoints.observe('(max-width: 47.99rem)').pipe(map((state) => state.matches)),
    { initialValue: this.breakpoints.isMatched('(max-width: 47.99rem)') },
  );
  readonly activeActivityMode = computed(() => this.facade.engagement()?.activity?.type ?? null);
  readonly compactMobileStage = computed(
    () => this.isCompactMobile() && (this.keyboardOpen() || this.hasExpandedActivity()),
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
  readonly liveDockActivity = computed<'activity' | 'poll' | null>(() => {
    const snapshot = this.facade.engagement();
    const hasPoll = snapshot?.poll?.status === 'OPEN';
    if (snapshot?.activity && hasPoll) return this.mobilePeekFocus();
    if (snapshot?.activity) return 'activity';
    return hasPoll ? 'poll' : null;
  });
  readonly hasExpandedActivity = computed(
    () => Boolean(this.liveDockActivity()) && !this.engagementCardsCollapsed(),
  );
  private readonly isMobilePortrait = toSignal(
    this.breakpoints
      .observe('(max-width: 47.99rem) and (orientation: portrait)')
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  readonly canToggleGameComments = computed(
    () => this.isMobilePortrait() && this.hasExpandedActivity(),
  );
  readonly gameCommentsCollapsed = linkedSignal(() => this.liveDockActivity() !== null);
  readonly effectiveGameCommentsCollapsed = computed(
    () => this.canToggleGameComments() && this.gameCommentsCollapsed(),
  );
  readonly isCurrentRoom = computed(() => this.facade.roomId() === this.id());
  readonly stageSpeakerIds = computed<ReadonlySet<string>>(
    () => new Set(this.facade.speakers().map((s) => s.id)),
  );
  readonly inviteReturnLabel = computed(() => {
    this.id();
    const origin = this.facade.invitationOrigin();
    return origin?.[0] === '/chats'
      ? 'Back to chat'
      : origin?.[0] === '/notifications'
        ? 'Back to alerts'
        : 'Back to rooms';
  });

  readonly isCurrentUserOnStage = computed(() => {
    const uid = this.facade.currentUserId();
    return Boolean(uid && this.facade.speakers().some((s) => s.id === uid));
  });

  constructor() {
    this.dialogs.bindReactivePrompts(this.id);
    effect(() => this.inviteSuggestions.clearIfOutside(this.id(), this.facade.currentUserId()));

    effect(() => {
      const status = this.facade.connectionState().status;
      if (status === 'ended' || status === 'kicked') {
        untracked(() => this.closeRoomOverlays());
      }
    });

    let previousRoomId: string | null = null;
    effect(() => {
      const roomId = this.id();
      if (previousRoomId && previousRoomId !== roomId) {
        untracked(() => this.closeRoomOverlays());
      }
      previousRoomId = roomId;
    });

    this.destroyRef.onDestroy(() => this.closeRoomOverlays());

    effect(() => {
      const currentRoom = this.isCurrentRoom();
      const invite = currentRoom ? this.facade.activeSelfInvite() : null;
      untracked(() =>
        this.stageInviteDialogs.sync(invite, () => this.id(), {
          defer: this.keyboardOpen() || !!this.discussion()?.hasCommentEditorFocus(),
        }),
      );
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

  reviewStageInvite(): void {
    if (!this.showStageInviteShortcut()) return;
    this.stageInviteDialogs.sync(this.facade.activeSelfInvite(), () => this.id(), { reopen: true });
  }

  openRoomInviteDialog(): void {
    const roomId = this.id();
    const currentUserId = this.facade.currentUserId();
    if (!roomId || !currentUserId || this.inviteSheet) return;
    this.inviteSuggestions.open(roomId, currentUserId);
    const activeParticipantIds = new Set([
      currentUserId,
      ...this.facade.speakers().map((speaker) => speaker.id),
      ...this.facade.listeners().map((listener) => listener.id),
    ]);
    const data: RoomInviteDialogData = {
      roomId,
      roomTitle: this.facade.effectiveRoomTitle(),
      practiseLang: this.facade.practiseLangLabel(),
      currentUserId,
      excludedUserIds: activeParticipantIds,
      confirmedInvites: this.roomInviteHistory(),
      suggestions: this.inviteSuggestions,
      onCopyLink: () => this.facade.copyRoomLink(),
      onShareLink: () => this.facade.shareRoomLink(),
    };

    if (this.isCompactMobile()) {
      const sheet = this.bottomSheet.open<RoomInviteDialog, RoomInviteDialogData>(
        RoomInviteDialog,
        {
          ...PEOPLE_PICKER_SHEET,
          ariaLabel: 'Invite people',
          data,
        },
      );
      this.inviteSheet = sheet;
      sheet.afterDismissed().subscribe(() => {
        if (this.inviteSheet === sheet) this.inviteSheet = undefined;
      });
      return;
    }

    this.dialog.open<RoomInviteDialog, RoomInviteDialogData, void>(RoomInviteDialog, {
      data,
      autoFocus: 'dialog',
      width: 'min(520px, 92vw)',
      maxWidth: '92vw',
      maxHeight: '84dvh',
    });
  }

  private closeRoomOverlays(): void {
    this.inviteSheet?.dismiss();
    this.dialog.closeAll();
  }

  openEndRoomDialog(): void {
    const roomId = this.id();
    this.dialogs.openEndRoom(roomId, () => this.isStillInRoom(roomId));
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

  prepareRoomActivity(): void {
    const live = this.liveDockActivity();
    if (live) {
      const panel = this.engagementPanel();
      panel?.selectMobileCard(live);
      panel?.expandCards();
      if (this.keyboardOpen() && typeof document !== 'undefined') {
        const active = document.activeElement;
        if (active instanceof HTMLElement) active.blur();
      }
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
    let restingHeight = window.innerHeight;
    let restingWidth = window.innerWidth;
    let frame = 0;

    const update = () => {
      const active = document.activeElement;
      const editing =
        active !== null &&
        this.host.nativeElement.contains(active) &&
        active.matches(
          'textarea, input:not([type=checkbox]):not([type=radio]), [contenteditable=true]',
        ) &&
        !active.matches(':disabled, [readonly], [inputmode=none]');

      // Android can resize the layout viewport itself; Safari can leave it in
      // place. Only the latter needs padding, but both need the typing layout.
      if (!editing || restingWidth !== window.innerWidth) {
        restingHeight = window.innerHeight;
        restingWidth = window.innerWidth;
      }
      const offset = Math.round(window.innerHeight - vv.height);
      const open =
        editing &&
        Math.abs(vv.scale - 1) < 0.02 &&
        restingHeight - vv.height > KEYBOARD_OFFSET_THRESHOLD_PX;
      const padding = open && offset > KEYBOARD_OFFSET_THRESHOLD_PX ? offset : 0;
      const current = this.keyboardViewport();
      if (current.open !== open || current.offset !== padding) {
        this.keyboardViewport.set({ open, offset: padding });
      }
    };

    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    update();
    vv.addEventListener('resize', schedule);
    window.addEventListener('resize', schedule);
    window.addEventListener('focusin', schedule);
    window.addEventListener('focusout', schedule);
    this.destroyRef.onDestroy(() => {
      cancelAnimationFrame(frame);
      vv.removeEventListener('resize', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('focusin', schedule);
      window.removeEventListener('focusout', schedule);
    });
  }
}
