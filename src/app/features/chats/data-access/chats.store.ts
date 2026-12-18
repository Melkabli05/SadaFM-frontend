import { httpResource } from '@angular/common/http';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  computed,
  DestroyRef,
  effect,
  inject,
  Injector,
  linkedSignal,
  Service,
  signal,
  type Signal,
  untracked,
} from '@angular/core';
import {
  ChatsApi,
  type ChatMessage,
  type ChatCorrection,
  type ChatReplyContext,
  type ChatReaction,
  type ChatReactionEmoji,
  type ChatReply,
  type ChatGif,
  type ConversationDetails,
  type ConversationMuteDuration,
  type InboxFilter,
  type ConversationStatus,
  type DraftPayload,
  type InboxItem,
  type InboxPage,
  type InboxBootstrap,
  type HistoryPage,
  type HistoryQuery,
  MESSAGE_MAX_LENGTH,
  type MessageResult,
  type MessageUpdates,
  type MessageDeleteScope,
  type PendingRequest,
  type ReportReason,
  type RequestPage,
} from './chats.api';

import type { ChatRevision, CommandResult, LiveMutation } from './chat-socket.service';
import type { GifItem } from '../../../shared/models/gif.model';
import type { VoiceDraft } from '../../../shared/ui/voice-message/voice-recorder';

type HistoryRefresh = string | true | null;

interface RefreshOptions {
  readonly includeInbox?: boolean;
  readonly includeRequests?: boolean;
  readonly includeHistory?: boolean;
  readonly deltaConversationId?: string | null;
  readonly announceIncoming?: boolean;
  readonly retryTransient?: boolean;
}

interface SyncOptions extends Omit<RefreshOptions, 'retryTransient'> {
  readonly revalidateHistory?: boolean;
}

interface PendingRefresh {
  readonly inbox: boolean;
  readonly requests: boolean;
  readonly history: HistoryRefresh;
  readonly live: boolean;
  readonly retry: boolean;
}


export type ChatItem = Omit<ChatMessage, 'sequence' | 'id'> & {
  id: string | null;
  sequence: number | null;
  key: string;
  delivery: 'pending' | 'uploading' | 'unknown' | 'failed' | 'sent';
  deliveryError?: string;
  gifProviderId?: string;
  recording?: Blob;
  uploadWaveform?: readonly number[];
  locallyDeleted?: true;
};

type HistoryMode = 'initial' | 'refresh' | 'older';

interface HistoryOptions {
  readonly mode: HistoryMode;
  readonly threadSnapshot?: boolean;
  readonly live?: boolean;
  readonly retry?: boolean;
  readonly deltaConversationId?: string | null;
}

interface LiveWindowOptions {
  readonly conversationId: string;
  readonly afterSequence: number;
  readonly announce: boolean;
  readonly strict?: boolean;
}

interface HistoryRead {
  query: HistoryQuery;
  mode: HistoryMode;
  epoch: number;
  denial: symbol | undefined;
  before: ChatItem[];
  cursor: number | null;
  after: number | null;
  live: boolean;
  expand: boolean;
  retry: boolean;
  messages: ChatMessage[];
  newestServer: number;
  pages: number;
}

export type InboxPreview =
  | { kind: 'restricted' | 'failed' | 'unknown' }
  | { kind: 'draft'; text: string }
  | { kind: 'pending'; source: 'request' | 'send' }
  | { kind: 'latest'; text: string | null };

const LIVE_INBOX_COALESCE_MS = 250;
const MAX_LIST = 300;
const MAX_HISTORY = 300;
const MAX_HISTORY_REVALIDATION_PAGES = 7;
const MAX_PENDING = 30;
const MAX_BACKGROUND_RECORDINGS = 8;
const keyOf = (item: Pick<ChatMessage, 'senderId' | 'clientMessageId'>) =>
  `${item.senderId}:${item.clientMessageId}`;

export function mergeChatMessages(existing: readonly ChatItem[], incoming: readonly ChatMessage[]) {
  const keyed = new Map<string, ChatItem>(existing.map((item) => [item.key, item]));
  for (const message of incoming) {
    const key = keyOf(message);
    keyed.set(key, { ...message, key, delivery: 'sent' });
  }
  const ordered = [...keyed.values()];
  const sequence = (item: ChatItem) => item.sequence ?? Number.MAX_SAFE_INTEGER;
  // Live appends and in-place updates normally preserve server order.
  // Sort only when older pages or out-of-order acknowledgements require it.
  if (ordered.some((item, index) => {
    const previous = ordered[index - 1];
    return previous !== undefined && sequence(previous) > sequence(item);
  })) {
    ordered.sort((a, b) => sequence(a) - sequence(b));
  }
  return ordered;
}

/** Validate ordering and scope before advancing the authoritative server cursor. */
function isCompleteLiveWindow(
  page: MessageUpdates,
  conversationId: string,
  minimumExclusiveSequence: number,
): boolean {
  if (page?.hasMore !== false || !Array.isArray(page.messages)) return false;

  return page.messages.every((row, index, rows) => {
    const previousSequence = rows[index - 1]?.sequence ?? minimumExclusiveSequence;
    return (
      row?.conversationId === conversationId &&
      typeof row.id === 'string' &&
      typeof row.senderId === 'string' &&
      typeof row.clientMessageId === 'string' &&
      typeof row.createdAt === 'string' &&
      Number.isSafeInteger(row.sequence) &&
      row.sequence > previousSequence
    );
  });
}

/** Java Instants can differ below JavaScript's millisecond Date precision. */
function compareInstant(a: string, b: string): number {
  const difference = Date.parse(a) - Date.parse(b);
  if (difference !== 0) return difference;
  const nanos = (value: string) => Number((value.match(/\.(\d+)Z$/)?.[1] ?? '').padEnd(9, '0'));
  return nanos(a) - nanos(b);
}

function minimumSequence(messages: readonly ChatMessage[]): number {
  return messages.reduce((oldest, item) => Math.min(oldest, item.sequence), Infinity);
}

function withReactionIntent(
  reactions: readonly ChatReaction[] | null | undefined,
  desired: ChatReactionEmoji | null,
): readonly ChatReaction[] {
  const prior = reactions ?? [];
  if ((prior.find((item) => item.reactedByMe)?.emoji ?? null) === desired) return prior;
  const next = prior
    .map((item) => ({
      ...item,
      count: item.count - Number(item.reactedByMe) + Number(item.emoji === desired),
      reactedByMe: item.emoji === desired,
    }))
    .filter((item) => item.count > 0);
  if (desired && !next.some((item) => item.emoji === desired)) {
    next.push({ emoji: desired, count: 1, reactedByMe: true });
  }
  return next;
}

function append<T extends { conversationId: string }>(
  current: readonly T[],
  incoming: readonly T[],
) {
  const seen = new Set(current.map((item) => item.conversationId));
  const rows = current.slice(0, MAX_LIST);
  for (const item of incoming) {
    if (rows.length === MAX_LIST) break;
    if (seen.has(item.conversationId)) continue;
    seen.add(item.conversationId);
    rows.push(item);
  }
  return rows;
}

function pageList<T>(items: T[] | null | undefined): T[] {
  // Empty collections can be omitted from the JSON response.
  if (items == null) return [];
  if (!Array.isArray(items)) throw new TypeError('Invalid chat page');
  return items;
}

function status(error: unknown): number {
  return typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    typeof error.status === 'number'
    ? error.status
    : -1;
}

function transientReadFailure(error: unknown): boolean {
  const code = status(error);
  return (error instanceof Error && error.name === 'TimeoutError') || [0, 408, 500, 502, 503, 504].includes(code);
}

function withoutDraft<T>(drafts: Map<string, T>, id: string): Map<string, T> {
  if (!drafts.has(id)) return drafts;
  const updated = new Map(drafts);
  updated.delete(id);
  return updated;
}

function safeError(error: unknown, fallback: string): string {
  switch (status(error)) {
    case 0:
      return 'Connection lost. Try again.';
    case 401:
      return 'Sign in to continue.';
    case 403:
      return 'You can’t send messages in this conversation.';
    case 404:
      return 'This conversation or messaging feature isn’t available.';
    case 409:
      return 'This conversation changed. Refresh and try again.';
    case 429:
      return 'Too many attempts. Try again in a bit.';
    default:
      return fallback;
  }
}

@Service()
export class ChatsStore {
  private readonly api = inject(ChatsApi);
  private accountRequests = new AbortController();
  private epoch = 0;
  private historyEpoch = 0;
  private readonly pendingRefresh = signal<PendingRefresh | null>(null);
  private liveInboxTimer: ReturnType<typeof setTimeout> | undefined;
  private pendingHistory: { live: boolean; retry: boolean } | null = null;
  private serverSequence: number | null = null;
  // A stable seed for WATCH; live appends must not re-register the subscription.
  private readonly watchSeed = signal<{ afterSequence: number } | null>(null);
  readonly watchAfter = this.watchSeed.asReadonly();
  private readonly watchReady = signal<string | null>(null);
  readonly watchedConversationId = this.watchReady.asReadonly();

  setWatchReady(account: string, conversation: string, ready: boolean): void {
    if (this.account() === account && this.active() === conversation)
      this.watchReady.set(ready ? conversation : null);
  }

