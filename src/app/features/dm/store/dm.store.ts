import { httpResource } from '@angular/common/http';
import { computed, DestroyRef, effect, inject, Service, signal, untracked } from '@angular/core';
import { describeHttpFailure } from '../../../core/http/api-error';
import { createMutationState } from '../../../shared/utils/mutation-state';
import type { DmInvalidation } from '../../notifications/models/notification.model';
import { DM_LIMITS } from '../constants/dm.constants';
import { DmApi } from '../data-access/dm.api';
import { VoiceNotePlayerService } from '../data-access/voice-note-player.service';
import type {
  DmActionResult,
  DmConversation,
  DmEmoji,
  DmMessage,
  DmPage,
  DmReportReason,
  DmSend,
  DmSendInput,
  DmStreamEvent,
  DmTab,
  DmUnreadCount,
  RecordedVoiceNote,
} from '../models/dm.models';
import {
  buildOptimisticMessage,
  canEditMessage,
  compareMessages,
  compareDmTimestamp,
  inboxPreview,
  dmRequest,
  isAllowedKlipyUrl,
  maskMessage,
  mergeMessages,
} from '../utils/dm.utils';

const ok = { ok: true } as const;
const failed = (reason: string): DmActionResult => ({ ok: false, reason });

function readError(cause: unknown, fallback: string) {
  if (cause === undefined || cause === null) return undefined;
  const { message, problem } = describeHttpFailure(cause, fallback);
  return { ...problem, message };
}

interface Timeline {
  readonly rows: readonly DmMessage[];
  readonly older: string | null;
  readonly newer: string | null;
  readonly detached: boolean;
}
const empty: Timeline = { rows: [], older: null, newer: null, detached: false };
const emptyInbox: DmPage<DmConversation> = { items: [], hasMore: false };
type Overlay = { kind: 'reaction'; emoji: DmEmoji | null } | { kind: 'delete'; self: boolean };

@Service()
export class DmStore {
  private readonly api = inject(DmApi);
  private readonly player = inject(VoiceNotePlayerService);
  private readonly user = signal<string | null>(null);
  private readonly selectedTab = signal<DmTab>('PRIMARY');
  private readonly inboxVisible = signal(false);
  private readonly selectedThread = signal<string | null>(null);
  private readonly latestEnabled = signal(true);
  private readonly inboxResource = httpResource<DmPage<DmConversation>>(() =>
    this.user() && this.inboxVisible() ? this.api.inboxRequest(this.selectedTab()) : undefined,
  );
  private readonly unreadResource = httpResource<DmUnreadCount>(() =>
    this.user() ? this.api.unreadRequest() : undefined,
  );
  private readonly history = httpResource<DmPage<DmMessage>>(() => {
    const id = this.selectedThread();
    return this.user() && id && this.latestEnabled() ? this.api.historyRequest(id) : undefined;
  });
  // Explicit snapshots retain the last successful result even if no view is mounted
  // when a refresh fails. Reset them synchronously when the private scope changes.
  private readonly inbox = signal<DmPage<DmConversation>>(emptyInbox);
  private readonly unread = signal(0);
  private readonly mutations = createMutationState<string>();
  private readonly reads = createMutationState<string>();
  private readonly timeline = signal<Timeline>(empty);
  private readonly overlays = signal<ReadonlyMap<string, Overlay>>(new Map());
  private readonly privacyMasks = new Map<string, boolean>();
  private readonly pending = signal<readonly DmMessage[]>([]);
  private readonly opened = signal<DmConversation | null>(null);
  private readonly highlighted = signal<string | null>(null);
  private readonly typing = signal(false);
  private readonly receipt = signal<string | null>(null);
  private readonly replying = signal<DmMessage | null>(null);
  private readonly editing = signal<DmMessage | null>(null);
  private readonly detachedNew = signal<ReadonlySet<string>>(new Set());
  private session = new AbortController();
  private thread = new AbortController();
  private tab = new AbortController();
  private windowRevision = 0;
  private sequence = 0;
  private lastLiveSequence?: number;
  private readonly liveVersions = new Map<string, number>();
  private readonly beforeHistory: DmStreamEvent[] = [];
  private readonly received = new Set<string>();
  private readonly siblingCreates = new Map<string, DmInvalidation>();
  private syncQueued = false;
  private ready = false;
  private detachedFrom?: DmMessage;
  private lastRead: string | null = null;
  private lastTyping = -Infinity;
  private typingTimer?: ReturnType<typeof setTimeout>;
  private typingStartTimer?: ReturnType<typeof setTimeout>;
  private highlightTimer?: ReturnType<typeof setTimeout>;
  private refreshTimer?: ReturnType<typeof setTimeout>;
  private inboxRefreshTimer?: ReturnType<typeof setTimeout>;

