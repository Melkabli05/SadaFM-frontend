import { Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatRippleModule } from '@angular/material/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import {
  type BackendReaction,
  REACTION_CATALOG,
  type ReactionPresentation,
} from '../../../../shared/models/voice-room.model';
import { AnimatedEmoji } from '../../../../shared/ui/animated-emoji/animated-emoji';
import {
  preloadNotoReactionAnimations,
  REACTION_BURST_DURATION_MS,
  ROOM_REACTION_LAUNCH_MS,
} from '../../../../shared/utils/noto-emoji.utils';
import type {
  CommentActionEvent,
  CommentMenuAction,
  CommentTextSegment,
  DiscussionMessage,
} from '../../models/live-room.model';
import {
  canCopyMessage,
  canCorrectMessage,
  canPinMessageToStage,
} from '../../utils/chat-scroll.utils';
import { canModerateTargetUser } from '../../utils/room-moderation.utils';

interface LocalReactionBurst {
  readonly id: number;
  readonly code: BackendReaction;
  readonly emoji: string;
}

@Component({
  selector: 'app-room-comment-item',
  imports: [AnimatedEmoji, MatButtonModule, MatIconModule, MatMenuModule, MatRippleModule],
  templateUrl: './room-comment-item.html',
  styleUrl: './room-comment-item.scss',
})
export class RoomCommentItem {
  private readonly destroyRef = inject(DestroyRef);
  private readonly chipBurstTimers = new Map<BackendReaction, ReturnType<typeof setTimeout>>();
  private messageBurstTimer: ReturnType<typeof setTimeout> | null = null;
  private messageBurstSeq = 0;

  readonly message = input.required<DiscussionMessage>();
  readonly segments = input.required<readonly CommentTextSegment[]>();
  readonly isReply = input(false);
  readonly currentUserId = input('');
  readonly canSend = input(true);
  readonly isHost = input(false);
  readonly canModerate = input(false);
  readonly moderatorIds = input<ReadonlySet<string>>(new Set());
  readonly mutedUsers = input<ReadonlySet<string>>(new Set());
  readonly pinnedMessageId = input<string | null>(null);
  readonly isCorrecting = input(false);

  readonly openProfile = output<DiscussionMessage>();
  readonly openMentionProfile = output<string>();
  readonly toggleReaction = output<{ messageId: string; reaction: BackendReaction }>();
  readonly commentAction = output<CommentActionEvent>();
  readonly mediaLoad = output<void>();

  readonly reactionEmojis = REACTION_CATALOG;
  readonly activePickerReaction = signal<BackendReaction | null>(null);
  readonly hoveredChipCode = signal<BackendReaction | null>(null);
  readonly burstingChipCodes = signal<ReadonlySet<BackendReaction>>(new Set());
  readonly reactionBurst = signal<LocalReactionBurst | null>(null);

  readonly effectiveCanModerate = computed(() => this.isHost() || this.canModerate());
  readonly canPin = computed(() => canPinMessageToStage(this.message()));
  readonly canCorrect = computed(() => canCorrectMessage(this.message()));
  readonly canCopy = computed(() => canCopyMessage(this.message()));

  readonly canMuteAuthor = computed(() => {
    const msg = this.message();
    if (msg.isYou || msg.isHost || !msg.authorId) return false;
    return canModerateTargetUser({
      isHost: this.isHost(),
      isModerator: this.canModerate() && !this.isHost(),
      currentUserId: '',
      hostId: null,
      moderatorIds: this.moderatorIds(),
      targetUserId: msg.authorId,
    });
  });

  readonly canDelete = computed(
    () => this.isHost() || (this.effectiveCanModerate() && !this.message().isHost),
  );

  readonly hasActions = computed(
    () =>
      this.canSend() ||
      this.canCopy() ||
      (this.effectiveCanModerate() && this.canPin()) ||
      this.canMuteAuthor() ||
      this.canDelete(),
  );

  readonly isAuthorMuted = computed(() => {
    const authorId = this.message().authorId;
    return Boolean(authorId && this.mutedUsers().has(authorId));
  });