  clearWatch(): void {
    this.watchReady.set(null);
  }
  private readonly replies = signal(new Map<string, ChatReply>());
  private readonly drafts = signal(new Map<string, string>());
  private readonly voiceDrafts = signal(new Map<string, VoiceDraft>());
  private readonly gifDrafts = signal(new Map<string, GifItem>());
  private readonly recipientDrafts = signal(new Map<string, string>());
  private readonly readingPositions = new Map<string, number>();
  private readonly inboxPositions = new Map<string, number>();
  readonly inboxSearchText = signal('');
  private readonly detailValue = signal<ConversationDetails | null>(null);
  private readonly permissionRevision = signal(0);
  readonly sendPermissionsChanged = this.permissionRevision.asReadonly();
  private readonly inboxFilterValue = signal<InboxFilter>({});
  private inboxGeneration = 0;
  private lastInboxRevision: number | null = null;
  private readonly outbox = signal(new Map<string, ChatItem>());
  // A stale inbox refresh must not override an explicit read denial or confirmed block.
  private readonly denied = signal(new Map<string, symbol>());
  private readonly account = signal<string | null>(null);
  private readonly active = signal<string | null>(null);
  private readonly history = linkedSignal({
    source: () => ({ account: this.account(), conversation: this.active() }),
    computation: (): ChatItem[] => [],
  });
  private readonly historyKeys = computed(() => new Set(this.history().map((item) => item.key)));
  private readonly historyIndex = computed(() => {
    const byId = new Map<string, ChatItem>();
    const peerSequences = new Set<number>();
    const account = this.account();
    for (const row of this.history()) {
      if (row.id) byId.set(row.id, row);
      if (row.sequence != null && row.senderId !== account) peerSequences.add(row.sequence);
    }
    return { byId, peerSequences };
  });
  // Only latest intent per committed message overlays authoritative history.
  private readonly reactionIntents = signal(
    new Map<string, { token: symbol; desired: ChatReactionEmoji | null }>(),
  );
  readonly reactingTo = computed(() => new Set(this.reactionIntents().keys()));
  private readonly readInFlight = new Map<string, { through: number; next?: number }>();
  private readonly advanced = new Map<string, number>();
  private readonly startRetries = new Map<string, DraftPayload>();
  private readonly knownStatus = signal<{
    id: string;
    status: ConversationStatus;
  } | null>(null);
  private readonly snapshotReads = signal(false);
  private readonly inboxScope = computed(() => ({
    account: this.account(), filter: this.inboxFilterValue(),
  }));
  private readonly inboxBefore = linkedSignal({
    source: this.inboxScope,
    computation: (): Pick<InboxPage, 'nextBeforeActivityAt' | 'nextBeforeConversationId'> | null => null,
  });
  private readonly requestsVisible = signal(false);
  private readonly requestsAfter = linkedSignal({
    source: this.account,
    computation: (): Pick<RequestPage, 'nextExpiresAt' | 'nextConversationId'> | null => null,
  });
  private readonly olderCursor = signal<number | null>(null);
  private readonly historyRead = signal<HistoryRead | null>(null);
  readonly historyResource = rxResource({
    params: () => this.historyRead()?.query,
    stream: ({ params }) => this.api.historyPage(params),
  });
  readonly olderLoaded = signal(0);

  readonly inboxResource = httpResource<InboxPage & { bootstrap?: InboxBootstrap }>(() => {
    const { account, filter } = this.inboxScope();
    const cursor = this.inboxBefore();
    if (!account) return undefined;
    if (!cursor && this.snapshotReads()) return this.api.bootstrapRequest(filter);
    return this.api.inboxRequest(
      cursor?.nextBeforeActivityAt ?? undefined,
      cursor?.nextBeforeConversationId ?? undefined,
      filter,
    );
  }, {
    parse: (raw) => {
      const response = raw as InboxPage | InboxBootstrap;
      const bootstrap = 'conversations' in response ? response : undefined;
      const page = bootstrap?.conversations ?? response as InboxPage;
      return { ...page, items: append([], pageList(page.items)), bootstrap };
    },
  });
  readonly requestsResource = httpResource<RequestPage>(() => {
    const cursor = this.requestsAfter();
    return this.account() && this.requestsVisible() ? this.api.pendingPageRequest(
      cursor?.nextExpiresAt ?? undefined, cursor?.nextConversationId ?? undefined,
    ) : undefined;
  }, {
    parse: (raw) => {
      const page = raw as RequestPage;
      return { ...page, items: append([], pageList(page.items)) };
    },
  });

  private readonly inboxPage = computed(() =>
    this.inboxResource.status() === 'resolved' && this.inboxResource.hasValue()
      ? this.inboxResource.value() : undefined,
  );
  readonly inboxBootstrap = computed(() => this.inboxPage()?.bootstrap);
  private readonly requestPage = computed(() =>
    this.requestsResource.status() === 'resolved' && this.requestsResource.hasValue()
      ? this.requestsResource.value() : undefined,
  );
  private readonly inboxDenied = computed(() => [401, 403, 404].includes(status(this.inboxResource.error())));
  private readonly requestsDenied = computed(() => [401, 403, 404].includes(status(this.requestsResource.error())));
  private readonly inboxItems = linkedSignal({
    source: () => ({
      scope: this.inboxScope(), page: this.inboxPage(),
      cursor: this.inboxBefore(), denied: this.inboxDenied(),
    }),
    computation: (current, previous): InboxItem[] => {
      if (!current.scope.account || current.denied) return [];
      const prior = previous?.source.scope === current.scope ? previous.value : [];
      return current.page ? current.cursor ? append(prior, current.page.items) : current.page.items : prior;
    },
  });
  private readonly recentInboxValue = linkedSignal({
    source: () => {
      const { account, filter } = this.inboxScope();
      return {
        account, denied: this.inboxDenied(),
        page: !filter.query && !filter.unreadOnly && !this.inboxBefore() ? this.inboxPage() : undefined,
      };
    },
    computation: (current, previous): InboxItem[] =>
      !current.account || current.denied ? [] : current.page?.items ??
        (previous?.source.account === current.account ? previous.value : []),
  });
  private readonly requestItems = linkedSignal({
    source: () => ({
      account: this.account(), cursor: this.requestsAfter(),
      page: this.requestPage(), denied: this.requestsDenied(),
    }),
    computation: (current, previous): PendingRequest[] => {
      if (!current.account || current.denied) return [];
      const prior = previous?.source.account === current.account ? previous.value : [];
      return current.page ? current.cursor ? append(prior, current.page.items) : current.page.items : prior;
    },
  });
  private readonly inboxCursor = computed(() => {
    const page = this.inboxPage();
    return page?.nextBeforeActivityAt && page.nextBeforeConversationId && this.inboxItems().length < MAX_LIST
      ? { nextBeforeActivityAt: page.nextBeforeActivityAt, nextBeforeConversationId: page.nextBeforeConversationId }
      : null;
  });
  private readonly requestsCursor = computed(() => {
    const page = this.requestPage();
    return page?.nextExpiresAt && page.nextConversationId && this.requestItems().length < MAX_LIST
      ? { nextExpiresAt: page.nextExpiresAt, nextConversationId: page.nextConversationId }
      : null;
  });
  private readonly selectedRequest = signal<PendingRequest | null>(null);
  readonly activeRequest = computed(() => {
    const current = this.selectedRequest();
    return this.activeStatus() === 'PENDING' && current?.conversationId === this.active()
      ? current
      : null;
  });
  private readonly requestSeenPending = new Set<string>();
  readonly accountId = this.account.asReadonly();
  readonly activeId = this.active.asReadonly();
  readonly inbox = this.inboxItems.asReadonly();
  readonly recentInbox = this.recentInboxValue.asReadonly();
  readonly activeDetails = computed(() => {
    const detail = this.detailValue();
    const id = this.active();
    return detail?.conversationId === id && !this.denied().has(id ?? '') ? detail : null;
  });
  readonly inboxFilter = this.inboxFilterValue.asReadonly();
  readonly inboxPreviews = computed<ReadonlyMap<string, InboxPreview>>(() => {
    const drafts = this.drafts();
    const gifs = this.gifDrafts();
    const voices = this.voiceDrafts();
    const denied = this.denied();
    const known = this.knownStatus();
    const failed = new Set<string>();
    const pending = new Set<string>();
    const unconfirmed = new Set<string>();
    for (const item of this.outbox().values()) {
      if (item.delivery === 'failed') failed.add(item.conversationId);
      else if (item.delivery === 'unknown') unconfirmed.add(item.conversationId);
      else if (item.delivery !== 'sent') pending.add(item.conversationId);
    }
    const previews = new Map<string, InboxPreview>();
    for (const item of this.inbox()) {
      const id = item.conversationId;
      const status = known?.id === id ? known.status : item.status;
      const draft =
        drafts.get(id)?.trim() || (gifs.has(id) ? 'GIF' : voices.has(id) ? 'Voice note' : '');
      let preview: InboxPreview;
      if (denied.has(id) || item.status === 'RESTRICTED' || status === 'RESTRICTED')
        preview = { kind: 'restricted' };
      else if (status === 'ACTIVE' && failed.has(id)) preview = { kind: 'failed' };
      else if (status === 'ACTIVE' && unconfirmed.has(id)) preview = { kind: 'unknown' };
      else if (status === 'ACTIVE' && draft) preview = { kind: 'draft', text: draft };
      else if (status === 'PENDING') preview = { kind: 'pending', source: 'request' };
      else if (status === 'ACTIVE' && pending.has(id))
        preview = { kind: 'pending', source: 'send' };
      else preview = { kind: 'latest', text: item.lastMessagePreview };
      previews.set(id, preview);
    }
    return previews;
  });
  readonly requests = this.requestItems.asReadonly();
  readonly loadingInbox = this.inboxResource.isLoading;
  readonly loadingRequests = this.requestsResource.isLoading;
  readonly loadingHistory = computed(() => {
    const read = this.historyRead();
    return !!read && read.mode !== 'older';
  });
  readonly loadingOlder = computed(() => this.historyRead()?.mode === 'older');
  readonly startingRecipient = signal<string | null>(null);
  readonly starting = computed(() => this.startingRecipient() !== null);
  readonly inboxError = computed(() => {
    const error = this.inboxResource.error();
    return error ? safeError(error, 'Couldn’t load chats. Try again.') : null;
  });
  readonly requestsError = computed(() => {
    const error = this.requestsResource.error();
    return error ? safeError(error, 'Couldn’t load requests. Try again.') : null;
  });
  readonly historyError = signal<string | null>(null);
  readonly startError = signal<{ recipientId: string; message: string } | null>(null);
  readonly incomingAnnouncement = signal({ count: 0, revision: 0 });
  readonly deliveryAnnouncement = signal<{
    kind: NonNullable<ChatItem['kind']>;
    status: 'sent' | 'failed' | 'unknown';
    revision: number;
  }>({ kind: 'TEXT', status: 'sent', revision: 0 });
  readonly actionError = signal<string | null>(null);
  readonly hasMoreInbox = computed(() => Boolean(this.inboxCursor() ||
    (this.inboxBefore() && !this.inboxDenied() && (this.loadingInbox() || this.inboxResource.error()))));
  readonly hasMoreRequests = computed(() => Boolean(this.requestsCursor() ||
    (this.requestsAfter() && !this.requestsDenied() && (this.loadingRequests() || this.requestsResource.error()))));
  readonly hasOlder = computed(() => this.olderCursor() !== null);
  readonly replyDraft = computed(() => this.replies().get(this.active() ?? '') ?? null);
  readonly draft = computed(() => this.drafts().get(this.active() ?? '') ?? '');
  readonly voiceDraft = computed(() => this.voiceDrafts().get(this.active() ?? '') ?? null);
  readonly gifDraft = computed(() => this.gifDrafts().get(this.active() ?? '') ?? null);
  readonly canKeepVoiceDraft = computed(
    () => this.voiceDraft() !== null || this.voiceDrafts().size < MAX_BACKGROUND_RECORDINGS,
  );
  private readonly inboxById = computed(() => new Map(this.inbox().map((row) => [row.conversationId, row])));
  readonly activeConversation = computed(() => this.inboxById().get(this.active() ?? ''));
  readonly activeStatus = computed(() => {
    const known = this.knownStatus();
    if (this.denied().has(this.active() ?? '')) return 'RESTRICTED';
    return known?.id === this.active()
      ? known?.status
      : (this.activeDetails()?.status ?? this.activeConversation()?.status);
  });
  // An isolated, viewer-authorized reply window never becomes part of the live history.
  private readonly replyContextTarget = linkedSignal({
    source: () => ({ account: this.account(), conversation: this.active(), status: this.activeStatus() }),
    computation: (): string | null => null,
  });
  private readonly replyContextResource = httpResource<ChatReplyContext>(() => {
    const id = this.active();
    const messageId = this.replyContextTarget();
    return id && messageId && this.account() && this.activeStatus() === 'ACTIVE'
      ? this.api.replyContextRequest(id, messageId)
      : undefined;
  });
  readonly replyContextLoading = this.replyContextResource.isLoading;
  readonly replyContextError = this.replyContextResource.error;
  readonly replyContextMessages = computed(() => {
    const id = this.active();
    const messageId = this.replyContextTarget();
    if (!id || !messageId || this.activeStatus() !== 'ACTIVE' || !this.replyContextResource.hasValue())
      return undefined;
    const result = this.replyContextResource.value();
    if (result.anchorMessageId !== messageId ||
        !Array.isArray(result.messages) ||
        !result.messages.some((item) => item.id === messageId && !item.deletedAt) ||
        result.messages.some((item) => item.conversationId !== id)) return [];
    return mergeChatMessages([], result.messages);
  });

