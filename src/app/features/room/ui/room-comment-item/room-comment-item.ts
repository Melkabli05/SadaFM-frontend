import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { NativeActionMenuTrigger } from '../../../../core/native/native-action-menu-trigger';
import type { NativeActionMenuGroup } from '../../../../core/native/native-action-menu';
import type { BackendReaction } from '../../../../shared/models/voice-room.model';
import type {
  CommentActionEvent,
  CommentMenuAction,
  CommentTextSegment,
  DiscussionMessage,
} from '../../models/live-room.model';
import { canCopyMessage, canPinOrCorrectMessage } from '../../utils/chat-scroll.utils';
import { canModerateTargetUser } from '../../utils/room-moderation.utils';
import { RoomCommentCorrection } from '../room-comment-correction/room-comment-correction';
import { RoomCommentReactions } from '../room-comment-reactions/room-comment-reactions';

@Component({
  selector: 'app-room-comment-item',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    NativeActionMenuTrigger,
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
  readonly isSystemMessage = computed(() => Boolean(this.message().isSystem));
  readonly canPin = computed(() => canPinOrCorrectMessage(this.message()));
  readonly canCorrect = computed(() => canPinOrCorrectMessage(this.message()));
  readonly canCopy = computed(() => canCopyMessage(this.message()));
  readonly canReply = computed(() => this.canSend() && !this.isSystemMessage());

  readonly canInviteAuthorToMic = computed(() => {
    const msg = this.message();
    return (
      !msg.isSystem &&
      this.effectiveCanModerate() &&
      Boolean(msg.authorId) &&
      !msg.isYou &&
      !msg.isHost &&
      !this.stageSpeakerIds().has(msg.authorId ?? '')
    );
  });

  readonly canMuteAuthor = computed(() => {
    const msg = this.message();
    if (msg.isSystem || msg.isYou || msg.isHost || !msg.authorId) return false;
    return canModerateTargetUser({
      isHost: this.isHost(),
      isModerator: this.canModerate() && !this.isHost(),
      currentUserId: '',
      hostId: null,
      moderatorIds: this.moderatorIds(),
      targetUserId: msg.authorId,
    });
  });

  readonly canDelete = computed(() => {
    const msg = this.message();
    return this.isHost() || (this.effectiveCanModerate() && !msg.isHost && !msg.isSystem);
  });

  readonly canSaveToNotes = computed(() => this.canCopy() && !this.isSystemMessage());

  readonly isAuthorMuted = computed(() => {
    const authorId = this.message().authorId;
    return Boolean(authorId && this.mutedUsers().has(authorId));
  });

  readonly isPinned = computed(() => this.pinnedMessageId() === this.message().id);
  readonly nativeMenuGroups = computed<readonly NativeActionMenuGroup[]>(() => {
    const items = [];
    if (this.canReply() && this.canCorrect()) {
      items.push({ id: 'correct', label: 'Correct', icon: 'edit' });
    }
    if (this.canReply()) items.push({ id: 'reply', label: 'Reply', icon: 'reply' });
    if (this.effectiveCanModerate() && this.canPin()) {
      items.push({
        id: 'pin',
        label: this.isPinned() ? 'Unpin from stage' : 'Pin to stage',
        icon: 'push_pin',
      });
    }
    if (this.canInviteAuthorToMic()) {
      items.push({ id: 'invite-mic', label: 'Invite to mic', icon: 'record_voice_over' });
    }
    if (this.canSaveToNotes()) {
      items.push({
        id: 'save-note',
        label: this.savedInNotes() ? 'Saved in notes' : 'Save to notes',
        icon: this.savedInNotes() ? 'bookmark' : 'bookmark_add',
      });
    }
    if (this.canCopy()) items.push({ id: 'copy', label: 'Copy', icon: 'content_copy' });
    if (this.canMuteAuthor()) {
      items.push({
        id: 'mute',
        label: this.isAuthorMuted() ? 'Unmute in chat' : 'Mute in chat',
        icon: this.isAuthorMuted() ? 'chat' : 'speaker_notes_off',
      });
    }
    if (this.canDelete()) {
      items.push({ id: 'delete', label: 'Delete', icon: 'delete_outline', destructive: true });
    }
    return [{ items }];
  });
  readonly hasActions = computed(() =>
    this.nativeMenuGroups().some((group) => group.items.length > 0),
  );

  readonly systemRoleLabel = computed(() => {
    switch (this.message().systemKind) {
      case 'hint':
        return 'Word hint';
      case 'result':
        return 'Round result';
      case 'explanation':
        return 'Round note';
      default:
        return 'System notice';
    }
  });

  readonly systemIcon = computed(() => {
    switch (this.message().systemKind) {
      case 'hint':
        return 'lightbulb';
      case 'result':
        return 'verified';
      default:
        return 'info';
    }
  });

  readonly directedIndicatorLabel = computed(() =>
    this.message().directedToYouReason === 'mention' ? 'Mentioned you' : 'Replied to you',
  );

  readonly actionsAriaLabel = computed(() => {
    const msg = this.message();
    return msg.isSystem
      ? 'Actions for System message'
      : `Comment actions for ${msg.author}'s message`;
  });

  emitAction(action: CommentMenuAction): void {
    if (action === 'correct' && !(this.canReply() && this.canCorrect())) return;
    if (action === 'reply' && !this.canReply()) return;
    if (action === 'pin' && !(this.effectiveCanModerate() && this.canPin())) return;
    if (action === 'invite-mic' && !this.canInviteAuthorToMic()) return;
    if (action === 'save-note' && !this.canSaveToNotes()) return;
    if (action === 'copy' && !this.canCopy()) return;
    if (action === 'mute' && !this.canMuteAuthor()) return;
    if (action === 'delete' && !this.canDelete()) return;
    this.commentAction.emit({ action, message: this.message() });
  }

  onNativeMenuSelect(id: string): void {
    switch (id) {
      case 'correct':
      case 'reply':
      case 'pin':
      case 'invite-mic':
      case 'save-note':
      case 'copy':
      case 'mute':
      case 'delete':
        this.emitAction(id);
        break;
    }
  }
}
