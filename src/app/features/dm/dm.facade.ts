import {
  computed,
  DestroyRef,
  effect,
  inject,
  injectAsync,
  onIdle,
  Service,
  signal,
  untracked,
} from '@angular/core';
import { filter } from 'rxjs';
import { IdentityStore } from '../../core/auth/identity';
import { UsersApi } from '../../core/auth/users-api';
import { ApiError } from '../../core/http/api-error';
import { AppStore } from '../../core/store/app.store';
import { VoiceRoomApi } from '../room/data-access/voice-room-api';
import { RoomsApi } from '../rooms/data-access/rooms-api';
import { DmApi } from './data-access/dm.api';
import { DmSseBridgeService } from './data-access/dm-sse-bridge.service';
import { VoiceNotePlayerService } from './data-access/voice-note-player.service';
import type VoiceNoteRecorderService from './data-access/voice-note-recorder.service';
import type { DmActionResult, DmEmoji, DmMessage, DmReportReason, DmTab } from './models/dm.models';
import { DmStore } from './store/dm.store';
import {
  canEditMessage,
  dmRequest,
  formatVoiceDuration,
  isAllowedKlipyUrl,
} from './utils/dm.utils';

@Service()
export class DmFacade {
  private readonly store = inject(DmStore);
  private readonly api = inject(DmApi);
  private readonly identity = inject(IdentityStore);
  private readonly player = inject(VoiceNotePlayerService);
  private readonly users = inject(UsersApi);
  private readonly rooms = inject(RoomsApi);
  private readonly voiceRooms = inject(VoiceRoomApi);
  private readonly app = inject(AppStore);
  private readonly invitation = signal<{ key: string; requestId: string } | null>(null);
  private readonly inviting = signal(false);
  private readonly getRecorder = injectAsync(
    () => import('./data-access/voice-note-recorder.service'),
    { prefetch: onIdle },
  );
  private readonly recorder = signal<VoiceNoteRecorderService | null>(null);
  private readonly startingVoice = signal(false);
  private scope = new AbortController();

  readonly currentUserId = this.store.currentUserId;
  readonly activeTab = this.store.activeTab;
  readonly conversations = this.store.conversations;
  readonly unreadConversations = this.store.unreadConversations;
  readonly inboxLoading = this.store.inboxLoading;
  readonly inboxError = this.store.inboxError;
  readonly unreadError = this.store.unreadError;
  readonly inboxHasMore = this.store.inboxHasMore;
  readonly loadingMoreInbox = this.store.loadingMoreInbox;
  readonly activeConversationId = this.store.activeConversationId;
  readonly activeConversation = this.store.activeConversation;
  readonly messages = this.store.messages;
  readonly threadSummaryLoading = this.store.threadSummaryLoading;
  readonly threadSummaryError = this.store.threadSummaryError;
  readonly messagesLoading = this.store.messagesLoading;
  readonly messagesError = this.store.messagesError;
  readonly hasOlder = this.store.hasOlder;
  readonly hasNewer = this.store.hasNewer;
  readonly loadingOlder = this.store.loadingOlder;
  readonly loadingNewer = this.store.loadingNewer;
  readonly isDetachedWindow = this.store.isDetachedWindow;
  readonly detachedUnreadCount = this.store.detachedUnreadCount;
  readonly highlightedMessageId = this.store.highlightedMessageId;
  readonly peerTyping = this.store.peerTyping;
  readonly readTarget = this.store.readTarget;
  readonly peerLastReadId = this.store.peerLastReadId;
  readonly replyingTo = this.store.replyingTo;
  readonly editingMessage = this.store.editingMessage;
  readonly canReactInActiveThread = this.store.canReactInActiveThread;
  private readonly roomMicInUse = computed(() => {
    const status = this.app.voiceRoomConnection().status;
    return !!this.app.activeRoomId() || status === 'joining' || status === 'connected';
  });
  readonly voiceNoteLocked = computed(() => this.store.voiceNoteLocked() || this.roomMicInUse());
  readonly uploadingVoice = this.store.uploadingVoice;
  readonly sending = this.store.sending;
  readonly mutationPending = this.store.mutationPending;
  readonly mutationStatus = this.store.mutationStatus;
  readonly pendingMutationKeys = this.store.pendingMutationKeys;
  readonly operationStatus = this.store.operationStatus;
  readonly pendingReadKeys = this.store.pendingReadKeys;
  readonly operationError = this.store.operationError;
  readonly jumpingToMessage = this.store.jumpingToMessage;
  readonly syncing = this.store.syncing;
  readonly savingEdit = this.store.savingEdit;
  readonly handlingRequest = this.store.handlingRequest;
  readonly pendingReactionIds = this.store.pendingReactionIds;
  readonly mutationError = this.store.mutationError;
  readonly isPendingRequest = computed(
    () => this.activeConversation()?.state === 'PENDING_REQUEST',
  );
  readonly playingMessageId = this.player.activeMessageId;
  readonly isVoicePlaying = this.player.isPlaying;
  readonly loadingVoiceId = this.player.loadingId;
  readonly voiceProgressRatio = this.player.progressRatio;
  readonly voicePlaybackRate = this.player.playbackRate;
  readonly voiceErrorMessageId = this.player.errorMessageId;