  selectReplyContext(messageId: string | null): void {
    this.replyContextTarget.set(messageId);
  }

  readonly messages = computed(() => {
    const history = this.history();
    const intents = this.reactionIntents();
    const confirmed = intents.size
      ? history.map((item) => {
          const intent = item.id ? intents.get(item.id) : undefined;
          return !intent || item.deletedAt || item.locallyDeleted
            ? item
            : { ...item, reactions: withReactionIntent(item.reactions, intent.desired) };
        })
      : history;
    const outbox = this.outbox();
    if (!outbox.size) return confirmed;

    const active = this.active();
    const pending = [...outbox.values()].filter((item) => item.conversationId === active);
    if (!pending.length) return confirmed;

    const seen = this.historyKeys();
    return [...confirmed, ...pending.filter((item) => !seen.has(item.key))];
  });

  private readonly injector = inject(Injector);
  private bound = false;

  /** After the route is first loaded, keep clearing state on future account changes. */
  bindAccount(account: Signal<string | null>, snapshotReads?: Signal<boolean>): void {
    if (this.bound) return;
    this.bound = true;
    effect(
      () => {
        const accountId = account();
        const snapshots = snapshotReads?.() === true;
        untracked(() => this.setAccount(accountId, snapshots));
      },
      { injector: this.injector },
    );
  }

  constructor() {
    inject(DestroyRef).onDestroy(() => this.setAccount(null));
    effect(() => {
      const page = this.inboxPage();
      const denied = this.inboxDenied();
      untracked(() => {
        // Capture the unfiltered page even if the recent-chat picker has not been opened.
        this.recentInboxValue();
        if (denied || page?.items.some((item) => item.conversationId === this.knownStatus()?.id))
          this.knownStatus.set(null);
      });
    });
    // Angular coalesces same-turn invalidations. Keep one pending intent until
    // the current list/history reads have settled.
    effect(() => {
      const pending = this.pendingRefresh();
      if (!pending || this.loadingInbox() || this.loadingRequests() ||
          this.historyRead()?.mode === 'refresh') return;
      untracked(() => {
        this.pendingRefresh.set(null);
        this.refresh({
          includeInbox: pending.inbox,
          includeRequests: pending.requests,
          includeHistory: pending.history !== null,
          deltaConversationId: typeof pending.history === 'string' ? pending.history : null,
          announceIncoming: pending.live,
          retryTransient: pending.retry,
        });
      });
    });
    effect(() => {
      const read = this.historyRead();
      if (!read || this.historyResource.isLoading()) return;
      const result = this.historyResource.hasValue() ? this.historyResource.value() : undefined;
      const error = this.historyResource.error();
      untracked(() => {
        if (result?.query === read.query) {
          const account = this.account();
          if (account && result.details && this.isCurrentRead(read))
            this.adoptDetails(account, result.details);
          this.acceptHistoryPage(read, result.page, result.recovered);
        } else if (error) this.failHistoryRead(read, error);
      });
    });
  }

  setAccount(id: string | null, snapshots = false): void {
    this.snapshotReads.set(snapshots);
    if (id === this.account()) return;
    this.cancelLiveInboxSync();
    this.epoch++;
    this.historyEpoch++;
    this.historyRead.set(null);
    this.serverSequence = null;
    this.watchSeed.set(null);
    this.clearWatch();
    this.accountRequests.abort();
    this.accountRequests = new AbortController();
    this.account.set(id);
    this.permissionRevision.set(0);
    this.active.set(null);
    this.selectedRequest.set(null);
    this.requestSeenPending.clear();
    this.reactionIntents.set(new Map());
    this.drafts.set(new Map());
    this.replies.set(new Map());
    this.voiceDrafts.set(new Map());
    this.gifDrafts.set(new Map());
    this.recipientDrafts.set(new Map());
    this.readingPositions.clear();
    this.inboxPositions.clear();
    this.inboxSearchText.set('');
    this.detailValue.set(null);
    this.inboxFilterValue.set({});
    this.inboxGeneration++;
    this.lastInboxRevision = null;
    this.outbox.set(new Map());
    this.denied.set(new Map());
    this.knownStatus.set(null);
    this.olderCursor.set(null);
    this.readInFlight.clear();
    this.advanced.clear();
    this.startRetries.clear();
    this.revalidateHistoryPending = false;
    this.pendingRefresh.set(null);
    this.pendingHistory = null;
    this.startingRecipient.set(null);
    this.historyError.set(null);
    this.startError.set(null);
    this.actionError.set(null);
  }

  private revalidateHistoryPending = false;

  private takePendingHistory() {
    const pending = this.pendingHistory;
    this.pendingHistory = null;
    return pending;
  }

  private queueRefresh({ inbox, requests, history, live, retry }: PendingRefresh): void {
    this.pendingRefresh.update(pending => {
      const previousHistory = pending?.history ?? null;
      return {
        inbox: inbox || !!pending?.inbox,
        requests: requests || !!pending?.requests,
        history: previousHistory === null ? history
          : history === null || previousHistory === history ? previousHistory : true,
        live: live || !!pending?.live,
        retry: retry || !!pending?.retry,
      };
    });
  }

  private cancelLiveInboxSync(): void {
    clearTimeout(this.liveInboxTimer);
    this.liveInboxTimer = undefined;
  }

  /** Reconcile once if the global socket advanced while the chat route was absent. */
  resumeInbox(revision: number): void {
    if (!this.account()) return;
    if (this.lastInboxRevision !== null && this.lastInboxRevision !== revision)
      this.onSync({ includeRequests: false, includeHistory: false });
    this.lastInboxRevision = revision;
  }

  /** Apply a single revision; recover only the state not covered by its payload. */
  applyRevision(event: ChatRevision, revision: number): boolean {
    if (event.account !== this.account()) return false;
    this.lastInboxRevision = revision;

    const active = this.active();
    const scope = event.live && !event.invalidateHistory ? event.conversationId : null;
    const activeScope = scope !== null && active === scope;
    const needsDetails = !!active && (!scope || (activeScope && this.activeStatus() !== 'ACTIVE'));
    if (event.invalidateHistory) this.clearWatch();

    const item = event.inboxState?.item;
    const inboxApplied = !!scope && !!item &&
      this.applyLiveInbox(event.account, scope, item, event.inboxState?.lastReadSequence);
    const readApplied = !!scope && event.readOnly === true &&
      event.inboxState?.lastReadSequence !== undefined &&
      this.applyLiveRead(event.account, scope, event.inboxState.lastReadSequence);
    const mutationApplied = activeScope && !!event.mutation &&
      this.applyLiveMutation(event.account, event.mutation);
    const historyApplied = activeScope && (readApplied || mutationApplied ||
      (!!event.updates && this.watchedConversationId() === scope &&
        this.applyLiveUpdates(event.account, scope, event.updates)));

    if (activeScope && !historyApplied) this.setWatchReady(event.account, scope, false);

    const includeInbox = !inboxApplied;
    const includeRequests = !scope && this.requestsVisible();
    const includeHistory = !!active && (!scope || activeScope) && !historyApplied;
    const revalidateHistory = includeHistory && (event.invalidateHistory || !!event.mutation);

    if (includeInbox && !includeRequests && !includeHistory && !needsDetails && scope) {
      this.scheduleLiveInboxSync();
    } else if (includeInbox || includeRequests || includeHistory) {
      this.onSync({
        includeInbox,
        includeRequests,
        includeHistory,
        announceIncoming: event.live,
        revalidateHistory,
        deltaConversationId: activeScope && !revalidateHistory ? scope : null,
      });
    }
    return needsDetails;
  }