  readonly currentUserId = this.user.asReadonly();
  readonly activeTab = this.selectedTab.asReadonly();
  readonly activeConversationId = this.selectedThread.asReadonly();
  readonly conversations = computed(() => this.inbox().items);
  readonly unreadConversations = this.unread.asReadonly();
  readonly unreadError = computed(() =>
    readError(this.unreadResource.error(), 'Couldn’t load the unread count.'),
  );
  readonly inboxError = computed(() =>
    readError(this.inboxResource.error(), 'Couldn’t load conversations.'),
  );
  readonly inboxLoading = this.inboxResource.isLoading;
  readonly inboxHasMore = computed(() => !!this.inbox().nextCursor);
  readonly loadingMoreInbox = computed(() => this.reads.pendingFor('inbox'));
  readonly messagesLoading = this.history.isLoading;
  readonly messagesError = computed(() =>
    readError(this.history.error(), 'Couldn’t load messages.'),
  );
  readonly hasOlder = computed(() => !!this.timeline().older);
  readonly hasNewer = computed(() => !!this.timeline().newer);
  readonly isDetachedWindow = computed(() => this.timeline().detached);
  readonly detachedUnreadCount = computed(() => this.detachedNew().size);
  readonly highlightedMessageId = this.highlighted.asReadonly();
  readonly peerTyping = this.typing.asReadonly();
  readonly peerLastReadId = this.receipt.asReadonly();
  readonly replyingTo = this.replying.asReadonly();
  readonly editingMessage = this.editing.asReadonly();
  readonly loadingOlder = computed(() => this.reads.pendingFor('older'));
  readonly loadingNewer = computed(() => this.reads.pendingFor('newer'));
  readonly uploadingVoice = computed(() => this.mutations.pendingFor('voice'));
  readonly sending = computed(() => this.mutations.pendingFor('send'));
  readonly mutationPending = this.mutations.isPending;
  readonly mutationStatus = this.mutations.status;
  readonly pendingMutationKeys = this.mutations.pendingKeys;
  readonly operationStatus = this.reads.status;
  readonly pendingReadKeys = this.reads.pendingKeys;
  readonly operationError = this.reads.error;
  readonly jumpingToMessage = computed(() => this.reads.pendingFor('jump'));
  readonly syncing = computed(() => this.reads.pendingFor('sync'));
  readonly handlingRequest = computed(() => this.mutations.pendingFor('request'));
  readonly savingEdit = computed(() => {
    const message = this.editing();
    return !!message && this.mutations.pendingFor('message:' + message.id);
  });
  readonly readTarget = computed(() => {
    const rows = this.timeline().rows,
      me = this.user();
    for (let i = rows.length - 1; i >= 0; i--) {
      const message = rows[i];
      if (message && message.senderId !== me && !message.deleted) return message;
    }
    return null;
  });
  readonly pendingReactionIds = computed<ReadonlySet<string>>(
    () =>
      new Set(
        [...this.overlays()].filter(([, overlay]) => overlay.kind === 'reaction').map(([id]) => id),
      ),
  );
  readonly mutationError = this.mutations.error;
  readonly activeConversation = computed(() => {
    const id = this.selectedThread(),
      opened = this.opened();
    return (
      this.inbox().items.find((entry) => entry.id === id) ??
      (opened?.id === id ? opened : null) ??
      (this.summary.hasValue() && this.summary.value().id === id ? this.summary.value() : null)
    );
  });
  // Resolve direct links whose conversation is outside the loaded inbox page.
  // Inbox navigation reuses its existing summary without sending another GET.
  private readonly summaryId = signal<string | null>(null);
  private readonly summary = httpResource<DmConversation>(() => {
    const id = this.summaryId();
    return this.user() && id && id === this.selectedThread()
      ? this.api.summaryRequest(id)
      : undefined;
  });
  readonly threadSummaryLoading = this.summary.isLoading;
  readonly threadSummaryError = computed(() =>
    readError(this.summary.error(), 'Couldn’t open this conversation.'),
  );

  resolveThreadSummary(): void {
    const id = this.selectedThread();
    if (!id || this.activeConversation()) return;
    if (this.summaryId() === id) this.summary.reload();
    else this.summaryId.set(id);
  }

  readonly canReactInActiveThread = computed(() => this.activeConversation()?.state === 'ACTIVE');
  readonly voiceNoteLocked = computed(() => this.activeConversation()?.state !== 'ACTIVE');
  readonly messages = computed(() => {
    const rows = this.timeline().rows;
    const overlays = this.overlays();
    const pending = this.timeline().detached ? [] : this.pending();
    if (!overlays.size && !pending.length) return rows;
    let visible = pending.length ? mergeMessages(rows, pending) : rows;
    const user = this.user();
    for (const [id, overlay] of overlays) {
      if (overlay.kind === 'delete') visible = maskMessage(visible, id, overlay.self);
      else if (user)
        visible = visible.map((msg) =>
          msg.id !== id || msg.deleted
            ? msg
            : {
                ...msg,
                reactions: [
                  ...msg.reactions.filter((r) => r.userId !== user),
                  ...(overlay.emoji ? [{ userId: user, emoji: overlay.emoji }] : []),
                ],
              },
        );
    }
    return visible;
  });

  constructor() {
    effect(() => {
      if (
        this.user() &&
        this.inboxResource.status() === 'resolved' &&
        this.inboxResource.hasValue()
      )
        this.inbox.set(this.inboxResource.value());
    });
    effect(() => {
      if (
        this.user() &&
        this.unreadResource.status() === 'resolved' &&
        this.unreadResource.hasValue()
      )
        this.unread.set(this.unreadResource.value().unreadConversations);
    });
    effect(() => {
      if (!this.latestEnabled() || this.history.status() !== 'resolved' || !this.history.hasValue())
        return;
      const page = this.history.value();
      untracked(() => {
        this.ready = true;
        if (
          typeof page.sequence === 'number' &&
          Number.isSafeInteger(page.sequence) &&
          page.sequence >= 0
        )
          this.sequence = Math.max(this.sequence, page.sequence);
        const rows = this.applyMasks([...page.items].reverse());
        this.timeline.set({ rows, older: page.nextCursor ?? null, newer: null, detached: false });
        this.reconcilePending(rows);
        for (const event of this.beforeHistory.splice(0)) {
          if ((event.sequence ?? 0) > this.sequence) this.applyRealtime(event);
        }
        if (this.syncQueued) this.scheduleThreadCatchup();
      });
    });
    inject(DestroyRef).onDestroy(() => this.reset());
  }