  readonly recordingState = computed(() =>
    this.startingVoice() ? 'requesting' : (this.recorder()?.state() ?? 'idle'),
  );
  readonly recording = computed(() => this.recordingState() === 'recording');
  readonly recordingElapsedMs = computed(() => this.recorder()?.elapsedMs() ?? 0);
  readonly recordingPeaks = computed(() => this.recorder()?.livePeaks() ?? []);
  readonly recordingError = computed(() => this.recorder()?.error() ?? null);
  readonly pendingVoiceNote = computed(() => this.recorder()?.draft() ?? null);
  readonly formatVoiceDuration = formatVoiceDuration;
  readonly isAllowedKlipyUrl = isAllowedKlipyUrl;

  constructor() {
    inject(DmSseBridgeService);
    effect(() => {
      const id = this.identity.isAuthenticated() ? this.identity.userId() : null;
      untracked(() => this.bindSessionUser(id));
    });
    effect(() => {
      const locked = this.voiceNoteLocked();
      if (locked)
        untracked(() => {
          if (this.recordingState() !== 'idle') this.cancelVoiceRecording();
        });
    });
    inject(DestroyRef).onDestroy(() => {
      this.clearMedia();
      this.scope.abort();
    });
  }

  bindSessionUser(userId: string | null): void {
    if (userId === this.currentUserId()) return;
    this.clearMedia();
    this.player.reset();
    this.store.setCurrentUser(userId);
  }

  showInbox(visible: boolean): void {
    this.store.showInbox(visible);
  }

  selectTab(tab: DmTab): void {
    this.store.setTab(tab);
  }
  retryInbox(): void {
    this.store.retryInbox();
  }
  retryMessages(): void {
    this.store.retryMessages();
  }

  enterThread(conversationId: string | null): void {
    if (conversationId === this.activeConversationId()) return;
    this.clearMedia();
    this.player.reset();
    this.store.openThread(conversationId);
  }

  resolveThreadSummary(): void {
    this.store.resolveThreadSummary();
  }

  readonly loadVoiceRecording = (conversationId: string, id: string, signal: AbortSignal) => {
    const scope = this.scope.signal;
    if (!this.currentUserId() || this.activeConversationId() !== conversationId)
      return Promise.reject(new Error('Voice note unavailable'));
    return dmRequest(this.api.loadVoice(id), AbortSignal.any([scope, signal]));
  };