  /** Coalesce ordinary inbox-only hints; history and permission recovery remain immediate. */
  scheduleLiveInboxSync(): void {
    if (!this.account() || this.liveInboxTimer !== undefined) return;
    const account = this.account();
    this.liveInboxTimer = setTimeout(() => {
      this.liveInboxTimer = undefined;
      if (account !== this.account()) return;
      this.onSync({ includeRequests: false, includeHistory: false });
    }, LIVE_INBOX_COALESCE_MS);
  }

  refresh({
    includeInbox = true,
    includeRequests = true,
    includeHistory = true,
    deltaConversationId = null,
    announceIncoming = false,
    retryTransient = false,
  }: RefreshOptions = {}): void {
    if (!this.account()) return;
    this.cancelLiveInboxSync();
    if (this.historyRead()?.mode === 'refresh' || this.loadingInbox() || this.loadingRequests()) {
      this.queueRefresh({
        inbox: includeInbox,
        requests: includeRequests,
        history: includeHistory ? deltaConversationId ?? true : null,
        live: announceIncoming,
        retry: retryTransient,
      });
      return;
    }
    if (includeInbox) this.fetchInbox(false);
    if (includeRequests) this.fetchRequests(false);
    if (includeHistory) {
      this.fetchHistory({
        mode: 'refresh',
        live: announceIncoming,
        retry: retryTransient,
        deltaConversationId,
      });
    }
  }

  canReactToMessage(messageId: string): boolean {
    if (!this.active() || this.activeStatus() !== 'ACTIVE') return false;
    const row = this.historyIndex().byId.get(messageId);
    return !!row && !row.deletedAt && !row.locallyDeleted;
  }

  toggleReaction(messageId: string, emoji: ChatReactionEmoji): void {
    const id = this.active();
    if (!id || !this.canReactToMessage(messageId)) return;
    const historyEpoch = this.historyEpoch;
    const row = this.historyIndex().byId.get(messageId);
    const intents = this.reactionIntents();
    const existing = intents.get(messageId);
    const selected =
      existing === undefined
        ? (row?.reactions?.find((item) => item.reactedByMe)?.emoji ?? null)
        : existing.desired;
    const token = existing?.token ?? Symbol();
    this.reactionIntents.set(
      new Map(intents).set(messageId, {
        token,
        desired: selected === emoji ? null : emoji,
      }),
    );
    if (existing) return; // A running request will apply the latest queued intent.

    const activeIntent = () => this.reactionIntents().get(messageId);
    const current = () =>
      this.historyEpoch === historyEpoch &&
      this.active() === id &&
      activeIntent()?.token === token &&
      this.canReactToMessage(messageId);
    this.actionError.set(null);
    const finish = () => {
      if (activeIntent()?.token === token) this.clearReactionIntent(messageId);
    };
    const sendLatest = () => {
      const intent = activeIntent();
      if (!current() || !intent) { finish(); return; }
      const { desired } = intent;
      this.api.react(id, messageId, desired, (result) => {
        if (!current()) { finish(); return; }
        if (!result.ok) {
          this.actionError.set(safeError(result.error, 'Couldn’t update your reaction. Try again.'));
          finish();
          return;
        }
        try {
          const reactions = pageList(result.value.reactions);
          this.history.update((items) =>
            items.map((item) => item.id === messageId ? { ...item, reactions } : item),
          );
          const confirmed = reactions.find((item) => item.reactedByMe)?.emoji ?? null;
          const latest = activeIntent()?.desired;
          if (latest === desired || latest === confirmed) finish();
          else sendLatest();
        } catch (error) {
          this.actionError.set(safeError(error, 'Couldn’t update your reaction. Try again.'));
          finish();
        }
      }, this.accountRequests.signal);
    };
    sendLatest();
  }

  private clearReactionIntent(messageId: string): void {
    this.reactionIntents.update((intents) => withoutDraft(intents, messageId));
  }

  onSync({
    announceIncoming = false,
    revalidateHistory = false,
    includeInbox = true,
    includeRequests = true,
    includeHistory = true,
    deltaConversationId = null,
  }: SyncOptions = {}): void {
    if (!this.account()) return;
    this.cancelLiveInboxSync();
    this.revalidateHistoryPending ||= revalidateHistory;
    this.queueRefresh({
      inbox: includeInbox,
      requests: includeRequests,
      history: includeHistory ? deltaConversationId ?? true : null,
      live: announceIncoming && includeHistory,
      retry: true,
    });
  }

  /** Apply a complete server projection to an already loaded unfiltered inbox.
   * Search results and unfinished page reads retain authoritative REST recovery. */
  applyLiveInbox(account: string, id: string, item: InboxItem, lastReadSequence?: number): boolean {
    const filter = this.inboxFilter();
    if (account !== this.account() || item.conversationId !== id ||
        this.denied().has(id) || filter.query || filter.unreadOnly ||
        (lastReadSequence !== undefined && lastReadSequence < (this.advanced.get(id) ?? 0)) ||
        this.loadingInbox() || !this.inboxPage() || this.pendingRefresh()?.inbox ||
        this.liveInboxTimer !== undefined) return false;

    const timestamp = Date.parse(item.lastActivityAt);
    const upsert = (items: InboxItem[]) => {
      const current = items.find(row => row.conversationId === id);
      if (current && Date.parse(current.lastActivityAt) > timestamp) return items;
      const next = items.filter(row => row.conversationId !== id);
      const index = next.findIndex(row => {
        const previous = Date.parse(row.lastActivityAt);
        return previous < timestamp || (previous === timestamp && row.conversationId < id);
      });
      next.splice(index < 0 ? next.length : index, 0, item);
      return next.slice(0, MAX_LIST);
    };
    this.inboxItems.update(upsert);
    this.recentInboxValue.update(upsert);
    if (this.knownStatus()?.id === id) this.knownStatus.set(null);
    return true;
  }

  /** Apply one viewer-authorized mutation to loaded rows and their quote previews.
   * Never insert a message outside the loaded history or restore a locally deleted row. */
  applyLiveMutation(account: string, mutation: LiveMutation): boolean {
    const { conversationId: id, messageId, message } = mutation;
    if (account !== this.account() || id !== this.active() || this.activeStatus() !== 'ACTIVE' ||
        this.denied().has(id) || this.loadingHistory() || this.loadingOlder() ||
        this.revalidateHistoryPending || this.pendingHistory || this.pendingRefresh()?.history === true)
      return false;
    const current = this.historyIndex().byId.get(messageId);
    if (message && current && !message.deletedAt &&
        (current.deletedAt || current.locallyDeleted ||
          (current.editedAt && (!message.editedAt || compareInstant(current.editedAt, message.editedAt) > 0))))
      return false;

    const removed = !message || !!message.deletedAt;
    const preview = !removed && message?.kind === 'TEXT'
      ? Array.from(message.text ?? '').slice(0, 160).join('')
      : undefined;
    const patchQuote = (reply: ChatReply | null | undefined): ChatReply | null | undefined => {
      if (reply?.messageId !== messageId) return reply;
      if (removed) return { messageId, available: false };
      return !reply.available || preview === undefined || reply.text === preview
        ? reply
        : { ...reply, text: preview };
    };
    const patchRow = (row: ChatItem): ChatItem => {
      const reply = patchQuote(row.reply);
      return reply === row.reply ? row : { ...row, reply: reply ?? null };
    };
    this.history.update((rows) => {
      let next: ChatItem[] | undefined;
      for (const [index, row] of rows.entries()) {
        const updated = row.id !== messageId
          ? patchRow(row)
          : message ? { ...message, key: row.key, delivery: 'sent' as const } : null;
        if (updated !== row) next ??= rows.slice(0, index);
        if (updated) next?.push(updated);
      }
      return next ?? rows;
    });
    this.outbox.update((rows) => {
      let next: Map<string, ChatItem> | undefined;
      for (const [key, row] of rows) {
        if (row.conversationId !== id) continue;
        const updated = patchRow(row);
        if (updated !== row) (next ??= new Map(rows)).set(key, updated);
      }
      return next ?? rows;
    });
    if (removed) {
      this.clearReactionIntent(messageId);
      if (this.replyDraft()?.messageId === messageId) this.clearReply();
    } else {
      const draft = this.replyDraft();
      const reply = patchQuote(draft);
      if (reply && reply !== draft) this.replies.update(rows => new Map(rows).set(id, reply));
    }
    // An open isolated reply context has its own authorization and pagination window.
    const anchor = this.replyContextTarget();
    if (anchor) {
      const page = this.replyContextResource.hasValue() ? this.replyContextResource.value() : undefined;
      if (anchor === messageId || !Array.isArray(page?.messages) ||
          page.messages.some((row) => row.id === messageId || row.reply?.messageId === messageId)) {
        this.replyContextResource.reload();
      }
    }
    return true;
  }

