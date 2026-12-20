import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatRippleModule } from '@angular/material/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  type BackendReaction,
  type CommentMentionDto,
  type EngagementMode,
  type GifItem,
} from '../../../../shared/models/voice-room.model';
import {
  MessageComposer,
  type MessageComposerInputEvent,
} from '../../../../shared/ui/message-composer/message-composer';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import { avatarChipClassFor } from '../../../../shared/utils/avatar-chip.utils';
import {
  blockDroppedImage,
  blockPastedImage,
  containsBlockedImage,
  sanitizeUserText,
} from '../../../../shared/utils/form-validators';
import { preloadNotoReactionAnimations } from '../../../../shared/utils/noto-emoji.utils';
import type {
  CommentActionEvent,
  CommentMention,
  CommentTextSegment,
  DiscussionMessage,
  DiscussionThreadGroup,
  MessageTranslation,
  RoomMentionCandidate,
} from '../../models/live-room.model';
import { RoomChatScrollController } from '../../services/room-chat-scroll-controller';
import { RoomMentionHelper } from '../../services/room-mention-helper';
import { canPinOrCorrectMessage } from '../../utils/chat-scroll.utils';
import { applyStoryTwist } from '../../utils/room-engagement-suggestions';
import { formatMentionHandle, mentionOptionId } from '../../utils/comment-mention.utils';
import { groupMessagesIntoThreads, resolveReplySelection } from '../../utils/comment-thread.utils';
import { buildDiscussionTopicPresentation } from '../../utils/discussion-topic.utils';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { RoomCommentItem } from '../room-comment-item/room-comment-item';
import type { RoomControls } from '../room-controls/room-controls';
import { RoomDiscussionTopic } from '../room-discussion-topic/room-discussion-topic';
import { RoomMentionMenu } from '../room-mention-menu/room-mention-menu';