  setCurrentUser(id: string | null): void {
    if (id === this.user()) return;
    this.reset();
    this.user.set(id);
  }

  reset(): void {
    this.player.reset();
    this.session.abort();
    this.session = new AbortController();
    this.tab.abort();
    this.tab = new AbortController();
    this.clearThread();
    this.user.set(null);
    this.selectedThread.set(null);
    this.selectedTab.set('PRIMARY');
    this.inbox.set(emptyInbox);
    this.unread.set(0);
    this.received.clear();
    clearTimeout(this.inboxRefreshTimer);
    this.inboxRefreshTimer = undefined;
    this.inboxResource.set(emptyInbox);
    this.unreadResource.set({ unreadConversations: 0 });
    this.opened.set(null);
  }

  showInbox(visible: boolean): void {
    this.inboxVisible.set(visible);
  }

  setTab(tab: DmTab): void {
    if (tab === this.selectedTab()) return;
    this.tab.abort();
    this.tab = new AbortController();
    this.reads.clearError();
    this.selectedTab.set(tab);
    this.inbox.set(emptyInbox);
  }

  openThread(id: string | null): void {
    if (id === this.selectedThread()) return;
    this.clearThread();
    this.selectedThread.set(id);
    this.latestEnabled.set(true);
  }

  private clearThread(): void {
    this.thread.abort();
    this.summaryId.set(null);
    this.summary.set(undefined);
    this.mutations.clearError();
    this.reads.clearError();
    this.thread = new AbortController();
    this.sequence = 0;
    this.lastLiveSequence = undefined;
    this.liveVersions.clear();
    this.beforeHistory.length = 0;
    this.siblingCreates.clear();
    this.ready = false;
    this.syncQueued = false;
    this.windowRevision++;
    this.history.set({ items: [], hasMore: false });
    this.timeline.set(empty);
    this.privacyMasks.clear();
    this.pending.set([]);
    this.overlays.set(new Map());
    this.detachedNew.set(new Set());
    this.detachedFrom = undefined;
    this.highlighted.set(null);
    this.typing.set(false);
    this.receipt.set(null);
    this.replying.set(null);
    this.editing.set(null);
    this.lastRead = null;
    this.lastTyping = -Infinity;
    clearTimeout(this.typingTimer);
    this.cancelTyping();
    clearTimeout(this.highlightTimer);
    clearTimeout(this.refreshTimer);
    this.refreshTimer = undefined;
  }

  async openOrCreateConversation(peer: string): Promise<DmConversation> {
    const scope = this.session.signal;
    if (!this.user()) throw new Error('Not signed in');
    const result = await this.mutations.run(
      'open',
      scope,
      (cancel) => dmRequest(this.api.open(peer), cancel),
      'Couldn’t open the conversation.',
    );
    if (!result.ok) throw new Error(result.reason);
    const summary = result.value;
    scope.throwIfAborted();
    this.opened.set(summary);
    if (!summary.archived && !summary.incomingRequest && this.selectedTab() === 'PRIMARY') {
      this.inbox.update((page) => ({
        ...page,
        items: [summary, ...page.items.filter((row) => row.id !== summary.id)],
      }));
    }
    return summary;
  }

  async loadMoreInbox(): Promise<void> {
    const cursor = this.inbox().nextCursor,
      tab = this.selectedTab(),
      scope = this.tab.signal;
    if (!cursor) return;
    await this.reads.run(
      'inbox',
      scope,
      async () => {
        const page = await dmRequest(this.api.inboxPage(tab, cursor), scope);
        if (scope.aborted || cursor !== this.inbox().nextCursor) return;
        this.inbox.update((current) => {
          const ids = new Set(current.items.map((r) => r.id));
          return {
            ...page,
            items: [...current.items, ...page.items.filter((item) => !ids.has(item.id))],
          };
        });
      },
      'Couldn’t load more conversations.',
    );
  }

  loadOlderMessages(): Promise<void> {
    return this.loadPage('older');
  }
  loadNewerMessages(): Promise<void> {
    return this.loadPage('newer');
  }

  private async loadPage(direction: 'older' | 'newer'): Promise<void> {
    const id = this.selectedThread(),
      cursor = this.timeline()[direction];
    const scope = this.thread.signal,
      version = this.windowRevision;
    if (!id || !cursor) return;
    await this.reads.run(
      direction,
      scope,
      async () => {
        const page = await dmRequest(
          this.api.historyPage(id, cursor, direction === 'older' ? 'OLDER' : 'NEWER'),
          scope,
        );
        if (
          scope.aborted ||
          version !== this.windowRevision ||
          cursor !== this.timeline()[direction]
        )
          return;
        this.timeline.update((window) => ({
          ...window,
          // Existing rows may be newer than an in-flight page.
          rows: this.applyMasks(mergeMessages(page.items, window.rows)),
          [direction]: page.nextCursor ?? null,
        }));
      },
      direction === 'older' ? 'Couldn’t load earlier messages.' : 'Couldn’t load newer messages.',
    );
  }