  /** Apply only complete viewer-authorized append windows. Never replace newer local mutations
   * with an overlapping WATCH acknowledgement. A gap or invalidation still uses normal recovery. */
  applyLiveUpdates(account: string, id: string, page: MessageUpdates, announce = true): boolean {
    const after = this.serverSequence;
    if (account !== this.account() || id !== this.active() || this.activeStatus() !== 'ACTIVE' ||
        after === null || this.denied().has(id) ||
        this.loadingHistory() || this.loadingOlder() || this.revalidateHistoryPending ||
        this.pendingHistory || this.pendingRefresh()?.history === true) return false;
    return this.mergeLiveWindow(page, { conversationId: id, afterSequence: after, announce });
  }

  private mergeLiveWindow(
    page: MessageUpdates,
    { conversationId, afterSequence, announce, strict = false }: LiveWindowOptions,
  ): boolean {
    if (!isCompleteLiveWindow(page, conversationId, strict ? afterSequence : 0)) return false;
    const incoming = page.messages.filter((message) => message.sequence > afterSequence);
    if (!incoming.length) return true;
    const history = this.history();
    const existing = this.historyKeys();
    // An acknowledged optimistic send may already be displayed ahead of this cursor.
    // Preserve its newer edit/reaction state; the window still advances the server cursor.
    const additions = incoming.filter((message) => !existing.has(keyOf(message)));
    if (additions.length) {
      const updated = mergeChatMessages(history, additions).slice(-MAX_HISTORY);
      this.history.set(updated);
      if (updated.length >= MAX_HISTORY) this.olderCursor.set(null);
    }
    this.serverSequence = incoming.at(-1)?.sequence ?? afterSequence;
    this.acknowledge(incoming);
    const count = additions.filter((message) => message.senderId !== this.account() && !message.deletedAt).length;
    if (announce && count)
      this.incomingAnnouncement.update(({ revision }) => ({ count, revision: revision + 1 }));
    return true;
  }

  private fetchInbox(appendPage: boolean): void {
    if (!this.account() || this.loadingInbox()) return;
    if (appendPage) {
      const cursor = this.inboxCursor();
      if (cursor) this.inboxBefore.set(cursor);
      else if (this.inboxBefore() && this.inboxResource.error() && !this.inboxDenied()) this.inboxResource.reload();
    } else if (this.inboxBefore()) {
      this.inboxBefore.set(null);
    } else {
      this.inboxResource.reload();
    }
  }

  private fetchRequests(appendPage: boolean): void {
    if (!this.account() || !this.requestsVisible() || this.loadingRequests()) return;
    if (appendPage) {
      const cursor = this.requestsCursor();
      if (cursor) this.requestsAfter.set(cursor);
      else if (this.requestsAfter() && this.requestsResource.error() && !this.requestsDenied()) this.requestsResource.reload();
    } else if (this.requestsAfter()) {
      this.requestsAfter.set(null);
    } else {
      this.requestsResource.reload();
    }
  }

  setInboxFilter(filter: InboxFilter): void {
    const current = this.inboxFilter();
    if (
      Boolean(current.unreadOnly) === Boolean(filter.unreadOnly) &&
      (current.query ?? '') === (filter.query ?? '')
    )
      return;
    this.inboxFilterValue.set(filter);
    this.inboxGeneration++;
    // The resource and linked list reset automatically when the filter changes.
  }

  adoptDetails(accountId: string, detail: ConversationDetails): void {
    if (
      this.account() !== accountId ||
      this.active() !== detail.conversationId ||
      this.denied().has(detail.conversationId)
    )
      return;
    this.detailValue.set(detail);
    const cursor = detail.lastReadSequence;
    if (cursor != null) this.rememberReadCursor(detail.conversationId, cursor);
  }

  invalidateSendPermission(account: string, id: string): void {
    const detail = this.activeDetails();
    if (account === this.account() && id === this.active() && detail?.canSend) {
      this.detailValue.set({ ...detail, canSend: false });
    }
  }

  setMute(duration: ConversationMuteDuration, complete: (success: boolean) => void): void {
    const id = this.active();
    const account = this.account();
    if (!id || !account || this.activeStatus() !== 'ACTIVE') { complete(false); return; }
    const epoch = this.epoch;
    const threadEpoch = this.historyEpoch;
    this.api.setMute(id, duration, (result) => {
      if (!result.ok || epoch !== this.epoch || threadEpoch !== this.historyEpoch || this.active() !== id) {
        complete(false);
        return;
      }
      const detail = this.activeDetails();
      if (!detail) { complete(false); return; }
      const mute = result.value;
      this.detailValue.set({ ...detail, ...mute });
      const withMute = (items: InboxItem[]) =>
        items.map((item) => item.conversationId === id ? { ...item, ...mute } : item);
      this.inboxItems.update(withMute);
      this.recentInboxValue.update(withMute);
      complete(true);
    }, this.accountRequests.signal);
  }

  applyBlock(conversationId: string): void {
    this.denyConversation(conversationId);
    this.requestItems.update((items) =>
      items.filter((item) => item.conversationId !== conversationId),
    );
    this.onSync();
  }

  rememberReadingPosition(conversationId: string, distanceFromBottom: number): void {
    if (!this.account() || this.active() !== conversationId) return;
    this.readingPositions.delete(conversationId);
    if (distanceFromBottom > 64) {
      this.readingPositions.set(conversationId, distanceFromBottom);
      if (this.readingPositions.size > 30) {
        const first = this.readingPositions.keys().next().value;
        if (first) this.readingPositions.delete(first);
      }
    }
  }

  readingPosition(conversationId: string): number | undefined {
    return this.readingPositions.get(conversationId);
  }

  rememberInboxPosition(key: string, top: number): void {
    if (!this.account()) return;
    this.inboxPositions.delete(key);
    if (top > 0) {
      this.inboxPositions.set(key, top);
      if (this.inboxPositions.size > 12) {
        const first = this.inboxPositions.keys().next().value;
        if (first) this.inboxPositions.delete(first);
      }
    }
  }

  inboxPosition(key: string): number {
    return this.inboxPositions.get(key) ?? 0;
  }

  getRecipientDraft(recipientId: string | null): string {
    return recipientId ? (this.recipientDrafts().get(recipientId) ?? '') : '';
  }

  setRecipientDraft(recipientId: string, text: string): void {
    if (!this.account()) return;
    this.recipientDrafts.update((drafts) => {
      const next = new Map(drafts);
      next.delete(recipientId);
      if (text) next.set(recipientId, text.slice(0, MESSAGE_MAX_LENGTH));
      if (next.size > 30) {
        const first = next.keys().next().value;
        if (first) next.delete(first);
      }
      return next;
    });
  }

  loadMoreInbox() {
    return this.fetchInbox(true);
  }
  setRequestsVisible(visible: boolean): void {
    if (this.requestsVisible() === visible) return;
    if (!visible) this.requestsAfter.set(null);
    this.requestsVisible.set(visible);
  }

  reloadRequests(): void {
    this.fetchRequests(false);
  }

  loadMoreRequests() {
    return this.fetchRequests(true);
  }
  loadOlder() {
    return this.fetchHistory({ mode: 'older' });
  }

  open(id: string | null, threadSnapshot = false): void {
    if (!this.account() || id === this.active()) return;
    if (id === null) {
      const row = this.activeConversation();
      const newest = this.history().at(-1);
      // History may be ahead when the server's inbox projection was missed.
      // Request the authoritative preview and read count, not a client reconstruction.
      if (row?.status === 'ACTIVE' && newest && !newest.deletedAt && !newest.locallyDeleted &&
          compareInstant(newest.createdAt, row.lastActivityAt) > 0) {
        this.scheduleLiveInboxSync();
      }
    }
    this.historyEpoch++;
    this.historyRead.set(null);
    this.serverSequence = null;
    this.watchSeed.set(null);
    this.clearWatch();
    this.pendingHistory = null;
    this.revalidateHistoryPending = false;
    this.active.set(id);
    this.detailValue.set(null);
    this.selectedRequest.set(null);
    this.actionError.set(null);
    this.historyError.set(null);
    this.reactionIntents.set(new Map());
    this.olderCursor.set(null);
    if (id) this.fetchHistory({ mode: 'initial', threadSnapshot });
  }

  acceptMessageEdit(
    account: string,
    conversationId: string,
    messageId: string,
    text: string,
    expectedEditedAt: string | null,
    editedAt: string,
    realtime = false,
  ): void {
    if (
      account !== this.account() ||
      conversationId !== this.active() ||
      this.denied().has(conversationId)
    )
      return;
    const row = this.historyIndex().byId.get(messageId);
    this.history.update((items) => {
      if (
        !row ||
        row.deletedAt ||
        row.locallyDeleted ||
        ((row.editedAt ?? null) !== expectedEditedAt && row.editedAt !== editedAt)
      )
        return items;
      return items.map((item) =>
        item.id === messageId
          ? { ...item, text, editedAt }
          : item.reply?.messageId === messageId && item.reply.available
            ? { ...item, reply: { ...item.reply, text: Array.from(text).slice(0, 160).join('') } }
            : item,
      );
    });
    if (!realtime) this.onSync({ revalidateHistory: true });
  }

  acceptMessageDeletion(
    account: string,
    conversationId: string,
    messageId: string,
    scope: MessageDeleteScope,
    realtime = false,
  ): void {
    if (
      account !== this.account() ||
      conversationId !== this.active() ||
      this.denied().has(conversationId)
    )
      return;
    this.clearReactionIntent(messageId);
    const withoutQuote = (item: ChatItem): ChatItem =>
      item.reply?.messageId === messageId
        ? { ...item, reply: { messageId, available: false } }
        : item;
    this.history.update((items) =>
      items.flatMap((item) => {
        if (item.id !== messageId) return [withoutQuote(item)];
        if (scope === 'for-me') return [];
        if (item.deletedAt) return [item];
        // The server returns 204. Hide content immediately without inventing a server timestamp.
        return [
          {
            ...item,
            locallyDeleted: true,
            text: null,
            gif: null,
            voice: null,
            reply: null,
            correction: null,
            invitation: null,
            reactions: [],
          },
        ];
      }),
    );
    this.outbox.update(
      (items) =>
        new Map(
          [...items].map(([key, item]) => [
            key,
            item.conversationId === conversationId ? withoutQuote(item) : item,
          ]),
        ),
    );
    if (this.replyDraft()?.messageId === messageId) this.clearReply();
    if (!realtime) this.onSync({ revalidateHistory: true });
  }