  canEdit(message: DmMessage): boolean {
    const me = this.currentUserId();
    return !!me && canEditMessage(message, me);
  }
  openOrCreateThread(peer: string) {
    return this.store.openOrCreateConversation(peer);
  }
  loadMoreInbox() {
    return this.store.loadMoreInbox();
  }
  loadOlderMessages() {
    return this.store.loadOlderMessages();
  }
  loadNewerMessages() {
    return this.store.loadNewerMessages();
  }
  jumpToMessage(id: string) {
    return this.store.jumpToMessage(id);
  }
  jumpToLatest(): void {
    this.store.jumpToLatest();
  }
  sendText(body: string) {
    return this.store.sendMessage({ kind: 'TEXT', body: body.trim() });
  }
  sendCorrection(body: string, correctedBody: string, replyToMessageId?: string) {
    return this.store.sendMessage(
      {
        kind: 'CORRECTION',
        body: body.trim(),
        correctedBody: correctedBody.trim(),
        ...(replyToMessageId ? { replyToMessageId } : {}),
      },
      undefined,
      !replyToMessageId,
    );
  }
  sendGif(mediaUrl: string) {
    return this.store.sendMessage({ kind: 'GIF', mediaUrl });
  }
  retryMessage(id: string) {
    return this.store.retryMessage(id);
  }
  startReply(message: DmMessage | null): void {
    this.store.startReply(message);
  }
  startEdit(message: DmMessage | null): void {
    this.store.startEdit(message);
  }
  commitEdit(body: string, correctedBody?: string) {
    return this.store.commitEdit(body, correctedBody);
  }
  async deleteMessage(id: string, scope: 'SELF' | 'EVERYONE') {
    const result = await this.store.deleteMessage(id, scope);
    if (result.ok) this.player.evict(id);
    return result;
  }
  toggleReaction(id: string, emoji: DmEmoji) {
    return this.store.toggleReaction(id, emoji);
  }
  acceptRequest() {
    return this.store.decide('accept');
  }
  async declineRequest() {
    const scope = this.scope.signal;
    const result = await this.store.decide('decline');
    if (!scope.aborted && result.ok) {
      this.clearMedia();
      this.player.reset();
    }
    return result;
  }
  markLatestRead(visibleMessageId?: string) {
    return this.store.markLatestRead(visibleMessageId);
  }
  notifyTyping(active?: boolean): void {
    this.store.notifyTyping(active);
  }
  muteConversation(id: string, until: string | null) {
    return this.store.setMute(id, until);
  }
  archiveConversation(id: string, archived: boolean) {
    return this.store.setArchived(id, archived);
  }

  async reportMessage(
    id: string,
    reason: DmReportReason,
    blockPeerId?: string,
  ): Promise<DmActionResult> {
    const scope = this.scope.signal;
    const result = await this.store.reportMessage(id, reason);
    if (result.ok && !scope.aborted && blockPeerId) await this.blockUser(blockPeerId);
    return result;
  }
  async blockUser(id: string): Promise<void> {
    const scope = this.scope.signal;
    await dmRequest(this.users.block(id), scope);
    if (!scope.aborted) this.store.scheduleRefresh();
  }
  async unblockUser(id: string): Promise<void> {
    const scope = this.scope.signal;
    await dmRequest(this.users.unblock(id), scope);
    if (!scope.aborted) this.store.scheduleRefresh();
  }