  async jumpToMessage(messageId: string): Promise<DmActionResult> {
    const id = this.selectedThread(),
      scope = this.thread.signal;
    if (!id) return failed('No active conversation');
    if (this.messages().some((message) => message.id === messageId)) {
      this.highlight(messageId);
      return ok;
    }
    const result = await this.reads.run(
      'jump',
      scope,
      async () => {
        const version = ++this.windowRevision;
        const ctx = await dmRequest(this.api.context(id, messageId), scope);
        if (scope.aborted || version !== this.windowRevision) return failed('Conversation changed');
        this.detachedFrom = this.timeline().detached
          ? this.detachedFrom
          : this.timeline().rows.at(-1);
        this.latestEnabled.set(false);
        this.timeline.set({
          rows: this.applyMasks(ctx.items),
          older: ctx.olderCursor ?? null,
          newer: ctx.newerCursor ?? null,
          detached: true,
        });
        this.detachedNew.set(new Set());
        this.highlight(ctx.anchorMessageId);
        return ok;
      },
      'Original message unavailable',
    );
    return result.ok ? result.value : result;
  }

  jumpToLatest(): void {
    this.windowRevision++;
    this.ready = false;
    this.detachedFrom = undefined;
    this.timeline.set(empty);
    this.detachedNew.set(new Set());
    if (this.latestEnabled()) this.history.reload();
    else this.latestEnabled.set(true);
  }

  startReply(message: DmMessage | null): void {
    if (
      message &&
      (message.deleted ||
        message.id.startsWith('temp-') ||
        message.conversationId !== this.selectedThread())
    )
      return;
    this.editing.set(null);
    this.replying.set(message);
  }

  startEdit(message: DmMessage | null): void {
    const me = this.user();
    if (
      message &&
      (!me || message.conversationId !== this.selectedThread() || !canEditMessage(message, me))
    )
      return;
    this.replying.set(null);
    this.editing.set(message);
  }

  async sendMessage(
    input: DmSendInput,
    retry?: DmSend,
    fallbackToCurrentReply = true,
  ): Promise<DmActionResult> {
    const id = this.selectedThread(),
      me = this.user(),
      scope = this.thread.signal;
    if (!id || !me) return failed('No active conversation');
    if (
      'body' in input &&
      (!input.body.trim() ||
        input.body.length >
          (input.kind === 'CORRECTION' ? DM_LIMITS.correctionMaxLength : DM_LIMITS.textMaxLength))
    ) {
      return failed('Check your message text');
    }
    if (
      input.kind === 'CORRECTION' &&
      (!input.correctedBody.trim() || input.correctedBody.length > DM_LIMITS.correctionMaxLength)
    )
      return failed('Check your correction');
    if (input.kind === 'GIF' && !isAllowedKlipyUrl(input.mediaUrl))
      return failed('GIF source is unavailable');
    if (this.uploadingVoice() && input.kind !== 'VOICE_NOTE')
      return failed('Send already in progress');
    const parent = this.replying(),
      replyToMessageId =
        input.replyToMessageId ?? (fallbackToCurrentReply ? parent?.id : undefined);
    const payload = retry ?? {
      ...input,
      clientMsgId: crypto.randomUUID(),
      ...(replyToMessageId ? { replyToMessageId } : {}),
    };
    const quote =
      parent?.id === payload.replyToMessageId
        ? parent
        : (this.messages().find((message) => message.id === payload.replyToMessageId) ?? null);
    this.cancelTyping();
    const result = await this.mutations.run(
      'send',
      scope,
      async (cancel) => {
        if (this.timeline().detached) this.jumpToLatest();
        if (
          (fallbackToCurrentReply || input.kind === 'VOICE_NOTE') &&
          this.replying()?.id === payload.replyToMessageId
        )
          this.replying.set(null);
        this.pending.update((rows) =>
          mergeMessages(rows, [buildOptimisticMessage(id, me, payload, quote)]),
        );
        const committed = await dmRequest(this.api.send(id, payload), cancel);
        if (!cancel.aborted) {
          this.upsert(committed);
          this.patchPreview(committed, true, false);
        }
      },
      'Couldn’t confirm the send. Try again.',
    );
    if (!scope.aborted) {
      for (const change of this.siblingCreates.values()) this.handleSiblingChange(change);
      this.siblingCreates.clear();
    }
    if (!result.ok && result.kind === 'failed' && !scope.aborted) {
      this.pending.update((rows) =>
        rows.map((row) =>
          row.clientMsgId === payload.clientMsgId ? { ...row, deliveryStatus: 'FAILED' } : row,
        ),
      );
      return { ...result, retryClientMsgId: payload.clientMsgId };
    }
    return result;
  }

  retryMessage(clientId: string): Promise<DmActionResult> {
    const pending = this.pending().find(
      (row) => row.clientMsgId === clientId && row.deliveryStatus === 'FAILED',
    );
    return pending?.retryPayload
      ? this.sendMessage(pending.retryPayload, pending.retryPayload)
      : Promise.resolve(failed('Nothing to retry'));
  }

  async sendVoiceNote(note: RecordedVoiceNote): Promise<DmActionResult> {
    const id = this.selectedThread(),
      scope = this.thread.signal;
    if (!id || this.voiceNoteLocked() || this.sending()) return failed('Voice notes unavailable');
    const replyToMessageId = this.replying()?.id;
    const upload = await this.mutations.run(
      'voice',
      scope,
      async (cancel) => {
        const grant = await dmRequest(
          this.api.requestVoiceUpload(id, {
            contentType: note.contentType,
            sizeBytes: note.blob.size,
            durationMs: note.durationMs,
          }),
          cancel,
        );
        cancel.throwIfAborted();
        if (grant.conversationId !== id) throw new Error('Mismatched voice upload grant');
        await dmRequest(this.api.uploadVoice(grant, note.blob, note.contentType), cancel);
        return grant.mediaObjectKey;
      },
      'Voice upload failed.',
    );
    if (!upload.ok) return upload;
    if (scope.aborted) return failed('Conversation changed');
    return this.sendMessage(
      {
        kind: 'VOICE_NOTE',
        mediaObjectKey: upload.value,
        voiceDurationMs: note.durationMs,
        voiceCodec: note.contentType,
        voiceWaveform: note.waveform,
        replyToMessageId,
      },
      undefined,
      false,
    );
  }

