import { DOCUMENT, isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import type { BackendReaction } from '../../../../shared/models/voice-room.model';
import type {
  CommentActionEvent,
  CommentMenuAction,
  CommentTextSegment,
  DiscussionMessage,
  MessageTranslation,
} from '../../models/live-room.model';
import { canCopyMessage, canPinOrCorrectMessage } from '../../utils/chat-scroll.utils';
import { notebookPhraseForMessage } from '../../utils/chat-learning.utils';
import { canModerateTargetUser } from '../../utils/room-moderation.utils';
import { UserIdentity } from '../../../../shared/ui/user-identity/user-identity';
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
    UserIdentity,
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
  readonly savedInNotebook = input(false);
  readonly translation = input<MessageTranslation | null>(null);

  readonly openProfile = output<DiscussionMessage>();
  readonly openMentionProfile = output<string>();
  readonly toggleReaction = output<{
    messageId: string;
    reaction: BackendReaction;
  }>();
  readonly commentAction = output<CommentActionEvent>();
  readonly mediaLoad = output<void>();

  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);

  /** GIF playback: reduced-motion starts paused on a captured still frame. */
  readonly gifPlaying = linkedSignal({
    source: () => this.message().gifUrl ?? null,
    computation: () =>
      !(
        isPlatformBrowser(this.platformId) &&
        this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ),
  });
  readonly gifStillFailed = signal(false);

  toggleGif(): void {
    this.gifPlaying.update((playing) => !playing);
  }

  /** Freeze the current frame into the canvas; falls back to a labelled still. */
  captureGifStill(img: HTMLImageElement, canvas: HTMLCanvasElement): void {
    if (this.gifPlaying() || !img.naturalWidth || !img.naturalHeight) return;
    try {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('no 2d context');
      context.drawImage(img, 0, 0);
      this.gifStillFailed.set(false);
    } catch {
      this.gifStillFailed.set(true);
    }
  }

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

  readonly canTranslate = computed(() => this.canCopy() && !this.isSystemMessage());

  readonly canSaveWord = computed(
    () => !this.isSystemMessage() && notebookPhraseForMessage(this.message()) !== null,
  );

  readonly hasActions = computed(
    () =>
      (this.canCorrect() && this.canSend()) ||
      this.canTranslate() ||
      this.canSaveWord() ||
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
    if (action === 'correct' && !this.canCorrect()) return;
    if (action === 'reply' && !this.canReply()) return;
    if (action === 'save-word' && !this.canSaveWord()) return;
    if (action === 'translate' && !this.canTranslate()) return;
    this.commentAction.emit({ action, message: this.message() });
  }
}
