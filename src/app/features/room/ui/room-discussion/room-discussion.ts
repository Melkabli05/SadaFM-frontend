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
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatRippleModule } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  type BackendReaction,
  type CommentMentionDto,
  type GifItem,
} from '../../../../shared/models/voice-room.model';
import {
  MessageComposer,
  type MessageComposerInputEvent,
} from '../../../../shared/ui/message-composer/message-composer';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import { avatarChipClassFor } from '../../../../shared/utils/avatar-chip.utils';
import { containsBlockedImage, sanitizeUserText } from '../../../../shared/utils/form-validators';
import { preloadNotoReactionAnimations } from '../../../../shared/utils/noto-emoji.utils';
import type {
  CommentActionEvent,
  CommentTextSegment,
  DiscussionMessage,
  DiscussionThreadGroup,
  RoomMentionCandidate,
} from '../../models/live-room.model';
import { RoomMentionHelper } from '../../services/room-mention-helper';
import {
  canCorrectMessage,
  canScrollChat,
  formatLatestMessagesLabel,
  isNearChatBottom,
  resolveScrollPillState,
} from '../../utils/chat-scroll.utils';
import { formatMentionHandle } from '../../utils/comment-mention.utils';
import { groupMessagesIntoThreads, resolveReplySelection } from '../../utils/comment-thread.utils';
import { RoomCommentItem } from '../room-comment-item/room-comment-item';

@Component({
  selector: 'app-room-discussion',
  providers: [RoomMentionHelper],
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatRippleModule,
    MatTooltipModule,
    MessageComposer,
    RoomCommentItem,
    SkeletonLoader,
  ],
  templateUrl: './room-discussion.html',
  styleUrl: './room-discussion.scss',
})
export class RoomDiscussion {
  private readonly destroyRef = inject(DestroyRef);
  private readonly mentionHelper = inject(RoomMentionHelper);
  private readonly discScrollRef = viewChild<ElementRef<HTMLDivElement>>('discScroll');
  private readonly composerRef = viewChild(MessageComposer);

  readonly messages = input.required<readonly DiscussionMessage[]>();
  readonly commentCountLabel = input.required<string>();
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
  readonly canSend = input(true);
  readonly currentUserId = input<string>('');
  readonly mentionCandidates = input<readonly RoomMentionCandidate[] | undefined>(undefined);
  readonly roomParticipants = input<readonly RoomMentionCandidate[]>([]);
  readonly mutedUsers = input<ReadonlySet<string>>(new Set());
  readonly gifResults = input<readonly GifItem[]>([]);
  readonly gifLoading = input(false);
  readonly sending = input(false);

  readonly topicChange = output<string>();
  readonly searchGifs = output<string>();
  readonly sendGif = output<GifItem>();
  readonly retryChat = output<void>();
  readonly refreshChat = output<void>();
  readonly replyCleared = output<void>();
  readonly sendMessage = output<string>();
  readonly emptySendAttempt = output<void>();
  readonly toggleReaction = output<{
    messageId: string;
    reaction: BackendReaction;
  }>();
  readonly commentAction = output<CommentActionEvent>();
  readonly openProfile = output<DiscussionMessage>();
  readonly openMentionProfile = output<string>();

  readonly showNewMessagesPill = signal(false);
  readonly unreadCount = signal(0);
  readonly latestMessagesLabel = computed(() => formatLatestMessagesLabel(this.unreadCount()));
  readonly draftMessage = signal('');
  readonly draftTip = signal('');
  readonly editingTopic = signal(false);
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