  commitEdit(body: string, correctedBody?: string): Promise<DmActionResult> {
    const message = this.editing();
    if (!message) return Promise.resolve(failed('No message selected'));
    return this.messageAction(
      message.id,
      async (scope) => {
        const updated = await dmRequest(
          this.api.edit(message.id, body.trim(), correctedBody?.trim()),
          scope,
        );
        if (!scope.aborted) {
          this.upsert(updated);
          this.patchPreview(updated, false, false);
          if (this.editing()?.id === message.id) this.editing.set(null);
        }
      },
      'Couldn’t save the edit.',
    );
  }

  deleteMessage(id: string, scope: 'SELF' | 'EVERYONE'): Promise<DmActionResult> {
    return this.messageAction(
      id,
      async (cancel) => {
        this.setOverlay(id, { kind: 'delete', self: scope === 'SELF' });
        await dmRequest(this.api.delete(id, scope), cancel);
        if (!cancel.aborted) {
          this.removeLiveMessage(id, scope === 'SELF');
        }
      },
      'Couldn’t delete the message.',
    );
  }

  toggleReaction(id: string, emoji: DmEmoji): Promise<DmActionResult> {
    const me = this.user(),
      thread = this.selectedThread();
    const message = this.timeline().rows.find((row) => row.id === id && !row.deleted);
    if (!me || !thread || !message || !this.canReactInActiveThread())
      return Promise.resolve(failed('Reactions unavailable'));
    return this.messageAction(
      id,
      async (cancel) => {
        const next = message.reactions.some((r) => r.userId === me && r.emoji === emoji)
          ? null
          : emoji;
        this.setOverlay(id, { kind: 'reaction', emoji: next });
        // Send desired state through idempotent PUT/DELETE, not a retry-sensitive toggle.
        const reactions = await dmRequest(this.api.react(thread, id, next), cancel);
        if (!cancel.aborted)
          this.timeline.update((w) => ({
            ...w,
            rows: w.rows.map((row) =>
              row.id === id && !row.deleted ? { ...row, reactions } : row,
            ),
          }));
      },
      'Couldn’t save the reaction.',
    );
  }

  private async messageAction(
    id: string,
    run: (cancel: AbortSignal) => Promise<void>,
    reason: string,
  ): Promise<DmActionResult> {
    const scope = this.thread.signal;
    if (!this.timeline().rows.some((m) => m.id === id)) return failed('Message unavailable');
    return this.mutations.run(
      'message:' + id,
      scope,
      async (cancel) => {
        try {
          await run(cancel);
        } finally {
          if (!cancel.aborted) this.setOverlay(id);
        }
      },
      reason,
    );
  }

  async decide(decision: 'accept' | 'decline'): Promise<DmActionResult> {
    const id = this.selectedThread(),
      scope = this.thread.signal;
    if (!id) return failed('No available request');
    const result = await this.mutations.run(
      'request',
      scope,
      (cancel) => dmRequest(this.api.decide(id, decision), cancel),
      'Couldn’t update the request.',
    );
    if (!result.ok || scope.aborted) return result;
    this.refreshInbox();
    if (decision === 'decline') this.openThread(null);
    else {
      const summary = this.activeConversation();
      if (summary) {
        const active = { ...summary, state: 'ACTIVE', incomingRequest: false } as const;
        this.opened.set(active);
        this.inbox.update((page) => ({
          ...page,
          items: page.items.map((row) => (row.id === id ? active : row)),
        }));
      }
    }
    return ok;
  }

  async markLatestRead(visibleMessageId?: string): Promise<void> {
    const id = this.selectedThread(),
      user = this.user(),
      scope = this.thread.signal;
    if (
      !id ||
      !user ||
      !this.ready ||
      this.timeline().detached ||
      this.activeConversation()?.state !== 'ACTIVE'
    )
      return;
    const last = this.readTarget();
    if (
      !last ||
      last.id === this.lastRead ||
      last.id === this.activeConversation()?.lastReadMessageId
    )
      return;
    await this.mutations.run(
      'read',
      scope,
      async () => {
        await dmRequest(this.api.read(id, last.id, visibleMessageId === last.id), scope);
        if (!scope.aborted) {
          this.lastRead = last.id;
          this.patchRead(id, last);
        }
      },
      'Couldn’t mark the conversation read.',
    );
  }

  notifyTyping(active = true): void {
    if (!active) {
      this.cancelTyping();
      return;
    }
    const id = this.selectedThread();
    if (
      !id ||
      this.activeConversation()?.state !== 'ACTIVE' ||
      this.typingStartTimer !== undefined ||
      performance.now() - this.lastTyping < DM_LIMITS.typingThrottleMs
    )
      return;

    const scope = this.thread.signal;
    // Don't send ephemeral typing for a quick keystroke followed by Send.
    this.typingStartTimer = setTimeout(() => {
      this.typingStartTimer = undefined;
      if (scope.aborted || this.activeConversation()?.state !== 'ACTIVE') return;
      this.lastTyping = performance.now();
      void dmRequest(this.api.typing(id), scope).catch(() => undefined);
    }, 350);
  }

  private cancelTyping(): void {
    clearTimeout(this.typingStartTimer);
    this.typingStartTimer = undefined;
  }