function normalizedCorrectionText(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

@Component({
  selector: 'app-room-discussion',
  providers: [RoomChatScrollController, RoomMentionHelper],
  imports: [
    NgTemplateOutlet,
    MatButtonModule,
    MatIconModule,
    MatRippleModule,
    MatTooltipModule,
    MessageComposer,
    RoomCommentItem,
    RoomDiscussionTopic,
    RoomMentionMenu,
    SkeletonLoader,
    AppButton,
  ],
  templateUrl: './room-discussion.html',
  styleUrl: './room-discussion.scss',
})
export class RoomDiscussion {
  private readonly scroller = inject(RoomChatScrollController);
  private readonly mentionHelper = inject(RoomMentionHelper);
  private readonly discMessagesRef = viewChild<ElementRef<HTMLDivElement>>('discMessages');
  private readonly discScrollRef = viewChild<ElementRef<HTMLDivElement>>('discScroll');
  private readonly composerRef = viewChild(MessageComposer);
  private readonly topicRef = viewChild(RoomDiscussionTopic);

  readonly inlineControls = input<RoomControls | null>(null);
  readonly roomId = input<string>('');
  readonly messages = input.required<readonly DiscussionMessage[]>();
  readonly loading = input(false);
  readonly chatError = input.required<boolean>();
  readonly replyTarget = input<string | null>(null);
  readonly replyTargetCommentId = input<string | null>(null);
  readonly correcting = input(false);
  readonly correctingCommentId = input<string | null>(null);
  readonly pinnedTopic = input<string | null>(null);
  readonly pinnedMessageId = input<string | null>(null);
  readonly isHost = input(false);
  readonly canModerate = input(false);
  readonly moderatorIds = input<ReadonlySet<string>>(new Set());
  readonly stageSpeakerIds = input<ReadonlySet<string>>(new Set());
  readonly canSend = input(true);
  readonly hideEmptyChat = input(false);
  readonly canToggleComments = input(false);
  readonly commentsCollapsed = input(false);
  readonly currentUserId = input<string>('');
  readonly mentionCandidates = input<readonly RoomMentionCandidate[] | undefined>(undefined);
  readonly roomParticipants = input<readonly RoomMentionCandidate[]>([]);
  readonly mutedUsers = input<ReadonlySet<string>>(new Set());
  readonly savedNotebookIds = input<ReadonlySet<string>>(new Set());
  readonly translations = input<ReadonlyMap<string, MessageTranslation>>(new Map());
  readonly gifResults = input<readonly GifItem[]>([]);
  readonly gifLoading = input(false);
  readonly gifError = input(false);
  readonly sending = input(false);
  readonly activeActivityMode = input<EngagementMode | null>(null);
  readonly isStoryTurn = input(false);
  readonly storyRoundKey = input<string | null>(null);

  readonly toggleComments = output<void>();
  readonly topicChange = output<string>();
  readonly searchGifs = output<string>();
  readonly sendGif = output<GifItem>();
  readonly retryChat = output<void>();
  readonly replyCleared = output<void>();
  readonly sendMessage = output<string>();
  readonly toggleReaction = output<{
    messageId: string;
    reaction: BackendReaction;
  }>();
  readonly commentAction = output<CommentActionEvent>();
  readonly openProfile = output<DiscussionMessage>();
  readonly openMentionProfile = output<string>();
  readonly chatScrolledAwayChange = output<boolean>();
  readonly submitStoryLine = output<string>();

  readonly showNewMessagesPill = this.scroller.showNewMessagesPill;
  readonly unreadCount = this.scroller.unreadCount;
  readonly isScrolledAway = this.scroller.isScrolledAway;
  readonly latestMessagesLabel = this.scroller.latestMessagesLabel;
  readonly draftMessage = signal('');
  readonly draftTip = signal('');
  readonly showCorrectionTip = signal(false);
  readonly editingTopic = signal(false);
  readonly replyingToTopic = signal(false);
  readonly storyComposerMode = signal(false);
  readonly effectiveCanModerate = computed(() => this.isHost() || this.canModerate());

  readonly expandedThreadIds = signal<ReadonlySet<string>>(new Set());
  readonly seenDirectedReplyIds = signal<ReadonlySet<string>>(new Set());
  readonly threadGroups = computed<readonly DiscussionThreadGroup[]>(() =>
    groupMessagesIntoThreads(
      this.messages(),
      this.expandedThreadIds(),
      this.seenDirectedReplyIds(),
    ),
  );

  readonly skeletonMessages = [
    { id: 1, authorWidth: '68px', lines: 2, hasReaction: false, isReply: false },
    { id: 2, authorWidth: '82px', lines: 2, hasReaction: true, isReply: false },
    { id: 3, authorWidth: '60px', lines: 1, hasReaction: false, isReply: true },
    { id: 4, authorWidth: '76px', lines: 2, hasReaction: true, isReply: false },
  ] as const;

  readonly draftMentions = this.mentionHelper.mentions;
  readonly composerCaretIndex = this.mentionHelper.caretIndex;
  readonly highlightedMentionIndex = this.mentionHelper.highlightedIndex;
  readonly activeMentionTrigger = this.mentionHelper.activeTrigger;
  readonly filteredMentionCandidates = this.mentionHelper.filteredCandidates;
  readonly mentionMenuOpen = this.mentionHelper.isMenuOpen;
  private readonly mentionSelectionAnnouncement = signal('');
  private readonly draftsByContext = new Map<string, string>();
  private readonly tipsByContext = new Map<string, string>();
  private readonly mentionsByContext = new Map<string, readonly CommentMention[]>();
  private activeDraftContext = 'normal';

  readonly activeMentionOptionId = computed<string | null>(() => {
    if (!this.mentionMenuOpen()) return null;
    const active = this.mentionHelper.highlightedCandidate();
    return active ? mentionOptionId(active.userId) : null;
  });

  readonly mentionAnnouncement = computed<string>(() => {
    if (this.mentionMenuOpen()) {
      const list = this.filteredMentionCandidates();
      const active = this.mentionHelper.highlightedCandidate();
      const countLabel =
        list.length === 1 ? '1 person available.' : `${list.length} people available.`;
      const secondaryHandle = active?.username ? `, @${active.username}` : '';
      return active
        ? `${countLabel} ${active.displayName}${secondaryHandle}, ${active.roleLabel}.`
        : countLabel;
    }
    return this.mentionSelectionAnnouncement();
  });

  readonly topicReplyPreview = computed<string | null>(() => {
    if (
      !this.canSend() ||
      !this.replyingToTopic() ||
      this.editingTopic() ||
      this.replyTarget() ||
      this.correcting()
    ) {
      return null;
    }
    return buildDiscussionTopicPresentation(this.pinnedTopic())?.replyPreview ?? null;
  });

  readonly activeComposerContextLabel = computed<string | null>(() => {
    if (this.correcting()) return 'Correcting';
    if (this.replyTarget()) return 'Replying to';
    if (this.topicReplyPreview()) return 'Topic';
    return null;
  });

  readonly activeComposerContextTarget = computed<string | null>(() => {
    if (this.replyTarget()) return this.replyTarget();
    if (this.correcting()) {
      const commentId = this.correctingCommentId();
      return this.messages().find((item) => item.id === commentId)?.author ?? null;
    }
    return this.topicReplyPreview();
  });

  readonly activeComposerContextDescription = computed<string | null>(() => {
    if (this.correcting()) return this.correctionSourceText() || null;
    const commentId = this.replyTargetCommentId();
    if (!commentId) return null;
    const message = this.messages().find((item) => item.id === commentId);
    if (!message) return null;
    if (message.gifUrl) return 'GIF';
    if (message.correction) {
      return message.correction.correctedParts.map((part) => part.text).join('');
    }
    return message.text || null;
  });

  readonly activeComposerContextIcon = computed<string>(() => {
    if (this.correcting()) return 'edit_note';
    if (this.replyTarget()) return 'reply';
    return 'push_pin';
  });

  readonly activeComposerDismissLabel = computed<string>(() =>
    this.correcting()
      ? 'Cancel correction'
      : this.topicReplyPreview()
        ? 'Cancel topic reply'
        : 'Cancel reply',
  );

  readonly correctionSourceText = computed(() => {
    const commentId = this.correctingCommentId();
    if (!commentId) return '';
    const message = this.messages().find((item) => item.id === commentId);
    return message?.correctionSourceText ?? message?.text ?? '';
  });

  readonly correctionIsUnchanged = computed(
    () =>
      this.correcting() &&
      normalizedCorrectionText(this.draftMessage()) ===
        normalizedCorrectionText(this.correctionSourceText()),
  );

  readonly draftContextKey = computed(() => {
    if (this.correcting()) return `correction:${this.correctingCommentId() ?? ''}`;
    if (this.replyTarget()) {
      return `reply:${this.replyTargetCommentId() ?? this.replyTarget()}`;
    }
    if (this.topicReplyPreview()) return `topic:${this.pinnedTopic()?.trim() ?? ''}`;
    const round = this.storyRoundKey();
    if (round && this.effectiveStoryComposerMode()) return `story:${round}`;
    return 'normal';
  });

  readonly canToggleStoryComposer = computed(
    () =>
      this.activeActivityMode() === 'FINISH_SENTENCE' &&
      this.isStoryTurn() &&
      this.canSend() &&
      !this.correcting() &&
      !this.replyTarget() &&
      !this.replyingToTopic(),
  );

  readonly effectiveStoryComposerMode = computed(
    () => this.canToggleStoryComposer() && this.storyComposerMode(),
  );

  readonly composerPlaceholder = computed(() => {
    if (!this.canSend()) return "You're muted in chat";
    if (this.correcting()) return 'Write the correction…';
    const target = this.replyTarget();
    if (target) return `Reply to ${target}…`;
    if (this.topicReplyPreview()) return 'Reply to pinned topic…';
    if (this.effectiveStoryComposerMode()) return 'Add the next story line…';
    return this.inlineControls() ? 'Message…' : 'Say something…';
  });

  readonly composerAriaLabel = computed(() => {
    if (this.correcting()) return 'Write the correction…';
    const target = this.replyTarget();
    if (target) return `Reply to ${target}`;
    if (this.topicReplyPreview()) return 'Reply to pinned topic';
    if (this.effectiveStoryComposerMode()) return 'Add a line to the story';
    return 'Message the room';
  });

  readonly conversationStarters = [
    'Hello everyone! 👋 Where are you from?',
    'Hi! What are you practising today?',
    'Hello! How long have you been learning?',
  ] as const;

  /** Append a suggestion — never overwrite a draft already in progress. */
  useConversationStarter(starter: string = this.conversationStarters[0]): void {
    const current = this.draftMessage();
    if (current.includes(starter)) {
      this.composerRef()?.focus(current.length);
      return;
    }
    const next = current.trim() ? `${current.replace(/\s+$/, '')} ${starter}` : starter;
    this.draftMessage.set(next);
    this.composerRef()?.focus(next.length);
  }

  private draftStorageKey(context: string): string | null {
    const roomId = this.roomId();
    return roomId ? `sadafm:room-draft:${roomId}:${context}` : null;
  }

  private readStoredDraft(context: string): string | null {
    const key = this.draftStorageKey(context);
    if (!key) return null;
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private writeStoredDraft(context: string, value: string): void {
    const key = this.draftStorageKey(context);
    if (!key) return;
    try {
      if (value) sessionStorage.setItem(key, value);
      else sessionStorage.removeItem(key);
    } catch {
      // Storage can be unavailable (private mode / quota); draft stays in memory.
    }
  }

  readonly mentionOptionId = mentionOptionId;

  constructor() {
    this.mentionHelper.bindParticipantSources({
      participants: this.roomParticipants,
      candidates: this.mentionCandidates,
      currentUserId: this.currentUserId,
    });
    effect(() => {
      this.mentionHelper.setEnabled(this.canSend() && !this.correcting());
    });

    effect(() =>
      this.restoreComposerContext(
        this.draftContextKey(),
        this.correcting() ? this.correctionSourceText() : '',
      ),
    );

    // Restore the room-scoped draft (sessionStorage) when entering a room,
    // and persist edits so leaving/rejoining in the same tab keeps the draft.
    let loadedRoomId: string | null = null;
    effect(() => {
      const roomId = this.roomId();
      if (!roomId || roomId === loadedRoomId) return;
      loadedRoomId = roomId;
      untracked(() => {
        this.draftsByContext.clear();
        this.tipsByContext.clear();
        this.mentionsByContext.clear();
        this.activeDraftContext = 'normal';
        const stored = this.readStoredDraft('normal') ?? '';
        this.draftMessage.set(stored);
        this.draftTip.set('');
        this.mentionHelper.restoreDraft(stored, []);
      });
    });

    effect(() => {
      const value = this.draftMessage();
      const context = this.draftContextKey();
      untracked(() => {
        if (context === this.activeDraftContext) {
          this.writeStoredDraft(context, value);
        }
      });
    });

    effect(() => {
      const activeMode = this.activeActivityMode();
      const myStoryTurn = this.isStoryTurn();
      if (
        activeMode !== 'FINISH_SENTENCE' ||
        !myStoryTurn ||
        !this.canSend() ||
        this.correcting() ||
        Boolean(this.replyTarget())
      ) {
        this.storyComposerMode.set(false);
      } else if (!untracked(() => this.draftMessage().trim())) {
        this.storyComposerMode.set(true);
      }
    });

    let lastTopicText: string | null = null;
    effect(() => {
      const normalizedTopic = this.pinnedTopic()?.trim() || null;
      const changed = normalizedTopic !== lastTopicText;
      lastTopicText = normalizedTopic;
      if (
        changed ||
        !normalizedTopic ||
        !this.canSend() ||
        Boolean(this.replyTarget()) ||
        this.correcting() ||
        this.editingTopic()
      ) {
        this.replyingToTopic.set(false);
      }
    });

    this.scroller.bind({
      scrollEl: computed(() => (this.commentsCollapsed() ? undefined : this.discScrollRef())),
      messages: this.messages,
      loading: this.loading,
      chatError: this.chatError,
    });

    let lastScrolledAway = false;
    effect(() => {
      const scrolledAway = this.scroller.isScrolledAway();
      if (scrolledAway !== lastScrolledAway) {
        lastScrolledAway = scrolledAway;
        this.chatScrolledAwayChange.emit(scrolledAway);
      }
    });

    afterNextRender(() => {
      preloadNotoReactionAnimations();
    });
  }

  threadToggleLabel(group: DiscussionThreadGroup): string {
    if (group.isExpanded) {
      return group.replyCount === 1 ? 'Hide reply' : `Hide ${group.replyCount} replies`;
    }
    return group.replyCount === 1 ? 'View 1 reply' : `View ${group.replyCount} replies`;
  }

  toggleThread(rootId: string, event?: Event): void {
    const triggerEl = event?.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    if (triggerEl) {
      this.scroller.captureThreadAnchor(triggerEl);
    }

    const willExpand = !this.expandedThreadIds().has(rootId);
    this.expandedThreadIds.update((prev): ReadonlySet<string> => {
      const next = new Set(prev);
      if (willExpand) next.add(rootId);
      else next.delete(rootId);
      return next;
    });

    if (willExpand) {
      const group = this.threadGroups().find((g) => g.root.id === rootId);
      if (group) {
        const directedIds = group.replies.filter((r) => r.isDirectedToYou).map((r) => r.id);
        if (directedIds.length > 0) {
          this.seenDirectedReplyIds.update((prev): ReadonlySet<string> => {
            const next = new Set(prev);
            for (const id of directedIds) next.add(id);
            return next;
          });
        }
      }
    }
  }

  commentSegments(msg: DiscussionMessage): readonly CommentTextSegment[] {
    return this.mentionHelper.buildSegments(
      msg.text,
      msg.mentions,
      this.fallbackParticipantsFromMessages(),
    );
  }

  onCommentAction(event: CommentActionEvent): void {
    if (event.action === 'reply') {
      this.onReplyTo(event.message);
      return;
    }
    if (event.action === 'correct') {
      this.onCorrectMessage(event.message);
      return;
    }
    this.commentAction.emit(event);
  }

  onReplyTo(message: DiscussionMessage): void {
    const selection = resolveReplySelection(message, this.messages());
    this.restoreComposerContext(`reply:${selection.parentCommentId}`);
    this.commentAction.emit({ action: 'reply', message });

    if (selection.autoMentionAuthor && selection.replyToUserId) {
      const candidate = this.mentionHelper.findParticipant(selection.replyToUserId);
      const displayName = candidate?.displayName ?? message.author;
      const handle = candidate?.handle ?? formatMentionHandle(null, displayName);
      const applied = this.mentionHelper.prependReplyMention(this.draftMessage(), {
        userId: selection.replyToUserId,
        displayName,
        handle,
      });
      this.draftMessage.set(applied.nextText);
      this.composerRef()?.focus(applied.nextText.length);
      return;
    }

    this.composerRef()?.focus();
  }

  onEngageTopic(): void {
    if (!this.canSend() || !this.pinnedTopic()?.trim()) return;
    this.restoreComposerContext(`topic:${this.pinnedTopic()?.trim() ?? ''}`);
    if (this.replyTarget()) {
      this.replyCleared.emit();
    }
    this.topicRef()?.collapse();
    this.replyingToTopic.set(true);
    this.composerRef()?.focus();
  }

  onCorrectMessage(message: DiscussionMessage): void {
    if (!canPinOrCorrectMessage(message)) return;
    this.commentAction.emit({ action: 'correct', message });
    this.restoreComposerContext(
      `correction:${message.id}`,
      message.correctionSourceText ?? message.text,
    );
    this.composerRef()?.focus();
  }

  clearReplyTarget(): void {
    this.replyingToTopic.set(false);
    if (this.replyTarget()) {
      this.replyCleared.emit();
    }
  }

  consumeTip(): string | undefined {
    if (!this.correcting()) return undefined;
    const cleaned = sanitizeUserText(this.draftTip());
    return cleaned || undefined;
  }

  consumeMentions(sentText: string): readonly CommentMentionDto[] {
    if (this.correcting()) return [];
    return this.mentionHelper.generateMentionTokens(
      sentText,
      this.fallbackParticipantsFromMessages(),
    );
  }

  toggleStoryComposerMode(): void {
    if (!this.canToggleStoryComposer()) return;
    this.storyComposerMode.update((v) => !v);
    this.composerRef()?.focus();
  }

  suggestStoryTwist(twist: string): void {
    if (!this.canToggleStoryComposer()) return;
    this.storyComposerMode.set(true);
    this.draftMessage.set(applyStoryTwist(this.draftMessage(), twist));
    this.composerRef()?.focus();
  }

  clearSentDraft(sent: string, context = this.activeDraftContext): void {
    const storedDraft =
      context === this.activeDraftContext
        ? untracked(() => this.draftMessage())
        : (this.draftsByContext.get(context) ?? '');
    const current = sanitizeUserText(storedDraft, { allowNewlines: true });
    if (current === sent) {
      this.writeStoredDraft(context, '');
      this.draftsByContext.set(context, '');
      this.tipsByContext.set(context, '');
      this.mentionsByContext.set(context, []);
      if (context !== this.activeDraftContext) return;
      this.draftMessage.set('');
      this.draftTip.set('');
      this.showCorrectionTip.set(false);
      this.replyingToTopic.set(false);
      this.mentionSelectionAnnouncement.set('');
      this.mentionHelper.restoreDraft('', []);
    }
  }

  onTipInput(event: Event): void {
    const value = event.target instanceof HTMLInputElement ? event.target.value : '';
    this.draftTip.set(containsBlockedImage(value) ? '' : value);
  }

  toggleCorrectionTip(): void {
    this.showCorrectionTip.update((showing) => !showing);
  }

  onTipPaste(event: ClipboardEvent): void {
    blockPastedImage(event);
  }

  onTipDrop(event: DragEvent): void {
    blockDroppedImage(event);
  }

  onComposerTyping(event: MessageComposerInputEvent): void {
    this.mentionSelectionAnnouncement.set('');
    this.mentionHelper.onInputChange(event.value, event.caretIndex);
  }

  onComposerCaretChange(event: MessageComposerInputEvent): void {
    this.mentionHelper.syncCaret(event.value, event.caretIndex);
  }

  onComposerKeydown(event: KeyboardEvent): void {
    if (!this.mentionMenuOpen()) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.mentionHelper.moveHighlight(1);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.mentionHelper.moveHighlight(-1);
      return;
    }
    if ((event.key === 'Enter' && !event.shiftKey) || event.key === 'Tab') {
      const picked = this.mentionHelper.highlightedCandidate();
      if (picked) {
        this.selectMentionCandidate(picked, event);
        return;
      }
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.mentionSelectionAnnouncement.set('');
      this.mentionHelper.dismiss();
    }
  }

  selectMentionCandidate(candidate: RoomMentionCandidate, event?: Event): void {
    event?.preventDefault();
    const applied = this.mentionHelper.selectCandidate(candidate, this.draftMessage());
    if (!applied) return;
    this.draftMessage.set(applied.nextText);
    this.mentionSelectionAnnouncement.set(`Mentioned ${candidate.displayName}.`);
    this.composerRef()?.focus(applied.nextCaret);
  }

  onSubmitMessage(text: string): void {
    if (this.correctionIsUnchanged() || this.draftContextKey() !== this.activeDraftContext) return;
    this.expandActiveReplyThread();
    this.scroller.markForceScrollBottom();
    if (this.effectiveStoryComposerMode()) {
      this.submitStoryLine.emit(text);
    } else {
      this.sendMessage.emit(text);
    }
    this.scroller.scrollToLatest();
  }

  onSelectGif(item: GifItem): void {
    this.expandActiveReplyThread();
    this.replyingToTopic.set(false);
    this.scroller.markForceScrollBottom();
    this.sendGif.emit(item);
    this.scroller.scrollToLatest();
  }

  onMediaLoad(): void {
    this.scroller.onMediaLoad();
  }

  onScrollMessages(): void {
    this.scroller.onScroll();
  }

  onJumpToNewest(): void {
    this.discMessagesRef()?.nativeElement.focus({ preventScroll: true });
    this.scroller.scrollToLatest();
  }

  private expandActiveReplyThread(): void {
    const replyId = this.replyTargetCommentId();
    if (!replyId) return;
    const msg = this.messages().find((m) => m.id === replyId);
    const rootId = msg?.threadRootId ?? replyId;
    this.expandedThreadIds.update((prev): ReadonlySet<string> => {
      if (prev.has(rootId)) return prev;
      return new Set(prev).add(rootId);
    });
  }

  private restoreComposerContext(nextContext: string, initialDraft = ''): void {
    if (nextContext === this.activeDraftContext) return;

    this.draftsByContext.set(
      this.activeDraftContext,
      untracked(() => this.draftMessage()),
    );
    this.tipsByContext.set(
      this.activeDraftContext,
      untracked(() => this.draftTip()),
    );
    this.mentionsByContext.set(
      this.activeDraftContext,
      untracked(() => this.draftMentions()),
    );
    this.activeDraftContext = nextContext;

    const savedTip = this.tipsByContext.get(nextContext) ?? '';
    const savedDraft =
      this.draftsByContext.get(nextContext) ?? this.readStoredDraft(nextContext) ?? initialDraft;
    const savedMentions = this.mentionsByContext.get(nextContext) ?? [];
    this.draftMessage.set(savedDraft);
    this.draftTip.set(savedTip);
    this.mentionHelper.restoreDraft(savedDraft, savedMentions);
    this.showCorrectionTip.set(Boolean(savedTip));
  }

  private fallbackParticipantsFromMessages(): readonly RoomMentionCandidate[] {
    const seen = new Set<string>();
    const list: RoomMentionCandidate[] = [];
    for (const msg of this.messages()) {
      if (!msg.authorId || seen.has(msg.authorId)) continue;
      seen.add(msg.authorId);
      list.push({
        userId: msg.authorId,
        displayName: msg.author,
        username: '',
        handle: formatMentionHandle(null, msg.author),
        avatarUrl: msg.avatarUrl ?? null,
        avatarText: msg.avatarText,
        avatarClass: msg.avatarClass || avatarChipClassFor(msg.authorId),
        roleLabel: msg.isHost ? 'Host' : 'Member',
      });
    }
    return list;
  }
}