  readonly activeMentionOptionId = computed<string | null>(() => {
    if (!this.mentionMenuOpen()) return null;
    const active = this.mentionHelper.highlightedCandidate();
    return active ? this.mentionOptionId(active.userId) : null;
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

  readonly composerPlaceholder = computed(() => {
    if (!this.canSend()) return "You're muted in chat";
    if (this.correcting()) return 'Write the correction…';
    const target = this.replyTarget();
    return target ? `Reply to ${target}…` : 'Say something… type @ to mention';
  });

  readonly composerAriaLabel = computed(() => {
    if (this.correcting()) return 'Write the correction…';
    const target = this.replyTarget();
    return target ? `Reply to ${target}` : 'Message the room';
  });

  private hasInitialScrolled = false;
  private lastMessageCount = 0;
  private lastBottomMessageId: string | null = null;
  private forceScrollBottom = false;
  private isAutoScrolling = false;
  private lastScrollTop = 0;
  private autoScrollTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingThreadAnchor: { readonly el: HTMLElement; readonly top: number } | null = null;

  constructor() {
    this.mentionHelper.bindParticipantSources({
      participants: this.roomParticipants,
      candidates: this.mentionCandidates,
      currentUserId: this.currentUserId,
    });
    effect(() => {
      this.mentionHelper.setEnabled(this.canSend() && !this.correcting());
    });

    afterRenderEffect({
      earlyRead: () => {
        const list = this.messages();
        if (list.length === 0 && (this.loading() || this.chatError())) return null;
        const scrollEl = this.discScrollRef()?.nativeElement;
        if (!scrollEl) return null;
        const metrics = {
          scrollTop: scrollEl.scrollTop,
          scrollHeight: scrollEl.scrollHeight,
          clientHeight: scrollEl.clientHeight,
        };
        const latest = list.at(-1);
        return {
          scrollEl,
          bottom: metrics.scrollHeight,
          nearBottom: isNearChatBottom(metrics),
          scrollable: canScrollChat(metrics),
          messageCount: list.length,
          lastMessageId: latest?.id ?? null,
        };
      },
      write: (readResult) => {
        const snapshot = readResult();
        if (!snapshot) return;

        const { scrollEl, bottom, nearBottom, scrollable, messageCount, lastMessageId } = snapshot;

        if (this.pendingThreadAnchor) {
          const { el, top } = this.pendingThreadAnchor;
          this.pendingThreadAnchor = null;
          if (el.isConnected) {
            const deltaY = el.getBoundingClientRect().top - top;
            if (Math.abs(deltaY) > 1) {
              scrollEl.scrollTop += deltaY;
              this.lastScrollTop = scrollEl.scrollTop;
            }
          }
        }

        const delta = Math.max(0, messageCount - this.lastMessageCount);
        const appended =
          delta > 0 || (lastMessageId !== null && lastMessageId !== this.lastBottomMessageId);
        this.lastMessageCount = messageCount;
        this.lastBottomMessageId = lastMessageId;

        if (!this.hasInitialScrolled) {
          this.hasInitialScrolled = true;
          scrollEl.scrollTop = bottom;
          this.lastScrollTop = scrollEl.scrollTop;
          this.showNewMessagesPill.set(false);
          this.unreadCount.set(0);
        } else if (
          this.forceScrollBottom ||
          (appended && (nearBottom || this.isAutoScrolling))
        ) {
          // Scroll to the post-render height, not the pre-render `bottom`
          // captured in earlyRead: the new message(s) grew the list, so the
          // old target stops short — most visible with tall/GIF messages.
          // Reading scrollHeight now lands exactly on the newest message.
          this.startProgrammaticScrollToBottom(scrollEl);
        } else if (appended) {
          this.showNewMessagesPill.set(true);
          this.unreadCount.update((count) => count + Math.max(1, delta));
        } else if (!scrollable) {
          this.showNewMessagesPill.set(false);
          this.unreadCount.set(0);
          this.clearAutoScroll();
        }
        this.forceScrollBottom = false;
      },
    });

    afterNextRender(() => {
      preloadNotoReactionAnimations();
    });

    this.destroyRef.onDestroy(() => {
      this.clearAutoScroll();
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
      this.pendingThreadAnchor = { el: triggerEl, top: triggerEl.getBoundingClientRect().top };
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

  mentionOptionId(userId: string): string {
    return `mention-opt-${userId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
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

  onCorrectMessage(message: DiscussionMessage): void {
    if (!canCorrectMessage(message)) return;
    this.commentAction.emit({ action: 'correct', message });
    this.composerRef()?.focus();
  }

  onSaveTopic(event: Event, rawValue: string): void {
    event.preventDefault();
    const trimmed = sanitizeUserText(rawValue);
    if (!trimmed && !this.pinnedTopic()) {
      this.editingTopic.set(false);
      return;
    }
    this.topicChange.emit(trimmed);
    this.editingTopic.set(false);
  }

  clearReplyTarget(): void {
    this.draftTip.set('');
    this.replyCleared.emit();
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

  clearSentDraft(sent: string): void {
    if (sanitizeUserText(this.draftMessage(), { allowNewlines: true }) === sent) {
      this.draftMessage.set('');
      this.draftTip.set('');
      this.mentionSelectionAnnouncement.set('');
      this.mentionHelper.resetComposer();
    }
  }

  onTipInput(event: Event): void {
    const value = event.target instanceof HTMLInputElement ? event.target.value : '';
    this.draftTip.set(containsBlockedImage(value) ? '' : value);
  }

  onTipPaste(event: ClipboardEvent): void {
    const clipboard = event.clipboardData;
    if (!clipboard) return;
    const hasImageFile =
      clipboard.files.length > 0 ||
      Array.from(clipboard.items).some(
        (item) => item.kind === 'file' || item.type.startsWith('image/'),
      );
    const pastedText = clipboard.getData('text/plain');
    if (hasImageFile || containsBlockedImage(pastedText)) {
      event.preventDefault();
    }
  }

  onTipDrop(event: DragEvent): void {
    if (event.dataTransfer?.files?.length) {
      event.preventDefault();
      return;
    }
    const droppedText = event.dataTransfer?.getData('text/plain') ?? '';
    if (containsBlockedImage(droppedText)) {
      event.preventDefault();
    }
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
    this.expandActiveReplyThread();
    this.forceScrollBottom = true;
    this.sendMessage.emit(text);
    this.scrollToLatestOrResetPill();
  }

  onSelectGif(item: GifItem): void {
    this.expandActiveReplyThread();
    this.forceScrollBottom = true;
    this.sendGif.emit(item);
    this.scrollToLatestOrResetPill();
  }

  onMediaLoad(): void {
    const scrollEl = this.discScrollRef()?.nativeElement;
    if (!scrollEl) return;
    const metrics = {
      scrollTop: scrollEl.scrollTop,
      scrollHeight: scrollEl.scrollHeight,
      clientHeight: scrollEl.clientHeight,
    };
    if (this.isAutoScrolling || isNearChatBottom(metrics, 160)) {
      this.startProgrammaticScrollToBottom(scrollEl);
    }
  }

  onScrollMessages(): void {
    const scrollEl = this.discScrollRef()?.nativeElement;
    if (!scrollEl) return;
    const next = resolveScrollPillState({
      metrics: {
        scrollTop: scrollEl.scrollTop,
        scrollHeight: scrollEl.scrollHeight,
        clientHeight: scrollEl.clientHeight,
      },
      previousScrollTop: this.lastScrollTop,
      isAutoScrolling: this.isAutoScrolling,
      currentUnreadCount: this.unreadCount(),
    });
    this.lastScrollTop = scrollEl.scrollTop;
    this.showNewMessagesPill.set(next.showPill);
    this.unreadCount.set(next.unreadCount);
    if (!next.isAutoScrolling) {
      this.clearAutoScroll();
    }
  }

  onJumpToNewest(): void {
    this.scrollToLatestOrResetPill();
  }

  private scrollToLatestOrResetPill(): void {
    const scrollEl = this.discScrollRef()?.nativeElement;
    if (scrollEl) {
      this.startProgrammaticScrollToBottom(scrollEl);
    } else {
      this.showNewMessagesPill.set(false);
      this.unreadCount.set(0);
    }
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

  private startProgrammaticScrollToBottom(el: HTMLDivElement, bottom = el.scrollHeight): void {
    this.showNewMessagesPill.set(false);
    this.unreadCount.set(0);
    this.isAutoScrolling = true;
    if (this.autoScrollTimer !== null) {
      clearTimeout(this.autoScrollTimer);
    }
    this.autoScrollTimer = setTimeout(() => {
      this.autoScrollTimer = null;
      this.isAutoScrolling = false;
    }, 650);
    this.scrollToBottomSmooth(el, bottom);
  }

  private clearAutoScroll(): void {
    this.isAutoScrolling = false;
    if (this.autoScrollTimer !== null) {
      clearTimeout(this.autoScrollTimer);
      this.autoScrollTimer = null;
    }
  }

  private scrollToBottomSmooth(el: HTMLDivElement, bottom = el.scrollHeight): void {
    if (typeof el.scrollTo === 'function') {
      el.scrollTo({ top: bottom, behavior: 'smooth' });
    } else {
      el.scrollTop = bottom;
    }
  }
}