  async setMute(id: string, until: string | null): Promise<DmActionResult> {
    return this.conversationAction(
      id,
      (scope) => dmRequest(this.api.mute(id, until), scope),
      'Couldn’t update notifications for this chat.',
    );
  }

  async setArchived(id: string, archived: boolean): Promise<DmActionResult> {
    return this.conversationAction(
      id,
      (scope) => dmRequest(this.api.archive(id, archived), scope),
      'Couldn’t update the archive.',
    );
  }

  private async conversationAction(
    id: string,
    execute: (scope: AbortSignal) => Promise<void>,
    reason: string,
  ): Promise<DmActionResult> {
    if (!this.user()) return failed('Not signed in');
    const scope = this.session.signal;
    const result = await this.mutations.run('conversation:' + id, scope, execute, reason);
    if (result.ok && !scope.aborted) {
      this.refreshInbox();
      this.summary.reload();
    }
    return result;
  }

  reportMessage(id: string, reason: DmReportReason): Promise<DmActionResult> {
    if (!this.timeline().rows.some((m) => m.id === id))
      return Promise.resolve(failed('Message unavailable'));
    return this.mutations.run(
      'message:' + id,
      this.thread.signal,
      (scope) => dmRequest(this.api.report(id, reason), scope),
      'Couldn’t report the message.',
    );
  }