  private fetchHistory({
    mode,
    live = false,
    retry = false,
    deltaConversationId = null,
    threadSnapshot = false,
  }: HistoryOptions): void {
    const id = this.active();
    if (!id) return;
    if (this.historyRead()) {
      if (mode === 'refresh') this.pendingHistory = {
        live: live || !!this.pendingHistory?.live,
        retry: retry || !!this.pendingHistory?.retry,
      };
      return;
    }
    const cursor = this.olderCursor();
    if (mode === 'older' && cursor === null) return;
    const denial = this.denied().get(id);
    const expand = mode === 'refresh' && this.revalidateHistoryPending;
    if (expand) this.revalidateHistoryPending = false;
    const after = deltaConversationId === id && !expand && denial === undefined ? this.serverSequence : null;
    this.pendingHistory = null;
    this.historyError.set(null);
    this.historyRead.set({
      query: after === null
        ? { conversationId: id, beforeSequence: mode === 'older' ? cursor ?? undefined : undefined, retry,
            ...(threadSnapshot && mode === 'initial' ? { threadSnapshot: true } : {}) }
        : { conversationId: id, afterSequence: after, retry: false },
      mode, epoch: this.historyEpoch, denial, before: this.history(), cursor, after,
      live, expand, retry, messages: [], newestServer: 0, pages: 0,
    });
  }

  private isCurrentRead(read: HistoryRead): boolean {
    return this.historyRead() === read && read.epoch === this.historyEpoch &&
      this.active() === read.query.conversationId && this.denied().get(read.query.conversationId) === read.denial;
  }

  private finishHistoryRead(read: HistoryRead, olderLoaded = false): void {
    if (this.historyRead() !== read) return;
    this.historyRead.set(null);
    if (olderLoaded) this.olderLoaded.update(value => value + 1);
    const pending = this.takePendingHistory();
    if (pending) this.fetchHistory({ mode: 'refresh', ...pending });
  }

  private fallbackHistory(read: HistoryRead): void {
    const expand = this.revalidateHistoryPending;
    this.revalidateHistoryPending = false;
    this.historyRead.set({ ...read, expand,
      query: { conversationId: read.query.conversationId, retry: read.retry },
    });
  }

  private failHistoryRead(read: HistoryRead, error: unknown): void {
    if (!this.isCurrentRead(read)) { this.finishHistoryRead(read); return; }
    if (read.query.afterSequence !== undefined) {
      this.fallbackHistory(read);
      return;
    }
    if (read.expand && transientReadFailure(error)) this.revalidateHistoryPending = true;
    this.historyError.set(safeError(error, 'Couldn’t load messages. Try again.'));
    if ([403, 404].includes(status(error))) this.denyConversation(read.query.conversationId);
    this.finishHistoryRead(read);
  }

  private acceptHistoryPage(read: HistoryRead, result: HistoryPage | MessageUpdates, recovered: boolean): void {
    if (!this.isCurrentRead(read)) { this.finishHistoryRead(read); return; }
    const id = read.query.conversationId;
    const after = read.query.afterSequence;
    if (after !== undefined) {
      const page = result as MessageUpdates;
      if (this.history() !== read.before || this.revalidateHistoryPending || this.pendingHistory ||
          this.pendingRefresh()?.history === true ||
          !this.mergeLiveWindow(page, {
            conversationId: id,
            afterSequence: after,
            announce: read.live,
            strict: true,
          })) {
        this.fallbackHistory(read);
        return;
      }
      this.watchSeed.set({ afterSequence: this.serverSequence ?? after });
      this.finishHistoryRead(read);
      return;
    }

    try {
      const page = result as HistoryPage;
      const batch = pageList(page.messages);
      if (batch.some(message => message.conversationId !== id ||
          !Number.isSafeInteger(message.sequence) || message.sequence <= 0))
        throw new TypeError('Invalid history response');
      const messages = read.pages ? [...read.messages, ...batch] : batch;
      const newestServer = read.pages ? read.newestServer : Math.max(0, ...batch.map(row => row.sequence));
      const next = page.nextBeforeSequence ?? null;
      const oldestAtStart = read.before[0]?.sequence ?? null;
      const pages = read.pages + 1;
      if (read.expand && oldestAtStart !== null && next !== null && minimumSequence(messages) > oldestAtStart &&
          pages < MAX_HISTORY_REVALIDATION_PAGES &&
          (read.query.beforeSequence === undefined || next < read.query.beforeSequence)) {
        this.historyRead.set({ ...read, messages, newestServer, pages, live: read.live && !recovered,
          query: { conversationId: id, beforeSequence: next, retry: read.retry },
        });
        return;
      }
      this.commitHistoryPage(read, messages, newestServer, next, read.live && !recovered);
      this.finishHistoryRead(read, read.mode === 'older' && messages.length > 0);
    } catch (error) {
      this.failHistoryRead(read, error);
    }
  }

  private commitHistoryPage(read: HistoryRead, messages: ChatMessage[], newestServer: number, next: number | null, announceIncoming: boolean): void {
    const { mode, before, cursor, denial, expand } = read;
    const id = read.query.conversationId;
    const oldestAtStart = before[0]?.sequence ?? null;
    let oldest = minimumSequence(messages);
    const prior = this.history();
    // Only a concurrent local edit, delete, reaction or commit needs snapshot comparison.
    const snapshot = prior === before ? null : new Map(before.map((item) => [item.id, item]));
    if (snapshot) {
      const current = new Map(prior.map((item) => [item.id, item]));
      messages = messages.flatMap((message) => {
        const original = snapshot.get(message.id);
        if (!original) return [message];
        const latest = current.get(message.id);
        if (!latest) return [];
        if (latest.locallyDeleted && !message.deletedAt) {
          return [
            {
              ...message,
              locallyDeleted: true as const,
              text: null,
              gif: null,
              voice: null,
              reply: null,
              correction: null,
              invitation: null,
              reactions: [],
            },
          ];
        }
        if (message.deletedAt) return [message];
        return [
          {
            ...message,
            ...(latest.editedAt !== original.editedAt && {
              text: latest.text,
              editedAt: latest.editedAt,
            }),
            ...(latest.reactions !== original.reactions && { reactions: latest.reactions }),
            ...(latest.reply !== original.reply && { reply: latest.reply }),
          },
        ];
      });
      oldest = minimumSequence(messages);
    }
    if (denial !== undefined) {
      this.denied.update((entries) => {
        const updated = new Map(entries);
        updated.delete(id);
        return updated;
      });
    }
    // A missed reconnect window can leave an unknown gap. Avoid showing non-contiguous history.
    const newest = prior.at(-1)?.sequence ?? 0;
    // The optimistic tail does not prove that an intervening server page was loaded.
    const gapBoundary = read.after ?? newest;
    const reset =
      mode === 'refresh' &&
      prior.length > 0 &&
      (messages.length === 0 ||
        oldest > gapBoundary + 1 ||
        (expand && oldestAtStart !== null && next != null && oldest > oldestAtStart));
    // The fetched window replaces overlapping rows, including holes from private deletion.
    // Keep older pages outside its scope and commits that arrived after this read began.
    const retained = reset
      ? []
      : mode === 'refresh'
        ? prior.filter(
            (item) =>
              (next != null && (item.sequence ?? 0) < oldest) ||
              (snapshot !== null && !snapshot.has(item.id)),
          )
        : prior;
    const updated = mergeChatMessages(retained, messages).slice(-MAX_HISTORY);
    this.history.set(updated);
    if (announceIncoming && mode === 'refresh' && !reset && this.serverSequence !== null) {
      const account = this.account();
      const count = messages.filter(
        (entry) => entry.sequence > newest && entry.senderId !== account && !entry.deletedAt,
      ).length;
      if (count)
        this.incomingAnnouncement.update(({ revision }) => ({ count, revision: revision + 1 }));
    }
    if (mode !== 'refresh' || cursor === null || reset || expand) {
      this.olderCursor.set(updated.length >= MAX_HISTORY ? null : (next ?? null));
    }
    if (mode !== 'older') {
      this.serverSequence = Number.isSafeInteger(newestServer) && newestServer >= 0 ? newestServer : null;
      this.watchSeed.set(this.serverSequence === null ? null : { afterSequence: this.serverSequence });
    }
    this.acknowledge(messages);
  }

  setDraft(text: string): void {
    const id = this.active();
    if (!id) return;
    this.drafts.update((drafts) => {
      const next = new Map(drafts);
      if (!text) next.delete(id);
      else {
        next.delete(id);
        next.set(id, text.slice(0, MESSAGE_MAX_LENGTH));
        if (next.size > 30) {
          const first = next.keys().next().value;
          if (first) next.delete(first);
        }
      }
      return next;
    });
  }

  setGifDraft(draft: GifItem | null): void {
    const id = this.active();
    if (!id || !this.account() || (draft && this.activeStatus() !== 'ACTIVE')) return;
    if (this.gifDraft() === draft) return;
    this.gifDrafts.update((drafts) => {
      const next = new Map(drafts);
      next.delete(id);
      if (draft) next.set(id, draft);
      if (next.size > 30) {
        const oldest = next.keys().next().value;
        if (oldest) next.delete(oldest);
      }
      return next;
    });
  }

  setVoiceDraft(draft: VoiceDraft | null): void {
    const id = this.active();
    if (!id || !this.account() || (draft && this.activeStatus() !== 'ACTIVE')) return;
    if (draft && !this.canKeepVoiceDraft()) {
      this.actionError.set('Send or discard a voice note in another chat to make room.');
      return;
    }
    this.voiceDrafts.update((drafts) => {
      const updated = new Map(drafts);
      updated.delete(id);
      if (draft) updated.set(id, draft);
      return updated;
    });
  }

