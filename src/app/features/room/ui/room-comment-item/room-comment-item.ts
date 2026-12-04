import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import type { BackendReaction } from '../../../../shared/models/voice-room.model';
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
import { RoomCommentCorrection } from '../room-comment-correction/room-comment-correction';
import { RoomCommentReactions } from '../room-comment-reactions/room-comment-reactions';

@Component({
  selector: 'app-room-comment-item',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    NgTemplateOutlet,
    RoomCommentCorrection,
    RoomCommentReactions,
  ],
  templateUrl: './room-comment-item.html',
  styleUrl: './room-comment-item.scss',
})
export class RoomCommentItem {
  readonly message = input.required<DiscussionMessage>();
  readonly segments = input.required<readonly CommentTextSegment[]>();
  readonly isReply = input(false);
  readonly currentUserId = input('');
  readonly canSend = input(true);
  readonly isHost = input(false);
  readonly canModerate = input(false);
  readonly moderatorIds = input<ReadonlySet<string>>(new Set());
  readonly stageSpeakerIds = input<ReadonlySet<string>>(new Set());
  readonly mutedUsers = input<ReadonlySet<string>>(new Set());
  readonly pinnedMessageId = input<string | null>(null);
  readonly isCorrecting = input(false);
  readonly savedInNotes = input(false);

  readonly openProfile = output<DiscussionMessage>();
  readonly openMentionProfile = output<string>();
  readonly toggleReaction = output<{ messageId: string; reaction: BackendReaction }>();
  readonly commentAction = output<CommentActionEvent>();
  readonly mediaLoad = output<void>();

  readonly effectiveCanModerate = computed(() => this.isHost() || this.canModerate());
  readonly canPin = computed(() => canPinMessageToStage(this.message()));
  readonly canCorrect = computed(() => canCorrectMessage(this.message()));
  readonly canCopy = computed(() => canCopyMessage(this.message()));

  readonly canInviteAuthorToMic = computed(() => {
    const msg = this.message();
    return (
      this.effectiveCanModerate() &&
      Boolean(msg.authorId) &&
      !msg.isYou &&
      !msg.isHost &&
      !this.stageSpeakerIds().has(msg.authorId ?? '')
    );
  });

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
      this.canInviteAuthorToMic() ||
      this.canMuteAuthor() ||
      this.canDelete(),
  );

  readonly isAuthorMuted = computed(() => {
    const authorId = this.message().authorId;
    return Boolean(authorId && this.mutedUsers().has(authorId));
  });

  readonly isPinned = computed(() => this.pinnedMessageId() === this.message().id);
  readonly canSaveToNotes = computed(() => this.canCopy());

  readonly directedIndicatorLabel = computed(() =>
    this.message().directedToYouReason === 'mention' ? 'Mentioned you' : 'Replied to you',
  );

  readonly actionsAriaLabel = computed(
    () => `Comment actions for ${this.message().author}'s message`,
  );

  emitAction(action: CommentMenuAction): void {
    if (action === 'correct' && !this.canCorrect()) return;
    this.commentAction.emit({ action, message: this.message() });
  }
}