  handleSseEvent(event: DmStreamEvent): void {
    const user = this.user();
    if (!user) return;
    const viewing = this.selectedThread() === event.conversationId;
    if (event.type === 'DM_TYPING' || event.type === 'DM_READ') {
      if (!viewing || event.actorId === user || this.activeConversation()?.state !== 'ACTIVE')
        return;
      if (event.type === 'DM_READ' && typeof event.lastReadMessageId === 'string')
        this.receipt.set(event.lastReadMessageId);
      else if (event.type === 'DM_TYPING') {
        // Display lifetime is local and transient; it never advances the durable cursor.
        this.typing.set(true);
        clearTimeout(this.typingTimer);
        this.typingTimer = setTimeout(() => this.typing.set(false), DM_LIMITS.typingClearMs);
      }
      return;
    }
    const seq = event.sequence;
    // Older servers don't certify complete live frames (in particular quoted replies).
    if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 1) {
      if (
        viewing &&
        typeof event.targetMessageId === 'string' &&
        (event.type === 'DM_MESSAGE_DELETED' ||
          (event.type === 'DM_MESSAGE_HIDDEN' && event.actorId === user))
      ) {
        this.removeLiveMessage(event.targetMessageId, event.type === 'DM_MESSAGE_HIDDEN');
      }
      this.scheduleRefresh();
      return;
    }
    if (viewing) {
      const known = Math.max(this.sequence, this.lastLiveSequence ?? 0);
      if (seq > known + 1 && (known || this.ready)) this.scheduleThreadCatchup();
      this.lastLiveSequence = Math.max(seq, known);
      if (
        seq <= this.sequence ||
        (event.targetMessageId && seq <= (this.liveVersions.get(event.targetMessageId) ?? 0))
      )
        return;
    }
    const message = event.message;
    if (
      (event.type === 'DM_MESSAGE_CREATED' || event.type === 'DM_MESSAGE_UPDATED') &&
      message?.conversationId === event.conversationId &&
      message.id === event.targetMessageId &&
      message.senderId === event.actorId &&
      typeof message.clientMsgId === 'string' &&
      typeof message.createdAt === 'string' &&
      Array.isArray(message.reactions)
    ) {
      const created = event.type === 'DM_MESSAGE_CREATED';
      const incoming = created && message.senderId !== user && !this.received.has(message.id);
      if (incoming) {
        this.received.add(message.id);
        if (this.received.size > 256) {
          const first = this.received.values().next().value;
          if (first) this.received.delete(first);
        }
      }
      this.patchPreview(message, created, incoming, event.archived);
      if (viewing && incoming) this.typing.set(false);
    } else if (event.type === 'DM_MESSAGE_CREATED' || event.type === 'DM_MESSAGE_UPDATED') {
      this.scheduleInboxRefresh();
      if (viewing) this.scheduleThreadCatchup();
      return;
    }
    if (!viewing) {
      if (
        event.type === 'DM_REQUEST_ACCEPTED' ||
        event.type === 'DM_REQUEST_DECLINED' ||
        event.type === 'DM_MESSAGE_DELETED' ||
        event.type === 'DM_MESSAGE_HIDDEN'
      ) {
        this.scheduleInboxRefresh();
      }
      return;
    }
    if (
      !this.ready &&
      !this.timeline().detached &&
      (event.type === 'DM_MESSAGE_CREATED' ||
        event.type === 'DM_MESSAGE_UPDATED' ||
        event.type === 'DM_REACTION_UPDATED')
    ) {
      if (this.beforeHistory.length < 100) this.beforeHistory.push(event);
      else this.syncQueued = true;
      return;
    }
    this.applyRealtime(event);
  }

  private applyRealtime(event: DmStreamEvent): void {
    const id = event.targetMessageId,
      seq = event.sequence;
    if (id && typeof seq === 'number') {
      if ((this.liveVersions.get(id) ?? 0) >= seq) return;
      this.liveVersions.delete(id);
      this.liveVersions.set(id, seq);
      if (this.liveVersions.size > 256) {
        const first = this.liveVersions.keys().next().value;
        if (first) this.liveVersions.delete(first);
      }
    }
    switch (event.type) {
      case 'DM_MESSAGE_CREATED': {
        const message = event.message;
        if (!message) return;
        if (!this.timeline().detached) {
          const oldest = this.timeline().rows[0];
          if (!oldest || compareMessages(message, oldest) >= 0) this.upsert(message);
          else this.reconcilePending([message]);
        } else if (
          !message.deleted &&
          message.senderId !== this.user() &&
          (!this.detachedFrom || compareMessages(message, this.detachedFrom) > 0) &&
          !this.timeline().rows.some((row) => row.id === message.id)
        ) {
          this.detachedNew.update((ids) => new Set([...ids, message.id]));
        }
        break;
      }
      case 'DM_MESSAGE_UPDATED':
        if (event.message && this.timeline().rows.some((row) => row.id === id))
          this.upsert(event.message);
        break;
      case 'DM_REACTION_UPDATED':
        if (Array.isArray(event.reactions))
          this.timeline.update((w) => ({
            ...w,
            rows: w.rows.map((row) =>
              row.id === id && !row.deleted ? { ...row, reactions: event.reactions! } : row,
            ),
          }));
        else {
          this.scheduleThreadCatchup();
          return;
        }
        break;
      case 'DM_MESSAGE_DELETED':
      case 'DM_MESSAGE_HIDDEN':
        if (id && (event.type === 'DM_MESSAGE_DELETED' || event.actorId === this.user()))
          this.removeLiveMessage(id, event.type === 'DM_MESSAGE_HIDDEN');
        break;
      case 'DM_REQUEST_ACCEPTED':
      case 'DM_REQUEST_DECLINED':
        this.summary.reload();
        this.scheduleInboxRefresh();
        break;
      default:
        this.scheduleThreadCatchup();
        return;
    }
    if (seq === this.sequence + 1) this.sequence = seq;
  }

  private patchPreview(
    message: DmMessage,
    created: boolean,
    incoming: boolean,
    archived?: boolean | null,
  ): void {
    if (message.deleted) return;
    const id = message.conversationId;
    const row =
      this.inbox().items.find((value) => value.id === id) ??
      (id === this.selectedThread() ? this.activeConversation() : null);
    if (!row) {
      if (created) this.scheduleInboxRefresh();
      return;
    }
    const order = row.lastMessageAt ? compareDmTimestamp(message.createdAt, row.lastMessageAt) : 1;
    if (order < 0 || (!created && order !== 0)) return;
    if (incoming && typeof archived === 'boolean' && archived !== row.archived) {
      // A server-side archive transition changes which tab and unread total own the row.
      // Refetch both together only for this rare transition, never for ordinary messages.
      this.scheduleInboxRefresh();
      return;
    }
    const newUnread = incoming && order > 0;
    const next = {
      ...row,
      lastMessageAt: message.createdAt,
      lastMessageKind: message.kind,
      lastMessagePreview: inboxPreview(message),
      unreadCount: row.unreadCount + (newUnread ? 1 : 0),
    };
    if (newUnread && row.unreadCount === 0 && !row.archived)
      this.unread.update((count) => count + 1);
    this.patchConversation(next, created && order > 0);
  }

  private patchConversation(row: DmConversation, promote = false): void {
    if (row.id === this.selectedThread()) this.opened.set(row);
    this.inbox.update((page) => {
      if (!page.items.some((item) => item.id === row.id)) return page;
      return {
        ...page,
        items: promote
          ? [row, ...page.items.filter((item) => item.id !== row.id)]
          : page.items.map((item) => (item.id === row.id ? row : item)),
      };
    });
  }

  private patchRead(id: string, last: DmMessage): void {
    const row = this.activeConversation();
    if (!row || row.id !== id) return;
    const unreadCount = this.timeline().rows.filter(
      (message) =>
        message.senderId !== this.user() && !message.deleted && compareMessages(message, last) > 0,
    ).length;
    if (!row.archived && row.unreadCount > 0 && unreadCount === 0)
      this.unread.update((count) => Math.max(0, count - 1));
    this.patchConversation({ ...row, unreadCount, lastReadMessageId: last.id });
  }

  private removeLiveMessage(id: string, self: boolean): void {
    const before = this.timeline().rows.find((row) => row.id === id);
    this.mask(id, self);
    const conversation = this.activeConversation();
    if (before && conversation?.lastMessageAt === before.createdAt) {
      this.patchConversation({ ...conversation, lastMessageKind: null, lastMessagePreview: null });
    }
    // The next visible preview or unread state may be outside the loaded window.
    this.scheduleInboxRefresh();
  }

  private scheduleInboxRefresh(): void {
    if (!this.user() || this.inboxRefreshTimer !== undefined) return;
    this.inboxRefreshTimer = setTimeout(() => {
      this.inboxRefreshTimer = undefined;
      this.refreshInbox();
    }, 200);
  }

  handleSiblingChange(change: DmInvalidation): void {
    if (change.conversationId !== this.selectedThread()) {
      this.scheduleInboxRefresh();
      return;
    }
    if (change.created && change.actorId === this.user() && change.messageId) {
      if (this.timeline().rows.some((row) => row.id === change.messageId)) {
        if (change.sequence === this.sequence + 1) this.sequence = change.sequence;
        return; // This tab already applied its HTTP acknowledgement.
      }
      if (this.sending() && this.siblingCreates.size < 32) {
        this.siblingCreates.set(change.messageId, change);
        return;
      }
    }
    this.scheduleRefresh();
  }

  scheduleRefresh(): void {
    this.scheduleInboxRefresh();
    this.scheduleThreadCatchup();
  }

  private scheduleThreadCatchup(): void {
    if (!this.selectedThread() || this.refreshTimer !== undefined) return;
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = undefined;
      void this.catchUpThread();
    }, 150);
  }

  async onSseReconnected(): Promise<void> {
    if (!this.user()) return;
    this.refreshInbox();
    await this.catchUpThread();
  }

  private async catchUpThread(): Promise<void> {
    const id = this.selectedThread(),
      scope = this.thread.signal;
    if (!id) return;
    this.syncQueued = true;
    if (!this.ready && !this.timeline().detached) return;
    await this.reads.run(
      'sync',
      scope,
      async () => {
        do {
          this.syncQueued = false;
          let more = true;
          for (let i = 0; i < DM_LIMITS.maxCatchupPages && more; i++) {
            const version = this.windowRevision;
            const liveAtStart = new Map(this.liveVersions);
            const after = this.sequence;
            const page = await dmRequest(
              this.api.changes(id, after, DM_LIMITS.changesPageSize),
              scope,
            );
            if (scope.aborted) return;
            if (version !== this.windowRevision) {
              this.scheduleThreadCatchup();
              return;
            }
            if (
              !Number.isSafeInteger(page.nextSequence) ||
              page.nextSequence < after ||
              (page.hasMore && page.nextSequence === after)
            )
              return;
            if (page.resetRequired) {
              // Drop the private cache before fetching a fresh view after retention expiry.
              this.sequence = page.nextSequence;
              this.replying.set(null);
              this.editing.set(null);
              this.jumpToLatest();
              this.syncQueued = true;
              return;
            }
            const known = new Set(this.timeline().rows.map((row) => row.id));
            const oldest = this.timeline().rows[0];
            const detachedFrom = this.detachedFrom;
            const created = new Set(
              page.items
                .filter((change) => change.kind === 'DM_MESSAGE_CREATED')
                .map((change) => change.messageId),
            );
            const updates = page.updates.filter(
              (message) =>
                message.conversationId === id &&
                this.liveVersions.get(message.id) === liveAtStart.get(message.id) &&
                (known.has(message.id) ||
                  (!this.timeline().detached &&
                    created.has(message.id) &&
                    (!oldest || compareMessages(message, oldest) >= 0))),
            );
            this.timeline.update((w) => ({
              ...w,
              rows: this.applyMasks(mergeMessages(w.rows, updates)),
            }));
            this.reconcilePending(updates);
            for (const change of page.items) {
              if (!change.messageId) continue;
              if (change.kind === 'DM_MESSAGE_HIDDEN' || change.kind === 'DM_MESSAGE_DELETED') {
                this.mask(change.messageId, change.kind === 'DM_MESSAGE_HIDDEN');
              }
            }
            if (this.timeline().detached) {
              this.detachedNew.update(
                (ids) =>
                  new Set([
                    ...ids,
                    ...page.updates
                      .filter(
                        (m) =>
                          !m.deleted &&
                          m.senderId !== this.user() &&
                          created.has(m.id) &&
                          !known.has(m.id) &&
                          (!detachedFrom || compareMessages(m, detachedFrom) > 0),
                      )
                      .map((m) => m.id),
                  ]),
              );
            }
            this.sequence = Math.max(this.sequence, page.nextSequence);
            more = page.hasMore;
          }
          if (more) {
            this.scheduleThreadCatchup();
            return;
          }
        } while (!scope.aborted && this.syncQueued && (this.ready || this.timeline().detached));
      },
      'Couldn’t catch up on messages.',
    );
  }

  retryInbox(): void {
    this.refreshInbox();
  }

  retryMessages(): void {
    if (this.selectedThread() && this.latestEnabled()) this.history.reload();
  }

  private refreshInbox(): void {
    if (!this.user()) return;
    this.inboxResource.reload();
    this.unreadResource.reload();
  }

  private upsert(message: DmMessage): void {
    this.timeline.update((w) => ({
      ...w,
      rows: this.applyMasks(mergeMessages(w.rows, [{ ...message, deliveryStatus: 'SENT' }])),
    }));
    this.reconcilePending([message]);
  }

  private reconcilePending(rows: readonly DmMessage[]): void {
    const own = new Set(
      rows.filter((row) => row.senderId === this.user()).map((row) => row.clientMsgId),
    );
    this.pending.update((pending) => pending.filter((row) => !own.has(row.clientMsgId)));
  }

  private mask(id: string, self: boolean): void {
    this.player.evict(id);
    const remove = self || this.privacyMasks.get(id) === true;
    this.privacyMasks.set(id, remove);
    this.timeline.update((w) => ({ ...w, rows: maskMessage(w.rows, id, remove) }));
    this.pending.update((rows) => maskMessage(rows, id, remove));
    if (this.replying()?.id === id) this.replying.set(null);
    if (this.editing()?.id === id) this.editing.set(null);
  }

  private applyMasks(rows: readonly DmMessage[]): readonly DmMessage[] {
    if (!this.privacyMasks.size) return rows;
    return rows.flatMap((row) => {
      if (this.privacyMasks.get(row.id) === true) return [];
      if (this.privacyMasks.has(row.id) && !row.deleted) return maskMessage([row], row.id, false);
      if (row.reply && this.privacyMasks.has(row.reply.messageId)) {
        return maskMessage([row], row.reply.messageId, false);
      }
      return [row];
    });
  }

  private setOverlay(id: string, overlay?: Overlay): void {
    this.overlays.update((current) => {
      const next = new Map(current);
      if (overlay) next.set(id, overlay);
      else next.delete(id);
      return next;
    });
  }

  private highlight(id: string): void {
    this.highlighted.set(id);
    clearTimeout(this.highlightTimer);
    this.highlightTimer = setTimeout(() => this.highlighted.set(null), DM_LIMITS.jumpHighlightMs);
  }
}