  private putOutbox(item: ChatItem): void {
    this.outbox.update((items) => new Map(items).set(item.key, item));
  }

  private acknowledge(messages: readonly ChatMessage[]): void {
    const queued = this.outbox();
    if (!queued.size) return;
    let voiceConfirmed = false;
    const acknowledged = new Map(queued);
    for (const item of messages) {
      if (!acknowledged.delete(keyOf(item))) continue;
      voiceConfirmed ||= item.kind === 'VOICE' && item.conversationId === this.active();
    }
    if (acknowledged.size === queued.size) return;
    this.outbox.set(acknowledged);
    if (voiceConfirmed) {
      this.deliveryAnnouncement.update(({ revision }) => ({
        kind: 'VOICE',
        status: 'sent',
        revision: revision + 1,
      }));
    }
  }

  private denyConversation(id: string): void {
    this.denied.update((entries) => new Map(entries).set(id, Symbol()));
    if (this.active() === id) {
      this.clearWatch();
      this.watchSeed.set(null);
      this.serverSequence = null;
      this.historyRead.set(null);
      this.pendingHistory = null;
      this.reactionIntents.set(new Map());
      this.history.set([]);
      this.olderCursor.set(null);
    }
    this.clearConversationDrafts(id);
  }

  private clearConversationDrafts(id: string): void {
    this.removeOutbox(id);
    this.drafts.update((drafts) => withoutDraft(drafts, id));
    this.replies.update((drafts) => withoutDraft(drafts, id));
    this.voiceDrafts.update((drafts) => withoutDraft(drafts, id));
    this.gifDrafts.update((drafts) => withoutDraft(drafts, id));
    this.readingPositions.delete(id);
  }

  private removeOutbox(id: string): void {
    this.outbox.update(
      (items) => new Map([...items].filter(([, item]) => item.conversationId !== id)),
    );
  }

  private replyFor(message: ChatItem): ChatReply | null {
    const id = this.active();
    if (
      !id ||
      !this.account() ||
      this.activeStatus() !== 'ACTIVE' ||
      message.conversationId !== id ||
      !message.id ||
      message.deletedAt ||
      message.locallyDeleted ||
      message.delivery !== 'sent'
    )
      return null;
    return {
      available: true,
      messageId: message.id,
      senderId: message.senderId,
      kind: message.kind ?? 'TEXT',
      text: message.text?.slice(0, 160) ?? null,
    };
  }

  selectReply(message: ChatItem): boolean {
    const id = this.active();
    const reply = this.replyFor(message);
    if (!id || !reply) return false;
    this.replies.update((drafts) => {
      const updated = new Map(drafts);
      updated.delete(id);
      updated.set(id, reply);
      if (updated.size > 30) {
        const oldest = updated.keys().next().value;
        if (oldest) updated.delete(oldest);
      }
      return updated;
    });
    return true;
  }

  clearReply(): void {
    const id = this.active();
    if (id) this.replies.update((drafts) => withoutDraft(drafts, id));
  }

  send(value = this.draft(), complete: (success: boolean) => void = () => undefined): void {
    const id = this.active();
    const account = this.account();
    const text = value.trim();
    if (
      !id ||
      !account ||
      !text ||
      text.length > MESSAGE_MAX_LENGTH ||
      this.activeStatus() !== 'ACTIVE'
    )
      return complete(false);
    const item = this.queueMessage({ text }, id, account);
    if (!item) return complete(false);
    this.setDraft('');
    this.deliver(item, complete);
  }

  /** Queue a contextual reply without consuming another unsent draft or its reply target. */
  enqueueTextReply(message: ChatItem, value: string, correction?: ChatCorrection): boolean {
    const id = this.active();
    const account = this.account();
    const reply = this.replyFor(message);
    const text = value.trim();
    if (!id || !account || !reply || !text || text.length > MESSAGE_MAX_LENGTH) return false;
    if (correction && (message.senderId === account || (message.kind ?? 'TEXT') !== 'TEXT')) return false;
    const item = this.queueMessage({ text, ...(correction ? { correction } : {}) }, id, account, reply);
    if (!item) return false;
    this.deliver(item);
    return true;
  }

  enqueueGif(providerId: string, preview?: ChatGif): boolean {
    const id = this.active();
    const account = this.account();
    if (!id || !account || !providerId || this.activeStatus() !== 'ACTIVE') return false;
    const item = this.queueMessage(
      { text: null, kind: 'GIF', gifProviderId: providerId, gif: preview },
      id,
      account,
    );
    if (!item) return false;
    this.setGifDraft(null);
    void this.deliver(item);
    return true;
  }