  async sendRoomInvite(
    roomId: string,
  ): Promise<DmActionResult | { readonly ok: true; readonly alreadyInvited: true }> {
    const thread = this.activeConversation(),
      scope = this.scope.signal;
    if (!thread || thread.state !== 'ACTIVE' || this.inviting()) {
      return { ok: false, reason: 'Room invitations unavailable' };
    }
    const key = thread.id + ':' + roomId;
    const previous = this.invitation();
    const requestId = previous?.key === key ? previous.requestId : crypto.randomUUID();
    this.invitation.set({ key, requestId });
    this.inviting.set(true);
    try {
      await dmRequest(
        this.voiceRooms.inviteToChat(roomId, thread.peerId, thread.id, requestId),
        scope,
      );
      if (scope.aborted) return { ok: false, reason: 'Conversation changed' };
      return { ok: true }; // The committed invitation arrives over the same DM stream.
    } catch (error) {
      if (
        !scope.aborted &&
        error instanceof ApiError &&
        error.status === 429 &&
        error.type === 'urn:SadaFM:live-communication:problem:room-invitation-already-sent'
      ) {
        return { ok: true, alreadyInvited: true };
      }
      return { ok: false, reason: 'Couldn’t confirm the invitation. Try again.' };
    } finally {
      if (!scope.aborted) this.inviting.set(false);
    }
  }

  async verifyRoomInviteActive(id: string): Promise<'available' | 'unavailable' | 'unknown'> {
    const controller = new AbortController(),
      scope = this.scope.signal;
    const abort = () => controller.abort();
    if (scope.aborted) return 'unknown';
    scope.addEventListener('abort', abort, { once: true });
    try {
      const event = await dmRequest(
        this.rooms
          .roomAvailabilityFeed([id], {
            activity: () => undefined,
            disconnected: abort,
          })
          .pipe(
            filter((entry) => entry.type !== 'ROOM_AVAILABILITY' || entry.roomIds.includes(id)),
          ),
        controller.signal,
      );
      return event.type === 'ROOM_AVAILABILITY'
        ? event.availableRoomIds.includes(id)
          ? 'available'
          : 'unavailable'
        : 'unknown';
    } catch {
      return 'unknown';
    } finally {
      scope.removeEventListener('abort', abort);
      controller.abort();
    }
  }

  async startVoiceRecording(): Promise<void> {
    if (
      this.voiceNoteLocked() ||
      this.startingVoice() ||
      (this.recorder()?.state() ?? 'idle') !== 'idle'
    )
      return;
    const scope = this.scope.signal;
    this.startingVoice.set(true);
    try {
      const recorder = await this.getRecorder();
      if (scope.aborted || this.voiceNoteLocked()) return;
      this.player.stop();
      this.recorder.set(recorder);
      await recorder.start();
    } finally {
      if (!scope.aborted) this.startingVoice.set(false);
    }
  }
  async stopVoiceRecording(): Promise<void> {
    if (this.startingVoice() && !this.recorder()) {
      this.clearMedia();
      return;
    }
    await this.recorder()?.stop();
  }
  cancelVoiceRecording(): void {
    this.clearMedia();
  }
  discardPendingVoice(): void {
    this.recorder()?.discard();
  }
  async sendPendingVoice(): Promise<DmActionResult> {
    const note = this.pendingVoiceNote(),
      scope = this.scope.signal;
    if (!note) return { ok: false, reason: 'No recorded voice note' };
    if (this.uploadingVoice() || this.sending())
      return { ok: false, reason: 'Send already in progress' };
    const result = await this.store.sendVoiceNote(note);
    if (
      !scope.aborted &&
      (result.ok || result.retryClientMsgId) &&
      this.pendingVoiceNote() === note
    )
      this.discardPendingVoice();
    return result;
  }
  toggleVoicePlayback(id: string): Promise<void> {
    if (
      this.recordingState() !== 'idle' ||
      !this.messages().some(
        (message) => message.id === id && !message.deleted && message.hasVoiceNote,
      )
    )
      return Promise.resolve();
    return this.player.toggle(id);
  }
  seekVoicePlayback(id: string, ratio: number): void {
    this.player.seek(id, ratio);
  }
  cycleVoiceSpeed(): void {
    this.player.cycleSpeed();
  }

  private clearMedia(): void {
    this.scope.abort();
    this.scope = new AbortController();
    this.recorder()?.cancel();
    this.recorder.set(null);
    this.startingVoice.set(false);
    this.invitation.set(null);
    this.inviting.set(false);
  }
}