  readonly isPinned = computed(() => this.pinnedMessageId() === this.message().id);

  readonly directedIndicatorLabel = computed(() =>
    this.message().directedToYouReason === 'mention' ? 'Mentioned you' : 'Replied to you',
  );

  readonly actionsAriaLabel = computed(
    () => `Comment actions for ${this.message().author}'s message`,
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      for (const timer of this.chipBurstTimers.values()) {
        clearTimeout(timer);
      }
      this.chipBurstTimers.clear();
      if (this.messageBurstTimer !== null) {
        clearTimeout(this.messageBurstTimer);
        this.messageBurstTimer = null;
      }
    });
  }

  onReactionMenuOpened(): void {
    preloadNotoReactionAnimations();
  }

  isEmojiActive(emoji: string): boolean {
    return this.message().reactions.some((r) => r.emoji === emoji && r.active);
  }

  setActivePickerReaction(code: BackendReaction): void {
    this.activePickerReaction.set(code);
  }

  clearActivePickerReaction(code?: BackendReaction): void {
    if (code === undefined || this.activePickerReaction() === code) {
      this.activePickerReaction.set(null);
    }
  }

  setHoveredChip(code: BackendReaction): void {
    this.hoveredChipCode.set(code);
  }

  clearHoveredChip(code: BackendReaction): void {
    if (this.hoveredChipCode() === code) {
      this.hoveredChipCode.set(null);
    }
  }

  isChipBursting(code: BackendReaction): boolean {
    return this.burstingChipCodes().has(code);
  }

  isChipAnimated(code: BackendReaction): boolean {
    return this.hoveredChipCode() === code || this.burstingChipCodes().has(code);
  }

  onToggleReactionChip(code: BackendReaction): void {
    if (!this.canSend()) return;
    this.triggerChipBurst(code);
    this.toggleReaction.emit({ messageId: this.message().id, reaction: code });
  }

  onPickReaction(opt: ReactionPresentation): void {
    this.activePickerReaction.set(null);
    this.triggerChipBurst(opt.code);
    this.triggerReactionBurst(opt);
    this.toggleReaction.emit({ messageId: this.message().id, reaction: opt.code });
  }

  emitAction(action: CommentMenuAction): void {
    if (action === 'correct' && !this.canCorrect()) return;
    this.commentAction.emit({ action, message: this.message() });
  }

  onEmojiRowKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const row = event.currentTarget as HTMLElement;
    const items = Array.from(row.querySelectorAll<HTMLButtonElement>('[mat-menu-item]'));
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    if (index === -1 || items.length === 0) return;

    event.preventDefault();
    event.stopPropagation();
    const next = (index + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  }

  private triggerChipBurst(code: BackendReaction): void {
    const existing = this.chipBurstTimers.get(code);
    if (existing !== undefined) {
      clearTimeout(existing);
    }
    this.burstingChipCodes.update((prev): ReadonlySet<BackendReaction> => new Set(prev).add(code));
    const timer = setTimeout(() => {
      this.chipBurstTimers.delete(code);
      this.burstingChipCodes.update((prev): ReadonlySet<BackendReaction> => {
        if (!prev.has(code)) return prev;
        const next = new Set(prev);
        next.delete(code);
        return next;
      });
    }, REACTION_BURST_DURATION_MS);
    this.chipBurstTimers.set(code, timer);
  }

  private triggerReactionBurst(opt: ReactionPresentation): void {
    if (this.messageBurstTimer !== null) {
      clearTimeout(this.messageBurstTimer);
    }
    const id = ++this.messageBurstSeq;
    this.reactionBurst.set({ id, code: opt.code, emoji: opt.emoji });
    this.messageBurstTimer = setTimeout(() => {
      this.messageBurstTimer = null;
      if (this.reactionBurst()?.id === id) {
        this.reactionBurst.set(null);
      }
    }, ROOM_REACTION_LAUNCH_MS);
  }
}