  enqueueVoice(draft: VoiceDraft, sendWaveform: boolean): boolean {
    const id = this.active(),
      account = this.account();
    if (
      !id ||
      !account ||
      this.activeStatus() !== 'ACTIVE' ||
      !draft.recording.size ||
      !Number.isFinite(draft.durationMs) ||
      draft.durationMs <= 0
    )
      return false;

    if (
      [...this.outbox().values()].filter((item) => item.recording).length >=
      MAX_BACKGROUND_RECORDINGS
    ) {
      this.actionError.set('Retry or discard an unsent voice note before sending more.');
      return false;
    }

    const waveform = draft.waveform
      .slice(0, 32)
      .map((value) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0));
    const item = this.queueMessage(
      {
        kind: 'VOICE',
        text: null,
        voice: {
          durationMs: Math.round(draft.durationMs),
          waveform,
          mediaType: draft.recording.type,
        },
        recording: draft.recording,
        uploadWaveform: sendWaveform ? waveform : undefined,
      },
      id,
      account,
    );
    if (!item) return false;
    this.setVoiceDraft(null);
    void this.deliver(item);
    return true;
  }

  private queueMessage(
    content: Pick<
      ChatItem,
      'text' | 'kind' | 'gifProviderId' | 'gif' | 'voice' | 'recording' | 'uploadWaveform' | 'correction'
    >,
    id: string,
    account: string,
    replyOverride?: ChatReply,
  ): ChatItem | null {
    if (this.outbox().size >= MAX_PENDING) {
      this.actionError.set('Retry an unsent message before sending more.');
      return null;
    }
    const clientMessageId = globalThis.crypto.randomUUID();
    const reply = replyOverride ?? this.replyDraft();
    const item: ChatItem = {
      ...content,
      ...(reply ? { reply } : {}),
      id: null,
      key: keyOf({ senderId: account, clientMessageId }),
      conversationId: id,
      clientMessageId,
      senderId: account,
      createdAt: new Date().toISOString(),
      editedAt: null,
      deletedAt: null,
      delivery: content.recording ? 'uploading' : 'pending',
      sequence: null,
    };
    this.putOutbox(item);
    if (reply && !replyOverride) this.clearReply();
    return item;
  }

  retry(clientMessageId: string, complete: (success: boolean) => void = () => undefined): void {
    const account = this.account();
    const item = account
      ? this.outbox().get(keyOf({ senderId: account, clientMessageId }))
      : undefined;
    if (
      !item ||
      (item.delivery !== 'failed' && item.delivery !== 'unknown') ||
      item.conversationId !== this.active() ||
      this.activeStatus() !== 'ACTIVE'
    )
      return complete(false);
    const pending: ChatItem = {
      ...item,
      deliveryError: undefined,
      delivery: item.recording ? 'uploading' : 'pending',
    };
    this.putOutbox(pending);
    this.deliver(pending, complete);
  }

  dismissFailed(clientMessageId: string): void {
    const account = this.account();
    if (!account) return;
    const key = keyOf({ senderId: account, clientMessageId });
    const item = this.outbox().get(key);
    if (
      !item ||
      (item.delivery !== 'failed' && item.delivery !== 'unknown') ||
      item.conversationId !== this.active()
    )
      return;
    this.outbox.update((items) => {
      const next = new Map(items);
      next.delete(key);
      return next;
    });
  }

  private deliver(item: ChatItem, complete: (success: boolean) => void = () => undefined): void {
    const epoch = this.epoch;
    const signal = this.accountRequests.signal;
    this.actionError.set(null);
    const replyToMessageId = item.reply?.messageId;
    const finish = (result: CommandResult<MessageResult>) => {
      if (epoch !== this.epoch) { complete(false); return; }
      // A newer history window may already have confirmed this send.
      if (!this.outbox().has(item.key)) { complete(true); return; }
      if (result.ok && result.value?.conversationId === item.conversationId &&
          result.value.message?.conversationId === item.conversationId &&
          result.value.message.clientMessageId === item.clientMessageId &&
          result.value.message.senderId === item.senderId &&
          Number.isSafeInteger(result.value.message.sequence)) {
        this.acceptDelivery(result.value);
        complete(true);
        return;
      }
      // A malformed success acknowledgement is an ambiguous commit, not a failed send.
      const error = result.ok ? null : result.error;
      const code = result.ok ? 0 : status(error);
      const uncertain = [0, 408, 500, 502, 503, 504].includes(code);
      this.putOutbox({
        ...item,
        delivery: uncertain ? 'unknown' : 'failed',
        deliveryError: uncertain ? undefined : safeError(error, 'Not sent'),
      });
      // A refused write doesn't establish that the account may no longer read this chat.
      // Keep local bytes/text and reconcile against the history endpoint.
      const deniedWrite = code === 401 || code === 403 || (!item.gifProviderId && code === 404);
      if (deniedWrite && this.active() === item.conversationId) {
        this.actionError.set(safeError(error, 'You can’t send messages in this conversation.'));
        const detail = this.activeDetails();
        if (code === 403 && detail?.canSend) {
          this.detailValue.set({ ...detail, canSend: false });
        }
        this.permissionRevision.update((revision) => revision + 1);
      }
      if (!deniedWrite && this.active() === item.conversationId) {
        this.deliveryAnnouncement.update(({ revision }) => ({
          kind: item.kind ?? 'TEXT',
          status: uncertain ? 'unknown' : 'failed',
          revision: revision + 1,
        }));
      }
      if (uncertain || deniedWrite) this.onSync();
      complete(false);
    };
    if (item.recording && item.voice) {
      this.api.sendVoice(item.conversationId, item.clientMessageId, item.recording,
        item.voice.durationMs, item.uploadWaveform, replyToMessageId, finish, signal);
    } else if (item.gifProviderId) {
      this.api.sendGif(item.conversationId, item.clientMessageId, item.gifProviderId,
        replyToMessageId, finish, signal);
    } else {
      this.api.send(item.conversationId, {
        clientMessageId: item.clientMessageId,
        text: item.text ?? '',
        ...(replyToMessageId ? { replyToMessageId } : {}),
        ...(item.correction ? { correction: item.correction } : {}),
      }, finish, signal);
    }
  }

  private acceptDelivery(result: MessageResult): void {
    if (this.active() === result.conversationId && !this.denied().has(result.conversationId)) {
      this.history.update((items) =>
        mergeChatMessages(items, [result.message]).slice(-MAX_HISTORY),
      );
      this.knownStatus.set({
        id: result.conversationId,
        status: result.status,
      });
    }
    this.acknowledge([result.message]);
    // Fresh sends provide a scoped inbox update; reconcile from the last server cursor,
    // not the optimistic acknowledgement. Legacy/retry responses retain full reconciliation.
    const active = result.status === 'ACTIVE';
    const delta = active && result.inboxUpdate && this.active() === result.conversationId
      ? result.conversationId : null;
    // A fresh commit will arrive on the established watch and trigger one inbox reconciliation.
    // PING revision recovery covers a lost final hint. Without WATCH, retain the old fallback.
    if (delta && this.watchedConversationId() === delta) return;
    this.onSync({ includeRequests: !active, deltaConversationId: delta });
  }

  start(recipientId: string, value: string, complete: (result: MessageResult | null) => void): void {
    const text = value.trim();
    if (!this.account() || this.starting() || !text || text.length > MESSAGE_MAX_LENGTH) {
      complete(null);
      return;
    }
    const epoch = this.epoch;
    const previous = this.startRetries.get(recipientId);
    const payload = previous?.text === text
      ? previous : { clientMessageId: globalThis.crypto.randomUUID(), text };
    this.startRetries.delete(recipientId);
    this.startRetries.set(recipientId, payload);
    if (this.startRetries.size > 30) {
      const oldest = this.startRetries.keys().next().value;
      if (oldest) this.startRetries.delete(oldest);
    }
    this.startingRecipient.set(recipientId);
    this.startError.set(null);
    this.api.start(recipientId, payload, (result) => {
      if (epoch !== this.epoch) { complete(null); return; }
      this.startingRecipient.set(null);
      if (!result.ok) {
        this.startError.set({
          recipientId,
          message: safeError(result.error, 'Couldn’t start a chat. Try again.'),
        });
        complete(null);
        return;
      }
      this.startRetries.delete(recipientId);
      this.knownStatus.set({ id: result.value.conversationId, status: result.value.status });
      this.onSync();
      complete(result.value);
    }, this.accountRequests.signal);
  }

  decide(id: string, action: 'accept' | 'decline', complete: (success: boolean) => void): void {
    this.perform(
      (done) => this.api.decide(id, action, done, this.accountRequests.signal),
      'Couldn’t update the request. Try again.',
      (success) => {
        if (success) {
          this.requestItems.update(items => items.filter(item => item.conversationId !== id));
          this.knownStatus.set({ id, status: action === 'accept' ? 'ACTIVE' : 'CLOSED' });
        }
        this.onSync();
        complete(success);
      },
    );
  }

  deleteConversation(id: string, complete: (success: boolean) => void): void {
    const epoch = this.epoch;
    this.perform(
      (done) => this.api.deleteConversation(id, done, this.accountRequests.signal),
      'Couldn’t delete the conversation. Try again.',
      (deleted) => {
        if (deleted && epoch === this.epoch) {
          this.inboxItems.update(items => items.filter(row => row.conversationId !== id));
          this.recentInboxValue.update(items => items.filter(row => row.conversationId !== id));
          this.clearConversationDrafts(id);
          if (this.active() === id) this.open(null);
          this.refresh({ includeRequests: false, includeHistory: false });
        }
        complete(deleted);
      },
    );
  }

  report(conversationId: string, messageId: string, reason: ReportReason, complete: (success: boolean) => void): void {
    this.perform(
      (done) => this.api.report(conversationId, messageId, reason, done, this.accountRequests.signal),
      'Couldn’t send the report. Try again.',
      complete,
    );
  }

  private perform(
    operation: (complete: (result: CommandResult<void>) => void) => void,
    fallback: string,
    complete: (success: boolean) => void,
  ): void {
    if (!this.account()) { complete(false); return; }
    const epoch = this.epoch;
    this.actionError.set(null);
    operation((result) => {
      if (epoch !== this.epoch) { complete(false); return; }
      if (!result.ok) this.actionError.set(safeError(result.error, fallback));
      complete(result.ok);
    });
  }

  applyLiveRead(account: string, id: string, cursor: number): boolean {
    if (account !== this.account() || this.denied().has(id) ||
        !Number.isSafeInteger(cursor) || cursor < 0) return false;
    this.rememberReadCursor(id, cursor);
    const detail = this.activeDetails();
    if (detail?.conversationId === id && cursor > (detail.lastReadSequence ?? 0))
      this.detailValue.set({ ...detail, lastReadSequence: cursor });
    return true;
  }

  private rememberReadCursor(id: string, cursor: number): void {
    if (!this.advanced.has(id) && this.advanced.size >= MAX_LIST) {
      const oldest = this.advanced.keys().next().value;
      if (oldest !== undefined) this.advanced.delete(oldest);
    }
    this.advanced.set(id, Math.max(this.advanced.get(id) ?? 0, cursor));
  }

  adoptPendingRequest(account: string, request: PendingRequest): void {
    if (
      account === this.account() &&
      request.conversationId === this.active() &&
      this.activeStatus() === 'PENDING'
    ) {
      this.selectedRequest.set(request);
    }
  }

  markRequestSeen(id: string): void {
    const row =
      this.requestItems().find((item) => item.conversationId === id) ?? this.activeRequest();
    if (
      !this.account() ||
      this.active() !== id ||
      !row ||
      row.seenAt ||
      this.requestSeenPending.has(id)
    )
      return;
    const epoch = this.epoch;
    this.requestSeenPending.add(id);
    this.api.markRequestSeen(id, (result) => {
      if (epoch !== this.epoch) return;
      this.requestSeenPending.delete(id);
      if (!result.ok) return;
      const mark = (item: PendingRequest) =>
        item.conversationId === id
          ? { ...item, seenAt: item.seenAt ?? new Date().toISOString() }
          : item;
      this.requestItems.update((items) => items.map(mark));
      this.selectedRequest.update((item) => (item ? mark(item) : null));
    }, this.accountRequests.signal);
  }

  private withUnreadCount(
    items: InboxItem[],
    id: string,
    unreadCount: number,
    unreadOnly = false,
  ): InboxItem[] {
    const row = items.find((item) => item.conversationId === id && item.status === 'ACTIVE');
    if (!row) return items;
    if (unreadOnly && unreadCount === 0) return items.filter((item) => item !== row);
    if (row.unreadCount === unreadCount) return items;
    return items.map((item) => (item === row ? { ...row, unreadCount } : item));
  }

  markRead(throughSequence: number): void {
    const id = this.active();
    const account = this.account();
    if (
      !id ||
      !account ||
      this.activeStatus() !== 'ACTIVE' ||
      !Number.isSafeInteger(throughSequence) ||
      throughSequence <= (this.advanced.get(id) ?? 0) ||
      !this.historyIndex().peerSequences.has(throughSequence)
    )
      return;
    const epoch = this.epoch;
    const pending = this.readInFlight.get(id);
    if (pending) {
      if (throughSequence > (pending.next ?? pending.through)) pending.next = throughSequence;
      return;
    }
    const read: { through: number; next?: number } = { through: throughSequence };
    const inbox = this.inbox();
    const recent = this.recentInbox();
    const inboxGeneration = this.inboxGeneration;
    this.readInFlight.set(id, read);
    this.api.advanceRead(id, throughSequence, (result) => {
      if (epoch !== this.epoch) return;
      try {
        if (!result.ok || !Number.isSafeInteger(result.value?.lastReadSequence) ||
            result.value.lastReadSequence < 0) return;
        const { lastReadSequence, unreadCount } = result.value;
        if (lastReadSequence < (this.advanced.get(id) ?? 0)) return;
        this.applyLiveRead(account, id, lastReadSequence);
        // A newer inbox snapshot or search may include activity that this receipt did not see.
        const countKnown = unreadCount !== undefined && Number.isSafeInteger(unreadCount) && unreadCount >= 0;
        if (countKnown && !this.loadingInbox() && inboxGeneration === this.inboxGeneration &&
            this.inbox() === inbox && this.recentInbox() === recent && !this.denied().has(id)) {
          this.inboxItems.set(this.withUnreadCount(inbox, id, unreadCount, this.inboxFilter().unreadOnly));
          this.recentInboxValue.set(this.withUnreadCount(recent, id, unreadCount));
        } else if (!countKnown || this.inboxById().get(id)?.unreadCount !== unreadCount) {
          // A live read revision may have applied the same count before its acknowledgement.
          this.fetchInbox(false);
        }
      } finally {
        if (epoch === this.epoch) {
          this.readInFlight.delete(id);
          if (read.next !== undefined && this.active() === id) this.markRead(read.next);
        }
      }
    }, this.accountRequests.signal);
  }
}
