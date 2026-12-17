import { HttpErrorResponse } from '@angular/common/http';
import { DOCUMENT, DatePipe, NgTemplateOutlet, isPlatformBrowser } from '@angular/common';
import { httpResource } from '@angular/common/http';
import {
  Component,
  ElementRef,
  LOCALE_ID,
  PLATFORM_ID,
  TemplateRef,
  DestroyRef,
  afterRenderEffect,
  afterNextRender,
  Injector,
  computed,
  debounced,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { OverlayContainer } from '@angular/cdk/overlay';
import { MatRadioModule } from '@angular/material/radio';
import { BreakpointObserver } from '@angular/cdk/layout';
import { MatDivider } from '@angular/material/divider';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatBottomSheet, type MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { firstValueFrom, map } from 'rxjs';
import { MessageComposer } from '../../../shared/ui/message-composer/message-composer';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatMenuModule, type MatMenuTrigger } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  ChatsApi,
  MESSAGE_MAX_LENGTH,
  type ReportReason,
  type ChatReactionEmoji,
  type ChatReply,
  type ConversationMute,
  type ConversationDetails,
  type PendingRequest,
  type ConversationMuteDuration,
  type MessageActionCapabilities,
  type MessageUpdates,
  type MediaCapabilities,
  type MessageDeleteScope,
  type Participant,
} from '../data-access/chats.api';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { SkeletonLoader } from '../../../shared/ui/skeleton-loader/skeleton-loader';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { displayLanguageName } from '../../profile/utils/profile-format.utils';
import { AppButton } from '../../../shared/ui/app-button/app-button';
import { CountBadge } from '../../../shared/ui/count-badge/count-badge';
import { UserAvatar } from '../../../shared/ui/user-avatar/user-avatar';
import { UsersApi } from '../../../core/auth/users-api';
import { ChatsAvailability } from '../../../core/services/chats-availability';
import { ChatSocketService } from '../data-access/chat-socket.service';
import { ChatsStore, type ChatItem } from '../data-access/chats.store';
import { ChatGifPlayback } from '../data-access/chat-gif-playback';
import { ChatGifMedia } from '../ui/chat-gif-media/chat-gif-media';
import { ChatsRecipientPicker } from '../ui/chats-recipient-picker/chats-recipient-picker';
import { createRecipientSearch, type PickerRecipient } from '../data-access/chat-recipient-suggestions';
import { PEOPLE_PICKER_SHEET } from '../../../shared/utils/people-picker-sheet';
import {
  MESSAGE_ACTIONS,
  MessageActionsSheet,
  type MessageActionChoice,
  type MessageActionsSheetData,
  type MessageActionModel,
  type MessageStandardAction,
} from '../ui/message-actions/message-actions';
import { DeleteChatMessageDialog } from '../ui/delete-chat-message-dialog/delete-chat-message-dialog';
import { ReportMessagePicker } from '../ui/report-message/report-message';
import { ChatVoiceNote } from '../ui/chat-voice-note/chat-voice-note';
import { ChatRoomInvite, type ChatRoomInviteState } from '../ui/chat-room-invite/chat-room-invite';
import { VoiceRoomApi } from '../../room/data-access/voice-room-api';
import { RoomsApi } from '../../rooms/data-access/rooms-api';
import { MAX_AVAILABILITY_ROOMS } from '../../rooms/constants/rooms.constants';
import {
  type RoomInvitationStatus,
  sameRoomIds,
  selectAvailabilityRoomIds,
  watchRoomAvailability,
} from '../../rooms/data-access/room-availability-feed';
import { ChatInvitationMessage } from '../ui/chat-invitation-message/chat-invitation-message';
import type { ChatLearningData, ChatLearningKind } from '../ui/chat-learning-dialog/chat-learning-dialog';
import { WordNotebookStorage } from '../../../shared/data-access/word-notebook-storage';
import { PrivateChatAttention } from '../../../core/services/private-chat-attention';
import { MessagingAttentionService } from '../../notifications/data-access/messaging-attention.service';
import { BrowserStorage } from '../../../core/services/browser-storage';
import { InRoomBanner } from '../../../layout/ui/inroom-banner/inroom-banner';
import { AppStore } from '../../../core/store/app.store';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { ProfilePreviewService } from '../../../shared/services/profile-preview';
import { SwipeReveal } from '../../../shared/ui/swipe-reveal/swipe-reveal';
import { openHostProfileDialog } from '../../../shared/ui/host-profile-dialog/host-profile-dialog';
import { SearchField } from '../../../shared/ui/search-field/search-field';
import {
  SegmentedControl,
  type SegmentedOption,
} from '../../../shared/ui/segmented-control/segmented-control';
import {
  createInboxTimestampFormatter,
  describeChatUpdate,
  gifRenditionSize,
  groupMessages,
  latestSentIndicator,
  mayHoldMessage,
  messageHoldMoved,
  replySwipeDistance,
} from '../utils/chats.utils';
import { KlipyGifSearch } from '../../../shared/data-access/klipy-gifs';
import type { GifItem } from '../../../shared/models/gif.model';
import type { VoiceDraft } from '../../../shared/ui/voice-message/voice-recorder';

const CHAT_REACTION_OPTIONS = [
  { emoji: '❤️', label: 'Heart' },
  { emoji: '👍', label: 'Thumbs up' },
  { emoji: '😂', label: 'Laugh' },
  { emoji: '👏', label: 'Clap' },
  { emoji: '😊', label: 'Smile' },
  { emoji: '🔥', label: 'Fire' },
] as const;

const COPY_FEEDBACK_MS = 1800;
const MAX_MESSAGE_ENTRANCES = 6;

type InboxView = 'all' | 'unread' | 'requests';
interface MutationTarget {
  readonly account: string;
  readonly conversation: string;
  readonly message: string;
}

interface MessageDeleteFailure {
  target: MutationTarget;
  scope: MessageDeleteScope;
  retryable: boolean;
}

type OpenMessageActions =
  | { kind: 'menu'; key: string; trigger: MatMenuTrigger }
  | {
      kind: 'sheet';
      key: string;
      ref: MatBottomSheetRef<MessageActionsSheet, MessageActionChoice>;
    };

interface ReplyJump {
  readonly messageId: string;
  readonly sourceKey: string;
}

interface ReplyReturn {
  readonly key: string;
  readonly scrollTop: number;
  readonly docking: boolean;
}

interface EditSession {
  readonly target: MutationTarget;
  readonly text: string;
  readonly expectedEditedAt: string | null;
  readonly conflict?: boolean;
}

@Component({
  selector: 'app-chats-page',
  imports: [
    AppButton,
    DatePipe,
    NgTemplateOutlet,
    InRoomBanner,
    EmptyState,
    SkeletonLoader,
    PageHeader,
    MessageComposer,
    ChatInvitationMessage,
    ChatVoiceNote,
    ChatRoomInvite,
    ChatGifMedia,
    ChatsRecipientPicker,
    MatProgressBarModule,
    CountBadge,
    UserAvatar,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatDialogModule,
    MatDivider,
    MatRadioModule,
    SearchField,
    SegmentedControl,
    SwipeReveal,
  ],
  providers: [KlipyGifSearch, ChatGifPlayback],
  templateUrl: './chats.page.html',
  styleUrls: [
    './chats.page.scss',
    '../../../shared/ui/swipe-reveal/_swipe-reveal.scss',
    './chats.thread.scss',
    './chats.mobile.scss',
  ],
  host: {
    '(window:online)': 'updateConnectivity()',
    '(window:offline)': 'updateConnectivity()',
    '(window:focus)': 'onWindowFocus()',
    '(window:resize)': 'recheckRead()',
    '(document:visibilitychange)': 'onConversationVisibilityChange()',
    '(window:blur)': 'cancelMessageHold()',
  },
})
export class ChatsPage {
  readonly store = inject(ChatsStore);
  private readonly api = inject(ChatsApi);
  readonly availability = inject(ChatsAvailability);
  private readonly stream = inject(ChatSocketService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly privateAudio = signal<HTMLAudioElement | null>(null);
  private readonly privateAttention = inject(PrivateChatAttention);
  private readonly attention = inject(MessagingAttentionService);
  readonly pendingRequestCount = this.attention.pendingRequests;
  readonly unreadConversationCount = this.attention.unreadConversations;
  private readonly reviewingRequest = viewChild<ElementRef<HTMLElement>>('reviewingRequest');
  private readonly threadComposer = viewChild<MessageComposer>('threadComposer');
  private lastReviewedRequest = '';
  private readonly liveAnnouncer = inject(LiveAnnouncer);
  private readonly notebook = inject(WordNotebookStorage);
  private readonly overlay = inject(OverlayContainer);
  private readonly dialog = inject(MatDialog);
  private readonly renderInjector = inject(Injector);
  private readonly bottomSheet = inject(MatBottomSheet);
  private readonly profiles = inject(ProfilePreviewService);
  private readonly relations = inject(SocialRelationshipStore);
  private readonly supportBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly formatTimestamp = createInboxTimestampFormatter(inject(LOCALE_ID));
  private readonly now = signal(Date.now());
  readonly inboxTimestamps = computed(() => {
    const now = this.now();
    return new Map(this.store.inbox().map((row) =>
      [row.conversationId, this.formatTimestamp(row.lastActivityAt, now)] as const,
    ));
  });
  readonly inboxSearch = this.store.inboxSearchText;
  private readonly debouncedSearch = debounced(this.inboxSearch, 300);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly layoutBreakpoints = toSignal(
    this.breakpoints.observe(['(min-width: 800px)', '(pointer: coarse)']),
  );
  private readonly desktopLayout = computed(
    () => this.layoutBreakpoints()?.breakpoints['(min-width: 800px)'] === true,
  );
  readonly enterToSend = computed(() => this.layoutBreakpoints()?.breakpoints['(pointer: coarse)'] !== true);
  readonly useMessageActionSheet = computed(
    () =>
      !this.desktopLayout() || this.layoutBreakpoints()?.breakpoints['(pointer: coarse)'] === true,
  );
  readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly doc = inject(DOCUMENT);
  private readonly params = toSignal(this.route.paramMap);
  private readonly query = toSignal(this.route.queryParamMap);
  private readonly log = viewChild<ElementRef<HTMLElement>>('history');
  private readonly inboxScroll = viewChild<ElementRef<HTMLElement>>('inboxScroll');
  private restoredInboxKey: string | null = null;
  private readonly heading = viewChild<ElementRef<HTMLElement>>('threadHeading');
  readonly id = computed(() => this.params()?.get('conversationId') ?? null);
  private readonly inboxByParticipant = computed(() =>
    new Map(this.store.inbox().map((row) => [row.participant.id, row])),
  );
  readonly recipient = computed(() => this.query()?.get('recipientId') ?? null);
  readonly recipientProfile = computed(() => {
    const id = this.recipient();
    if (!id) return undefined;
    const info = this.router.lastSuccessfulNavigation()?.extras.info as
      | {
          chatRecipient?: {
            id: string;
            displayName: string;
            avatarUrl?: string | null;
            nativeLanguage?: string | null;
          };
        }
      | undefined;
    const recipient = info?.chatRecipient;
    return recipient?.id === id
      ? recipient
      : this.inboxByParticipant().get(id)?.participant;
  });
  readonly recipientName = computed(() => this.recipientProfile()?.displayName || 'New message');
  readonly spokenLanguage = computed(() =>
    displayLanguageName(this.threadParticipant()?.nativeLanguage),
  );
  readonly conversationStarter = computed(() => {
    const learning = this.app.me()?.learningLanguages ?? [];
    const language = this.recipientProfile()?.nativeLanguage;
    const shared = learning.some((entry) => entry.languageCode === language)
      ? displayLanguageName(language)
      : '';
    return shared
      ? `Would you like to practise ${shared} together?`
      : 'Hi! Would you like to practise together?';
  });
  private readonly threadScope = computed(() => {
    const account = this.store.accountId();
    const conversation = this.id();
    return account && account === this.availability.accountId() && conversation
      ? { account, conversation }
      : undefined;
  });
  private readonly storeThreadScope = computed(() => {
    const scope = this.threadScope();
    return scope?.conversation === this.store.activeId() ? scope : undefined;
  });
  private readonly activeThreadScope = computed(() =>
    this.store.activeStatus() === 'ACTIVE' ? this.storeThreadScope() : undefined,
  );
  readonly peerTyping = computed(() => {
    const event = this.stream.typing();
    const scope = this.activeThreadScope();
    return event && scope?.account === event.account && scope.conversation === event.conversationId &&
      this.threadParticipant()?.id === event.senderId ? event.expiresAt : null;
  });
  private readonly replyJump = linkedSignal({
    source: this.activeThreadScope,
    computation: (): ReplyJump | undefined => undefined,
  });
  readonly replyContext = linkedSignal({
    source: this.activeThreadScope,
    computation: (): { messages: ChatItem[]; returnTo: ReplyReturn } | null => null,
  });
  readonly contextLoading = this.store.replyContextLoading;
  private focusReplyTarget: string | null = null;
  private pendingFocusReturn: ReplyReturn | null = null;
  private readonly renderedMessages = computed(() => {
    const latest = this.store.messages();
    const context = this.replyContext();
    if (!context) return latest;
    const current = new Map(latest.map((item) => [item.id, item]));
    return context.messages.map((item) => current.get(item.id) ?? item);
  });
  private readonly deletedOriginals = computed(
    () =>
      new Set(
        this.renderedMessages()
          .filter((item) => item.deletedAt)
          .map((item) => item.id),
      ),
  );
  private readonly messageByKey = computed(() => new Map(this.renderedMessages().map((message) => [message.key, message])));
  readonly quotePreviews = computed(() => {
    const previews = new Map<string, ReturnType<ChatsPage['quotePreview']>>();
    for (const { key, reply } of this.renderedMessages()) {
      if (reply) previews.set(key, this.quotePreview(reply));
    }
    return previews;
  });
  readonly draftQuotePreview = computed(() => {
    const reply = this.store.replyDraft();
    return reply ? this.quotePreview(reply) : null;
  });
  readonly selectedMessageActions = signal<string | null>(null);

  readonly loadVoiceRecording = (conversationId: string, messageId: string, signal: AbortSignal) =>
    this.api.voice(conversationId, messageId, signal);

  readonly sentIndicatorKey = computed(() =>
    this.replyContext()
      ? null
      : latestSentIndicator(this.renderedMessages(), this.store.accountId()),
  );
  readonly messageRows = computed(() =>
    groupMessages(this.renderedMessages(), this.firstUnreadMessage()),
  );
  private readonly unreadSnapshot = signal<{
    thread: string;
    account: string;
    cursor: number | null;
  } | null>(null);
  readonly firstUnreadMessage = computed(() => {
    if (this.replyContext()) return null;
    const snapshot = this.unreadSnapshot(),
      items = this.store.messages();
    if (
      !snapshot ||
      snapshot.thread !== this.id() ||
      snapshot.account !== this.store.accountId() ||
      snapshot.cursor === null
    )
      return null;
    const cursor = snapshot.cursor;
    const first = items[0]?.sequence;
    if (this.store.hasOlder() && first != null && first > cursor + 1) return null;
    return (
      items.find(
        (item) =>
          item.senderId !== snapshot.account && item.sequence != null && item.sequence > cursor,
      )?.key ?? null
    );
  });
  readonly enteringMessages = signal<ReadonlySet<string>>(new Set());
  readonly requestsView = computed(() => this.query()?.get('view') === 'requests');
  readonly unreadView = computed(
    () => this.media()?.inboxFilters === true && this.query()?.get('view') === 'unread',
  );
  readonly focused = computed(() => Boolean(this.id() || this.recipient()));
  readonly inboxView = computed(() =>
    this.requestsView() ? 'requests' : this.unreadView() ? 'unread' : 'all',
  );
  readonly inboxParams = computed(() => {
    const view = this.inboxView();
    return view === 'all' ? {} : { view };
  });
  private readonly inboxPositionKey = computed(() =>
    this.inboxView() === 'requests'
      ? 'requests'
      : this.inboxView() + ':' + (this.debouncedSearch.value() ?? '').trim(),
  );
  readonly inboxViews = computed<readonly SegmentedOption<InboxView>[]>(() => {
    return [
      { value: 'all', label: 'All' },
      { value: 'unread', label: 'Unread', count: this.unreadConversationCount() || null },
    ];
  });
  readonly visibleRequests = computed(() =>
    this.store.requests().filter(({ requesterId }) => !this.relations.isBlocked(requesterId)),
  );
  readonly conversation = this.store.activeConversation;
  readonly incoming = computed(() => {
    const picked =
      this.visibleRequests().find((x) => x.conversationId === this.id()) ??
      this.store.activeRequest();
    return picked && !this.relations.isBlocked(picked.requesterId) ? picked : undefined;
  });
  private readonly directRequest = httpResource<PendingRequest>(() => {
    const scope = this.storeThreadScope();
    return scope &&
      this.requestsView() &&
      this.store.activeDetails()?.status === 'PENDING' &&
      this.store.activeStatus() === 'PENDING' &&
      !this.visibleRequests().some((item) => item.conversationId === scope.conversation)
      ? this.api.pendingRequestUrl(scope.conversation)
      : undefined;
  });
  private readonly users = inject(UsersApi);
  private readonly requesterBatch = computed(
    () => {
      const account = this.availability.accountId();
      if (!account || account !== this.store.accountId()) return undefined;
      const request = this.incoming();
      const ids = this.requestsView()
        ? [...new Set(this.visibleRequests().map(({ requesterId }) => requesterId))].sort()
        : request
          ? [request.requesterId]
          : [];
      return ids.length ? { account, ids } : undefined;
    },
    {
      equal: (a, b) =>
        a === b ||
        (!!a &&
          !!b &&
          a.account === b.account &&
          a.ids.length === b.ids.length &&
          a.ids.every((id, i) => id === b.ids[i])),
    },
  );
  private readonly requesterLookup = rxResource({
    params: this.requesterBatch,
    stream: ({ params }) => this.users.getBatch(params.ids),
  });
  readonly requesterProfiles = computed(
    () => new Map((this.requesterLookup.hasValue() ? this.requesterLookup.value() : []).map((person) => [person.id, person])),
  );
  readonly draftStart = computed(() => this.store.getRecipientDraft(this.recipient()));
  readonly threadParticipant = computed<
    | Participant
    | { id: string; displayName: string; avatarUrl?: string | null; nativeLanguage?: string | null }
    | undefined
  >(
    () =>
      this.store.activeDetails()?.participant ??
      this.conversation()?.participant ??
      this.recipientProfile() ??
      this.requesterProfiles().get(this.incoming()?.requesterId ?? ''),
  );
  readonly muteOptions: readonly { value: ConversationMuteDuration; label: string }[] = [
    { value: 'ONE_HOUR', label: '1 hour' },
    { value: 'EIGHT_HOURS', label: '8 hours' },
    { value: 'TWENTY_FOUR_HOURS', label: '24 hours' },
    { value: 'INDEFINITE', label: 'Until I unmute' },
  ];
  readonly muteChoice = signal<ConversationMuteDuration>('EIGHT_HOURS');
  readonly savingMute = signal(false);
  readonly canMute = computed(() => {
    const detail = this.store.activeDetails();
    return (
      detail?.conversationId === this.id() &&
      typeof detail?.mutedIndefinitely === 'boolean' &&
      this.store.activeStatus() === 'ACTIVE'
    );
  });
  private isMuted(detail: Partial<ConversationMute> | null, now: number): boolean {
    return detail?.mutedIndefinitely === true || Date.parse(detail?.mutedUntil ?? '') > now;
  }

  readonly mutedConversations = computed(() => {
    const now = this.now();
    const ids = new Set<string>();
    for (const row of this.store.inbox()) {
      if (this.isMuted(row, now)) ids.add(row.conversationId);
    }
    return ids;
  });
  readonly conversationMuted = computed(() => this.isMuted(this.store.activeDetails(), this.now()));
  readonly blocking = signal(false);
  readonly blockTarget = computed(() => {
    const conversation = this.id();
    const account = this.store.accountId();
    if (!conversation || !account || account !== this.availability.accountId()) return null;

    const person = this.threadParticipant();
    const request = this.incoming();
    const userId = request?.requesterId ?? person?.id;
    if (!userId || userId === account || this.relations.isBlocked(userId)) return null;

    return { conversation, account, userId, name: person?.displayName || 'this user' };
  });
  readonly starting = computed(() => {
    const recipient = this.recipient();
    return recipient !== null && this.store.startingRecipient() === recipient;
  });
  readonly startError = computed(() => {
    const failure = this.store.startError();
    return failure && failure.recipientId === this.recipient() ? failure.message : null;
  });
  readonly deciding = signal(false);
  readonly reportNotice = signal('');
  private readonly messageDeleteFailure = signal<MessageDeleteFailure | null>(null);
  readonly scopedDeleteFailure = computed(() => {
    const failure = this.messageDeleteFailure();
    return failure && this.mutationScopeCurrent(failure.target) ? failure : null;
  });
  readonly copyConfirmed = signal(false);
  private copyFeedbackTimer: ReturnType<typeof setTimeout> | undefined;
  private copyAttempt = 0;
  private readonly storage = inject(BrowserStorage);
  private readonly starterKey = computed(() => {
    const owner = this.store.accountId();
    const recipient = this.recipient();
    return owner && recipient ? `SadaFM:chat-starters-dismissed:${owner}:${recipient}` : null;
  });
  private readonly startersDismissed = linkedSignal(() => {
    const key = this.starterKey();
    return !!key && this.storage.getString('local', key) === '1';
  });
  readonly showStarters = computed(() => !this.startersDismissed() && this.draftStart() === '');
  readonly hasMessageActions = computed(() => this.messageControls().size > 0);
  private readonly conversationMenuTrigger = viewChild<MatMenuTrigger>('conversationMenuTrigger');
  private heldGifFrame: Element | null = null;
  private messageHold?: {
    id: number;
    x: number;
    y: number;
    timer: ReturnType<typeof setTimeout>;
    listeners: AbortController;
    gifFrame: Element | null;
    swipe?: { message: ChatItem; rtl: boolean; row: HTMLElement; content: HTMLElement };
  };
  private openedActions?: OpenMessageActions;
  private deferredMenuAction?: { key: string; panel: HTMLElement; run: () => void };
  private openedReportPicker?: { dismiss: () => void; valid: () => boolean };
  private openedLearningPicker?: { dismiss: () => void; valid: () => boolean };
  readonly actionLabels = MESSAGE_ACTIONS;
  readonly todayMessageKeys = computed(() => {
    const today = new Date(this.now()).toDateString();
    return new Set(this.messageRows().filter(({ message, startsDay }) =>
      startsDay && new Date(message.createdAt).toDateString() === today,
    ).map(({ message }) => message.key));
  });
  readonly messageControls = computed(() => {
    const controls = new Map<string, { reply: boolean }>();
    if (this.id() !== this.store.activeId() || this.store.activeStatus() !== 'ACTIVE') return controls;
    for (const msg of this.renderedMessages()) {
      if (this.canActOnMessage(msg)) controls.set(msg.key, { reply: this.canReplyTo(msg) });
    }
    return controls;
  });
  readonly unseen = signal(false);
  readonly offline = signal(this.doc.defaultView?.navigator.onLine === false);
  private readonly roomsApi = inject(RoomsApi);
  private readonly pageVisible = signal(this.doc.visibilityState === 'visible');
  private readonly invitationCards = viewChildren('roomInvitationCard', { read: ElementRef<HTMLElement> });
  private readonly nearbyInvitationIds = linkedSignal({
    source: this.storeThreadScope,
    computation: (): readonly string[] => [],
  });
  private readonly invitationRoomIds = computed(() => {
    const scope = this.storeThreadScope();
    if (!scope) return [];
    const messages = this.renderedMessages();
    const ids = new Set<string>();
    for (let i = messages.length - 1; i >= 0; i--) {
      const message = messages[i]!;
      if (message.conversationId === scope.conversation && message.delivery === 'sent' &&
          !message.deletedAt && !message.locallyDeleted && message.invitation) {
        ids.add(message.invitation.roomId);
      }
    }
    return [...ids];
  }, { equal: sameRoomIds });
  private readonly nearbyRooms = debounced(this.nearbyInvitationIds, 200);
  readonly invitationCheck = linkedSignal({
    source: this.storeThreadScope,
    computation: (): { roomId: string; attempt: number } | null => null,
  });
  readonly invitationNavigation = linkedSignal({
    source: this.storeThreadScope,
    computation: (): { roomId: string; pending: boolean } | null => null,
  });
  private readonly availabilityParams = computed(() => {
    const scope = this.storeThreadScope();
    if (!scope || !this.supportBrowser || this.offline() || !this.pageVisible() || !this.log()) return undefined;
    const check = this.invitationCheck();
    const nearby = this.nearbyRooms.value() ?? [];
    const ids = selectAvailabilityRoomIds(this.invitationRoomIds(), check ? [check.roomId, ...nearby] : nearby);
    return ids.length ? { ...scope, ids, attempt: check?.attempt ?? 0 } : undefined;
  }, { equal: (a, b) => a === b || !!a && !!b &&
    a.account === b.account && a.conversation === b.conversation && a.attempt === b.attempt &&
    sameRoomIds(a.ids, b.ids) });
  private readonly invitationAvailability = rxResource({
    params: () => this.availabilityParams(),
    stream: ({ params }) => watchRoomAvailability(this.roomsApi, params.ids).pipe(
      map((available) => ({ scope: params, available })),
    ),
  });
  readonly invitationStatuses = computed(() => {
    const scope = this.availabilityParams();
    const statuses = new Map<string, RoomInvitationStatus>();
    if (!scope) return statuses;
    const result = this.invitationAvailability.hasValue() ? this.invitationAvailability.value() : undefined;
    const available = result?.scope === scope ? result.available : 'checking';
    for (const id of scope.ids) {
      statuses.set(id, typeof available === 'string'
        ? available
        : available.has(id) ? 'available' : 'unavailable');
    }
    return statuses;
  });

  readonly maxLength = MESSAGE_MAX_LENGTH;
  readonly canSend = computed(
    () => !!this.activeThreadScope() && this.store.activeDetails()?.canSend === true,
  );
  readonly gifs = inject(KlipyGifSearch);
  readonly app = inject(AppStore);
  private readonly voiceRoomApi = inject(VoiceRoomApi);
  readonly roomInvitationScope = computed(() => {
    const account = this.store.accountId();
    const room = this.app.activeRoomId();
    const participant = this.threadParticipant()?.id;
    const conversation = this.id();
    const persistent = this.media()?.persistentRoomInvites === true;
    if (!account || !room || !participant || participant === account || !this.canSend() ||
        !this.app.inRoom() || this.app.activeRoomParticipantIds().has(participant) ||
        (persistent && !conversation)) return null;
    return { room, participant, conversation, persistent,
      key: JSON.stringify([account, room, participant, conversation, persistent]) };
  }, { equal: (previous, next) => previous?.key === next?.key });
  private readonly roomInvitation = linkedSignal({
    source: this.roomInvitationScope,
    computation: (): { state: ChatRoomInviteState; id: string | null } => ({ state: 'idle', id: null }),
  });
  readonly roomInvitationState = computed<ChatRoomInviteState>(() => {
    const { state, id } = this.roomInvitation();
    if (!id || state === 'sent') return state;
    const room = this.roomInvitationScope()?.room;
    return this.store.messages().some((message) =>
      message.clientMessageId === id && message.senderId === this.store.accountId() &&
      message.invitation?.roomId === room && message.delivery === 'sent' &&
      !message.deletedAt && !message.locallyDeleted,
    ) ? 'sent' : state;
  });
  private readonly capabilityResource = httpResource<MediaCapabilities>(() =>
    this.store.accountId() ? this.api.mediaCapabilitiesRequest() : undefined,
  );
  readonly media = computed(() => this.capabilityResource.hasValue() ? this.capabilityResource.value() : null);
  readonly showInboxControls = computed(() => {
    const capabilities = this.media();
    return !this.requestsView() &&
      (capabilities ? capabilities.inboxFilters === true : this.capabilityResource.status() !== 'error');
  });
  private readonly lookupRecipient = httpResource<ConversationDetails>(() => {
    const account = this.store.accountId();
    const recipient = this.recipient();
    return this.media()?.conversationLookup &&
      account && account === this.availability.accountId() && recipient && !this.id()
      ? this.api.existingWithRequest(recipient)
      : undefined;
  });
  readonly recipientLookup = computed(() => {
    if (this.capabilityResource.isLoading()) return 'loading';
    if (!this.media()?.conversationLookup) return 'new';
    if (this.lookupRecipient.hasValue()) return 'found';
    const error = this.lookupRecipient.error();
    return error ? mutationStatus(error) === 404 ? 'new' : 'error' : 'loading';
  });
  // A consolidated thread read supplies initial permissions. Only enable the
  // separate details resource for legacy servers or explicit revalidation.
  private readonly detailsRequested = linkedSignal({
    source: this.threadScope,
    computation: () => false,
  });
  private readonly details = httpResource<ConversationDetails>(() => {
    const scope = this.threadScope();
    return this.media()?.conversationLookup && scope &&
      (!this.availability.readSnapshots() || this.detailsRequested())
      ? this.api.detailsRequest(scope.conversation)
      : undefined;
  });

  private refreshDetails(): void {
    if (!this.threadScope()) return;
    if (this.availability.readSnapshots() && !this.detailsRequested()) {
      this.detailsRequested.set(true);
    } else {
      this.details.reload();
    }
  }
  readonly roomMicInUse = computed(() => {
    const status = this.app.voiceRoomConnection().status;
    return Boolean(this.app.activeRoomId()) || status === 'joining' || status === 'connected';
  });
  readonly composerScope = computed(() =>
    this.canSend() ? `${this.store.accountId()}:${this.id()}` : '',
  );
  readonly editMessage = linkedSignal({
    source: () => this.composerScope(),
    computation: (): EditSession | null => null,
  });
  readonly savingEdit = signal(false);
  readonly deletingMessage = signal(false);
  readonly canRetryMessageDeletion = computed(() =>
    !this.offline() && this.stream.streamHealthy() && !this.deletingMessage(),
  );
  readonly composerText = computed(() => this.editMessage()?.text ?? this.store.draft());
  private readonly mutationTarget = signal<MutationTarget | null>(null);
  private readonly mutationActions = httpResource<MessageActionCapabilities>(() => {
    const target = this.mutationTarget();
    return target && !this.offline() && this.mutationScopeCurrent(target)
      ? this.api.messageActionsRequest(target.conversation, target.message)
      : undefined;
  });
  readonly voiceLimits = computed(() => {
    const capabilities = this.media();
    if (
      !capabilities?.voice ||
      !Number.isFinite(capabilities.maxVoiceDurationMs) ||
      !Number.isFinite(capabilities.maxVoiceBytes) ||
      capabilities.maxVoiceDurationMs <= 0 ||
      capabilities.maxVoiceBytes <= 0
    )
      return null;
    return {
      duration: capabilities.maxVoiceDurationMs,
      bytes: capabilities.maxVoiceBytes,
      waveform: capabilities.voiceWaveform === true,
    };
  });
  private previous: string | null = null;
  private previousTimelineAccount: string | null = null;
  private priorTimeline: readonly ChatItem[] = [];
  private animatedIncomingRevision = 0;
  readonly fadingTombstones = signal<ReadonlySet<string>>(new Set());
  private anchor: { element: HTMLElement; top: number } | null = null;
  private olderTrigger: HTMLButtonElement | null = null;
  private docking = true;
  private restoreDistance: number | undefined;
  private detailsRefreshTimer: ReturnType<typeof setTimeout> | undefined;
  private lastDetailsRefresh = 0;

  constructor() {
    effect(() => {
      if (!this.recipientPicker.sameAccount() && this.recipientPickerClose) {
        untracked(() => this.closeRecipientPicker());
      }
    });
    this.destroyRef.onDestroy(() => this.closeRecipientPicker());

    this.store.bindAccount(this.availability.accountId, this.availability.readSnapshots);
    effect(() => {
      const account = this.store.accountId();
      const snapshot = this.store.inboxBootstrap();
      const healthy = this.stream.streamHealthy();
      if (account && snapshot && healthy) {
        untracked(() => this.stream.adoptUnreadSnapshot(account, snapshot.revision, snapshot.unreadSummary));
      }
    });
    effect(() => {
      const scope = this.storeThreadScope();
      if (scope && this.directRequest.hasValue()) {
        const request = this.directRequest.value();
        if (request?.conversationId === scope.conversation)
          untracked(() => this.store.adoptPendingRequest(scope.account, request));
      }
    });
    effect(() => {
      const visible = this.requestsView();
      untracked(() => this.store.setRequestsVisible(visible));
    });
    this.destroyRef.onDestroy(() => this.store.setRequestsVisible(false));
    this.bindRealtimeUpdates();
    effect(() => {
      if (this.store.sendPermissionsChanged() > 0) {
        untracked(() => this.refreshDetails());
      }
    });
    effect(() => {
      const id = this.store.accountId() ? this.id() : null;
      const snapshot = this.availability.readSnapshots();
      untracked(() => this.store.open(id, snapshot));
    });
    effect(() => {
      this.recipient();
      this.store.accountId();
      this.id();
      this.reportNotice.set('');
      this.messageDeleteFailure.set(null);
      this.resetCopyFeedback();
      this.focusReplyTarget = this.pendingFocusReturn = null;
      this.cancelMessageHold();
      this.deferredMenuAction = undefined;
      this.dismissMessageActions();
      this.openedReportPicker?.dismiss();
      this.openedLearningPicker?.dismiss();
    });
    let olderLoaded = this.store.olderLoaded();
    effect(() => {
      const revision = this.store.olderLoaded();
      if (revision === olderLoaded) return;
      olderLoaded = revision;
      if (this.doc.hasFocus() && this.doc.visibilityState === 'visible')
        void this.liveAnnouncer.announce('Earlier messages loaded', 'polite', 1800);
    });
    effect(() => {
      const jump = this.replyJump();
      if (!jump) return;
      const error = this.store.replyContextError();
      const messages = this.store.replyContextMessages();
      if (!error && !messages) return;
      untracked(() => this.finishReplyJump(jump, messages, error));
    });
    effect(() => {
      const active = this.hasMessageActions();
      const opened = this.openedActions;
      const selected = opened ? this.messageByKey().get(opened.key) : undefined;
      if (
        opened &&
        (!active || !selected || !this.canActOnMessage(selected))
      ) {
        this.dismissMessageActions();
        if (opened.kind === 'menu') queueMicrotask(() => this.restoreMessageActionsFocus());
      }
      this.incoming();
      if (this.openedReportPicker && !this.openedReportPicker.valid()) {
        this.openedReportPicker.dismiss();
      }
      if (this.openedLearningPicker && !this.openedLearningPicker.valid()) {
        this.openedLearningPicker.dismiss();
      }
    });
    if (this.supportBrowser) {
      const clock = setInterval(() => this.now.set(Date.now()), 60_000);
      const mediaListening = new AbortController();
      const mediaEvent = (event: Event) => {
        if (!(event.target instanceof HTMLAudioElement)) return;
        const audio = event.target;
        if (event.type === 'play' || event.type === 'playing') this.privateAudio.set(audio);
        else if (this.privateAudio() === audio) this.privateAudio.set(null);
      };
      for (const event of ['play', 'playing', 'pause', 'ended', 'emptied', 'error']) {
        this.host.nativeElement.addEventListener(event, mediaEvent, {
          capture: true,
          signal: mediaListening.signal,
        });
      }
      effect(() => {
        this.id();
        this.store.accountId();
        this.privateAudio.set(null);
      });
      afterRenderEffect((onCleanup) => {
        const scope = this.storeThreadScope();
        const ids = this.invitationRoomIds();
        const root = this.log()?.nativeElement;
        if (!scope || ids.length <= MAX_AVAILABILITY_ROOMS || !root ||
          typeof IntersectionObserver === 'undefined') return;
        const cards = this.invitationCards();
        const visible = new Set<Element>();
        let active = true;
        const observer = new IntersectionObserver((entries) => {
          if (!active || this.storeThreadScope() !== scope) return;
          for (const entry of entries) {
            if (entry.isIntersecting) visible.add(entry.target);
            else visible.delete(entry.target);
          }
          this.nearbyInvitationIds.set([...new Set([...visible].flatMap((element) => {
            const id = element.getAttribute('data-room-id');
            return id ? [id] : [];
          }))].sort());
        }, { root, rootMargin: '300px 0px' });
        cards.forEach((card) => observer.observe(card.nativeElement));
        onCleanup(() => { active = false; observer.disconnect(); });
      });
      afterRenderEffect(() => {
        const audio = this.privateAudio();
        this.store.messages();
        if (audio && !this.host.nativeElement.contains(audio)) this.privateAudio.set(null);
      });
      this.privateAttention.bind(
        this.destroyRef,
        computed(
          () =>
            !!this.privateAudio() ||
            this.threadComposer()?.voiceOpen() === true ||
            this.store.voiceDraft() !== null,
        ),
      );
      const overlays = new MutationObserver(() => {
        const deferred = this.deferredMenuAction;
        if (deferred && !deferred.panel.isConnected) {
          this.deferredMenuAction = undefined;
          deferred.run();
        }
        this.recheckRead();
      });
      overlays.observe(this.overlay.getContainerElement(), { childList: true, subtree: true });
      effect((onCleanup) => {
        const history = this.log()?.nativeElement;
        if (!history || typeof ResizeObserver === 'undefined') return;
        // Composer expansion and viewport resize change the scrollport without a message update.
        const observer = new ResizeObserver(() => {
          if (this.docking && !this.replyContext() && this.restoreDistance === undefined) {
            this.bottom(history);
          }
        });
        observer.observe(history);
        onCleanup(() => observer.disconnect());
      });
      const viewport = this.doc.defaultView?.visualViewport;
      const recheckRead = () => this.recheckRead();
      viewport?.addEventListener('resize', recheckRead);
      viewport?.addEventListener('scroll', recheckRead);
      this.destroyRef.onDestroy(() => {
        this.cancelMessageHold();
        this.deferredMenuAction = undefined;
        this.dismissMessageActions();
        this.openedReportPicker?.dismiss();
        this.openedLearningPicker?.dismiss();
        mediaListening.abort();
        clearTimeout(this.detailsRefreshTimer);
        clearTimeout(this.copyFeedbackTimer);
        viewport?.removeEventListener('resize', recheckRead);
        viewport?.removeEventListener('scroll', recheckRead);
        clearInterval(clock);
        overlays.disconnect();
      });
    }
    let incomingRevision = this.store.incomingAnnouncement().revision;
    let deliveryRevision = this.store.deliveryAnnouncement().revision;
    let announcementTimer: ReturnType<typeof setTimeout> | undefined;
    let count = 0;
    let announcedDelivery: ReturnType<typeof this.store.deliveryAnnouncement> | undefined;
    effect((onCleanup) => {
      const account = this.store.accountId();
      const thread = this.id();
      if (!account || !thread) return;
      onCleanup(() => {
        clearTimeout(announcementTimer);
        announcementTimer = undefined;
        count = 0;
        announcedDelivery = undefined;
      });
    });
    effect(() => {
      const incoming = this.store.incomingAnnouncement();
      const delivery = this.store.deliveryAnnouncement();
      if (incoming.revision === incomingRevision && delivery.revision === deliveryRevision) return;
      if (incoming.revision !== incomingRevision) count += incoming.count;
      if (
        delivery.revision !== deliveryRevision &&
        (!announcedDelivery ||
          announcedDelivery.status !== 'failed' ||
          delivery.status === 'failed')
      ) {
        announcedDelivery = delivery;
      }
      incomingRevision = incoming.revision;
      deliveryRevision = delivery.revision;
      const owner = untracked(() => this.store.accountId());
      const thread = untracked(() => this.id());
      if (!owner || !thread || announcementTimer !== undefined) return;
      announcementTimer = setTimeout(() => {
        const message = describeChatUpdate(
          count,
          this.threadParticipant()?.displayName,
          announcedDelivery,
        );
        count = 0;
        announcedDelivery = undefined;
        announcementTimer = undefined;
        if (
          message &&
          owner === this.store.accountId() &&
          thread === this.id() &&
          this.doc.hasFocus() &&
          this.doc.visibilityState === 'visible' &&
          !this.hasReadOverlay()
        ) {
          void this.liveAnnouncer.announce(message, 'polite', 1800);
        }
      }, 750);
    });
    effect(() => {
      const supported = this.media()?.inboxFilters === true;
      const requests = this.requestsView();
      const query = (this.debouncedSearch.value() ?? '').trim();
      const unreadOnly = this.unreadView();
      const filter = supported && !requests ? { query, unreadOnly } : {};
      untracked(() => this.store.setInboxFilter(filter));
    });
    effect(() => {
      const match = this.lookupRecipient.hasValue() ? this.lookupRecipient.value() : undefined;
      if (this.recipient() && !this.id() && match?.conversationId) {
        untracked(
          () =>
            void this.router.navigate(['/chats', match.conversationId], {
              replaceUrl: true,
              queryParams: this.inboxParams(),
            }),
        );
      }
    });
    effect(() => {
      const scope = this.threadScope();
      const thread = this.store.activeId();
      const account = this.store.accountId();
      if (!thread || !account) {
        this.unreadSnapshot.set(null);
        return;
      }
      if (scope?.conversation !== thread || scope.account !== account) return;
      const error = this.details.error();
      const code = mutationStatus(error);
      if (code === 401 || code === 403 || code === 404) {
        untracked(() => this.store.invalidateSendPermission(account, thread));
        return;
      }
      const detail = this.details.hasValue() ? this.details.value() : undefined;
      if (detail?.conversationId !== thread) return;
      untracked(() => this.store.adoptDetails(account, detail));
    });
    effect(() => {
      const account = this.store.accountId();
      const thread = this.store.activeId();
      const detail = this.store.activeDetails();
      if (!account || !thread || detail?.conversationId !== thread) return;
      untracked(() => {
        const prior = this.unreadSnapshot();
        if (prior?.thread !== thread || prior.account !== account) {
          this.unreadSnapshot.set({ thread, account, cursor: detail.lastReadSequence ?? null });
        }
      });
    });
    afterRenderEffect(() => {
      const account = this.store.accountId();
      const pane = this.inboxScroll()?.nativeElement;
      const key = this.inboxPositionKey();
      const requests = this.requestsView();
      const loading = requests ? this.store.loadingRequests() : this.store.loadingInbox();
      if (!pane || !account || this.focused()) {
        this.restoredInboxKey = null;
        return;
      }
      const signature = account + ':' + key;
      if (loading || this.restoredInboxKey === signature) return;
      const filter = this.store.inboxFilter();
      if (
        !requests &&
        this.media()?.inboxFilters &&
        ((filter.query ?? '') !== (this.debouncedSearch.value() ?? '').trim() ||
          Boolean(filter.unreadOnly) !== this.unreadView())
      )
        return;
      // Restore only on entry or view changes, not when new messages reorder the inbox.
      this.restoredInboxKey = signature;
      if (!pane.querySelector('.inbox-search:focus-within')) {
        pane.scrollTop = this.store.inboxPosition(key);
      }
      const prior = this.router.lastSuccessfulNavigation()?.previousNavigation?.finalUrl;
      const segments = prior?.root.children['primary']?.segments;
      if (segments?.length === 2 && segments[0]?.path === 'chats') {
        const row = Array.from(pane.querySelectorAll<HTMLElement>('[data-conversation-id]')).find(
          (entry) => entry.dataset['conversationId'] === segments[1]?.path,
        );
        (row ?? pane).focus({ preventScroll: true });
      } else if (
        requests !== (prior?.queryParams['view'] === 'requests') &&
        this.doc.activeElement === this.doc.body
      ) {
        const requestLink = this.host.nativeElement.querySelector<HTMLElement>('.requests-entry');
        (requests ? pane : requestLink ?? pane).focus({ preventScroll: true });
      }
    });
    afterRenderEffect(() => {
      const current = this.id() ?? this.recipient();
      const entries = this.store.messages(),
        el = this.log()?.nativeElement;
      const account = this.store.accountId();
      const incomingRevision = this.store.incomingAnnouncement().revision;
      if (current !== this.previous || account !== this.previousTimelineAccount) {
        this.previous = current;
        this.previousTimelineAccount = account;
        const conversationId = this.id();
        this.restoreDistance = conversationId ? this.store.readingPosition(conversationId) : undefined;
        this.docking = this.restoreDistance === undefined;
        this.priorTimeline = [];
        this.animatedIncomingRevision = incomingRevision;
        this.fadingTombstones.set(new Set());
        this.enteringMessages.set(new Set());
        this.selectedMessageActions.set(null);
        this.anchor = null;
        this.olderTrigger = null;
        this.unseen.set(false);
        this.heading()?.nativeElement.focus({ preventScroll: true });
      }
      const firstMessageComposer = this.startComposer();
      // Wait until the recipient lookup has ruled out an existing chat.
      // Don’t interrupt touch users with a keyboard or take focus from another control.
      if (
        firstMessageComposer &&
        this.doc.defaultView?.matchMedia?.('(pointer: fine)').matches &&
        this.doc.activeElement === this.heading()?.nativeElement
      ) {
        firstMessageComposer.focus();
      }
      this.markReviewedRequest();
      const around = this.replyContext();
      if (!el || !this.id()) return;
      if (around || this.pendingFocusReturn) {
        // Returning from an older quote should not replay arrivals from that detour.
        this.priorTimeline = entries;
        this.animatedIncomingRevision = incomingRevision;
      }
      if (this.focusReplyTarget) {
        const target = Array.from(el.querySelectorAll<HTMLElement>('[data-message-id]')).find(
          (row) => row.dataset['messageId'] === this.focusReplyTarget,
        );
        this.focusReplyTarget = null;
        if (target) {
          this.docking = false;
          target.scrollIntoView({ block: 'center', behavior: 'instant' });
          target.focus({ preventScroll: true });
        }
        return;
      }
      if (around) return;
      if (this.pendingFocusReturn) {
        const { key, docking, scrollTop } = this.pendingFocusReturn;
        this.pendingFocusReturn = null;
        this.docking = docking;
        el.scrollTop = scrollTop;
        const source = Array.from(el.querySelectorAll<HTMLButtonElement>('[data-quote-key]')).find(
          (button) => button.dataset['quoteKey'] === key,
        );
        (source ?? el).focus({ preventScroll: true });
        return;
      }
      if (this.restoreDistance !== undefined && !this.store.loadingHistory() && entries.length) {
        el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight - this.restoreDistance);
        this.restoreDistance = undefined;
      }
      if (!this.store.loadingOlder()) {
        if (this.anchor) {
          const { element, top } = this.anchor;
          if (el.contains(element)) el.scrollTop += element.getBoundingClientRect().top - top;
          this.anchor = null;
        }
        const trigger = this.olderTrigger;
        if (trigger) {
          this.olderTrigger = null;
          if (!trigger.isConnected && this.doc.activeElement === this.doc.body) {
            el.focus({ preventScroll: true });
          }
        }
      }
      if (entries !== this.priorTimeline) {
        const previous = this.priorTimeline;
        const newLiveMessage = incomingRevision !== this.animatedIncomingRevision;
        this.animatedIncomingRevision = incomingRevision;
        this.priorTimeline = entries;
        const previousByKey = new Map(previous.map((item) => [item.key, item]));
        const newest = entries.at(-1);
        const reduceMotion =
          this.doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
        if (this.docking && !reduceMotion) {
          let through = 0;
          for (const item of previous) through = Math.max(through, item.sequence ?? 0);
          const arrivals = entries.filter(
            (item) =>
              !previousByKey.has(item.key) &&
              !item.deletedAt &&
              !item.locallyDeleted &&
              (item.delivery === 'pending' ||
                item.delivery === 'uploading' ||
                (newLiveMessage && item.senderId !== account && (item.sequence ?? 0) > through)),
          );
          if (arrivals.length) {
            this.enteringMessages.update(
              (current) =>
                new Set(
                  [...current, ...arrivals.map(({ key }) => key)].slice(-MAX_MESSAGE_ENTRANCES),
                ),
            );
          }
        } else if (
          !this.docking &&
          previous.length &&
          newest &&
          !newest.deletedAt &&
          !newest.locallyDeleted &&
          !previousByKey.has(newest.key)
        ) {
          this.unseen.set(true);
        }
        if (previous.length) {
          const deleted = entries.filter((item) => {
            const old = previousByKey.get(item.key);
            return (
              (item.deletedAt || item.locallyDeleted) &&
              old &&
              !old.deletedAt &&
              !old.locallyDeleted
            );
          });
          if (deleted.length) {
            if (!reduceMotion) this.fadingTombstones.set(new Set(deleted.map(({ key }) => key)));
            const peerDeleted = deleted.filter(
              (item) => !item.locallyDeleted && item.senderId !== this.store.accountId(),
            ).length;
            if (
              peerDeleted &&
              this.doc.hasFocus() &&
              this.doc.visibilityState === 'visible' &&
              !this.hasReadOverlay()
            ) {
              void this.liveAnnouncer.announce(
                peerDeleted === 1 ? 'Message deleted' : `${peerDeleted} messages deleted`,
                'polite',
                1800,
              );
            }
          }
        }
      }
      if (this.docking) this.bottom(el);
      if (!this.store.loadingHistory()) this.markVisible(el);
    });
  }

  private bindRealtimeUpdates(): void {
    // On route entry only, recover revisions missed while the route was absent.
    effect(() => {
      if (this.store.accountId()) untracked(() => this.store.resumeInbox(this.stream.messagingRefresh()));
    });
    this.destroyRef.onDestroy(this.stream.onRevision(event => {
      if (this.store.applyRevision(event, this.stream.messagingRefresh()))
        this.scheduleDetailsRefresh();
    }));

    this.bindThreadWatch();
  }

  private bindThreadWatch(): void {
    // Register once per recovered history window and socket connection.
    let watchRequested = false;
    effect((onCleanup) => {
      const scope = this.activeThreadScope();
      const seed = this.store.watchAfter();
      this.store.clearWatch();
      if (!this.stream.streamHealthy()) {
        watchRequested = false;
        return;
      }
      if (!scope || seed === null) {
        if (!watchRequested) return;
        watchRequested = false;
        this.stream.command<void>({ operation: 'UNWATCH' });
        return;
      }
      watchRequested = true;
      const controller = new AbortController();
      const historyRevision = untracked(this.stream.messagingHistoryRevision);
      this.stream.command<MessageUpdates>(
        {
          operation: 'WATCH',
          conversationId: scope.conversation,
          afterSequence: seed.afterSequence,
        },
        (result) => {
          if (
            !result.ok ||
            controller.signal.aborted ||
            historyRevision !== this.stream.messagingHistoryRevision()
          ) {
            return;
          }
          this.acceptWatchUpdates(scope, result.value);
        },
        controller.signal,
      );
      onCleanup(() => {
        controller.abort();
        this.store.setWatchReady(scope.account, scope.conversation, false);
      });
    });
    this.destroyRef.onDestroy(() => {
      this.store.selectReplyContext(null);
      this.store.open(null);
      this.store.clearWatch();
      if (watchRequested && this.stream.streamHealthy())
        this.stream.command<void>({ operation: 'UNWATCH' });
    });
  }

  private acceptWatchUpdates(
    scope: { readonly account: string; readonly conversation: string },
    updates: MessageUpdates,
  ): void {
    if (this.store.applyLiveUpdates(scope.account, scope.conversation, updates, false)) {
      this.store.setWatchReady(scope.account, scope.conversation, true);
    } else if (updates?.hasMore && this.store.activeId() === scope.conversation) {
      this.store.onSync({ revalidateHistory: true, includeRequests: false });
    }
  }

  readonly recipientPicker = createRecipientSearch();
  private readonly recipientPickerTemplate = viewChild.required<TemplateRef<unknown>>('recipientPickerContent');
  private recipientPickerClose?: (person?: PickerRecipient) => void;

  chooseRecipient(): void {
    const account = this.store.accountId();
    if (!account || this.recipientPickerClose) return;
    const recent = this.store.recentInbox()
      .filter((row) => row.status !== 'RESTRICTED')
      .map((row) => row.participant);
    this.recipientPicker.open(account, recent);
    const template = this.recipientPickerTemplate();
    let close: (person?: PickerRecipient) => void;
    let dismissed;
    if (this.breakpoints.isMatched('(max-width: 47.99rem)')) {
      const ref = this.bottomSheet.open<unknown, unknown, PickerRecipient>(template, {
        ...PEOPLE_PICKER_SHEET, ariaLabel: 'New message',
      });
      close = (person) => ref.dismiss(person);
      dismissed = ref.afterDismissed();
    } else {
      const ref = this.dialog.open<unknown, unknown, PickerRecipient>(template, {
        width: 'min(460px, 92vw)', maxWidth: '92vw', maxHeight: '82dvh',
        ariaLabel: 'New message', autoFocus: 'input[type="search"]',
      });
      close = (person) => ref.close(person);
      dismissed = ref.afterClosed();
    }
    let closing = false;
    const dismiss = (person?: PickerRecipient) => {
      if (closing) return;
      closing = true;
      close(person);
    };
    this.recipientPickerClose = dismiss;
    void firstValueFrom(dismissed, { defaultValue: undefined }).then((person) => {
      if (this.recipientPickerClose !== dismiss) return;
      this.recipientPickerClose = undefined;
      this.recipientPicker.close();
      if (person && !this.destroyRef.destroyed && account === this.store.accountId()) {
        this.openRecipientConversation(person);
      }
    });
  }

  closeRecipientPicker(): void {
    this.recipientPicker.close();
    this.recipientPickerClose?.();
  }

  selectRecipient(person: PickerRecipient): void {
    if (this.recipientPicker.canSelect(person)) this.recipientPickerClose?.(person);
  }

  private openRecipientConversation(person: PickerRecipient): void {
    const existing = this.inboxByParticipant().get(person.id);
    if (existing && existing.status !== 'RESTRICTED') {
      void this.router.navigate(['/chats', existing.conversationId], {
        queryParams: this.inboxParams(),
      });
      return;
    }
    const { id, displayName, avatarUrl } = person;
    void this.router.navigate(['/chats'], {
      queryParams: { ...this.inboxParams(), recipientId: id },
      info: { chatRecipient: { id, displayName, avatarUrl } },
    });
  }

  requestName(id: string): string {
    return (
      this.requesterProfiles().get(id)?.displayName ??
      this.inboxByParticipant().get(id)?.participant.displayName ??
      'Message request'
    );
  }
  onInboxScroll(pane: HTMLElement): void {
    if (this.focused()) return;
    const key = this.inboxPositionKey();
    if (this.restoredInboxKey !== this.store.accountId() + ':' + key) return;
    this.store.rememberInboxPosition(key, Math.max(0, pane.scrollTop));
  }

  onScroll(el: HTMLElement): void {
    this.cancelMessageHold();
    if (this.replyContext()) return;
    if (this.store.loadingOlder()) this.anchor = this.readingAnchor(el);
    const distance = el.scrollHeight - el.clientHeight - el.scrollTop;
    this.docking = distance <= 64;
    const id = this.id();
    if (id && !this.store.loadingHistory() && this.restoreDistance === undefined) {
      this.store.rememberReadingPosition(id, distance);
    }
    if (this.docking) this.unseen.set(false);
    this.markVisible(el);
  }
  finishMessageMotion(event: AnimationEvent): void {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const key = target.closest<HTMLElement>('.message')?.dataset['motionKey'];
    if (!key) return;
    const markers = target.classList.contains('message-content')
      ? this.enteringMessages
      : target.classList.contains('message-tombstone')
        ? this.fadingTombstones
        : null;
    markers?.update((keys) => {
      if (!keys.has(key)) return keys;
      const updated = new Set(keys);
      updated.delete(key);
      return updated;
    });
  }

  private readingAnchor(el: HTMLElement): { element: HTMLElement; top: number } | null {
    const top = el.getBoundingClientRect().top;
    for (const row of el.querySelectorAll<HTMLElement>('[data-sequence]:not([hidden])')) {
      const rect = row.getBoundingClientRect();
      if (rect.bottom > top) return { element: row, top: rect.top };
    }
    return null;
  }

  older(el: HTMLElement, event: MouseEvent): void {
    if (this.store.loadingOlder()) return;
    this.anchor = this.readingAnchor(el);
    const trigger = event.currentTarget;
    this.olderTrigger =
      trigger instanceof HTMLButtonElement && this.doc.activeElement === trigger ? trigger : null;
    this.docking = false;
    this.store.loadOlder();
  }
  jump(el: HTMLElement): void {
    this.docking = true;
    this.bottom(el);
    el.focus({ preventScroll: true });
    this.onScroll(el);
  }
  private bottom(el: HTMLElement): void {
    el.scrollTop = el.scrollHeight;
  }
  onWindowFocus(): void {
    if (!this.stream.streamHealthy()) this.scheduleDetailsRefresh();
    this.recheckRead();
  }

  private scheduleDetailsRefresh(): void {
    if (
      !this.supportBrowser ||
      !this.id() ||
      this.offline() ||
      this.detailsRefreshTimer !== undefined
    )
      return;
    // The stream only exposes an opaque sequence. Revalidate either permission state,
    // but collapse bursts of messages/read events instead of issuing a lookup per event.
    this.detailsRefreshTimer = setTimeout(
      () => {
        this.detailsRefreshTimer = undefined;
        this.lastDetailsRefresh = Date.now();
        this.refreshDetails();
      },
      Math.max(1000, 10_000 - (Date.now() - this.lastDetailsRefresh)),
    );
  }

  recheckRead(): void {
    this.markReviewedRequest();
    const el = this.log()?.nativeElement;
    if (el) this.markVisible(el);
  }

  private markReviewedRequest(): void {
    const panel = this.reviewingRequest()?.nativeElement;
    const account = this.store.accountId();
    const request = this.incoming();
    if (!panel || !account || !request) {
      this.lastReviewedRequest = '';
      return;
    }
    const key = account + ':' + request.conversationId;
    if (
      !this.supportBrowser ||
      request.seenAt ||
      this.lastReviewedRequest === key ||
      this.offline() ||
      !this.doc.hasFocus() ||
      this.doc.visibilityState !== 'visible' ||
      this.hasReadOverlay() ||
      this.store.activeId() !== request.conversationId
    )
      return;
    const rect = panel.getBoundingClientRect();
    if (rect.height === 0 || rect.bottom <= 0 || rect.top >= this.doc.documentElement.clientHeight)
      return;
    this.lastReviewedRequest = key;
    void this.store.markRequestSeen(request.conversationId);
  }

  private hasReadOverlay(): boolean {
    return (
      this.overlay
        .getContainerElement()
        .querySelector(
          '.cdk-overlay-backdrop-showing, [role="menu"], [role="dialog"], [role="alertdialog"]',
        ) !== null
    );
  }

  private markVisible(el: HTMLElement): void {
    if (
      this.replyContext() ||
      !this.supportBrowser ||
      !this.doc.hasFocus() ||
      this.doc.visibilityState !== 'visible' ||
      this.hasReadOverlay() ||
      this.offline() ||
      this.store.loadingHistory() ||
      this.capabilityResource.isLoading() ||
      this.id() !== this.store.activeId() ||
      this.store.activeStatus() !== 'ACTIVE'
    )
      return;
    if (this.media()?.conversationLookup && !this.store.activeDetails()) return;

    const region = el.getBoundingClientRect();
    const viewport = this.doc.defaultView?.visualViewport;
    const top = Math.max(region.top, viewport?.offsetTop ?? 0);
    const bottom = Math.min(
      region.bottom,
      viewport ? viewport.offsetTop + viewport.height : this.doc.documentElement.clientHeight,
    );
    if (bottom <= top) return;
    const rows = el.querySelectorAll<HTMLElement>('[data-sequence]:not(.mine):not([hidden])');
    // Rows are in visual block order. Find the last one whose end is exposed,
    // without reading every newer row's geometry when someone is far up the thread.
    let low = 0;
    let high = rows.length;
    let visible: HTMLElement | undefined;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      const row = rows.item(mid);
      const end = row.getBoundingClientRect().bottom;
      if (end > bottom + 1) high = mid;
      else {
        if (end > top) visible = row;
        low = mid + 1;
      }
    }
    const sequence = Number(visible?.dataset['sequence']);
    if (Number.isSafeInteger(sequence) && sequence > 0) void this.store.markRead(sequence);
  }

  readonly swipedConversation = signal<string | null>(null);
  readonly deletingConversation = signal(false);

  setConversationSwipe(id: string, open: boolean): void {
    this.swipedConversation.update(current => open ? id : current === id ? null : current);
  }

  closeConversationSwipe(event: PointerEvent): void {
    const id = this.swipedConversation();
    if (id && event.target instanceof Element &&
        event.target.closest<HTMLElement>('[data-swipe-conversation]')?.dataset['swipeConversation'] !== id) {
      this.swipedConversation.set(null);
    }
  }

  async confirmConversationDeletion(id: string, template: TemplateRef<unknown>): Promise<void> {
    const account = this.store.accountId();
    const origin = this.doc.activeElement;
    if (!id || !account || this.deletingConversation() || this.offline() || !this.media()?.conversationDelete) return;
    this.deletingConversation.set(true);
    try {
      const confirmed = await firstValueFrom(
        this.dialog.open<unknown, unknown, boolean>(template, {
          autoFocus: '.delete-conversation-cancel',
          ariaDescribedBy: 'delete-conversation-description',
        }).afterClosed().pipe(takeUntilDestroyed(this.destroyRef)),
        { defaultValue: false },
      );
      if (!confirmed || this.offline() || this.store.accountId() !== account) {
        this.deletingConversation.set(false);
        return;
      }
      this.setConversationSwipe(id, false);
      this.store.deleteConversation(id, (deleted) => {
        if (this.destroyRef.destroyed || this.store.accountId() !== account) return;
        this.deletingConversation.set(false);
        if (!deleted) return;
        if (this.id() === id) {
          void this.router.navigate(['/chats'], { queryParams: this.inboxParams(), replaceUrl: true });
        }
        afterNextRender(() => {
          const active = this.doc.activeElement;
          if (!active || active === this.doc.body || active === origin) {
            this.inboxScroll()?.nativeElement.focus({ preventScroll: true });
          }
        }, { injector: this.renderInjector });
        void this.liveAnnouncer.announce('Conversation deleted for you.', 'polite', 1800);
      });
    } catch {
      if (!this.destroyRef.destroyed) this.deletingConversation.set(false);
    }
  }

  async changeMute(template: TemplateRef<unknown>, unmute = false): Promise<void> {
    const scope = { account: this.store.accountId(), id: this.id() };
    if (!scope.account || !scope.id || !this.canMute() || this.savingMute() || this.offline())
      return;
    const current = () =>
      !this.destroyRef.destroyed &&
      this.store.accountId() === scope.account &&
      this.id() === scope.id &&
      this.canMute();
    this.muteChoice.set('EIGHT_HOURS');
    this.savingMute.set(true);
    try {
      const duration = unmute
        ? 'OFF'
        : await firstValueFrom(
            this.dialog.open<unknown, unknown, ConversationMuteDuration>(template).afterClosed(),
          );
      if (!duration || !current() || this.offline()) {
        if (!this.destroyRef.destroyed) this.savingMute.set(false);
        return;
      }
      this.store.setMute(duration, (saved) => {
        if (!this.destroyRef.destroyed) this.savingMute.set(false);
        if (current()) this.reportNotice.set(saved
          ? unmute ? 'Conversation unmuted.' : 'Conversation muted.'
          : 'Couldn’t update conversation notifications. Try again.');
      });
      return;
    } catch {
      if (current()) this.reportNotice.set('Couldn’t update conversation notifications. Try again.');
    }
    if (!this.destroyRef.destroyed) this.savingMute.set(false);
  }
  updateConnectivity(): void {
    this.offline.set(this.doc.defaultView?.navigator.onLine === false);
    if (!this.offline() && !this.stream.streamHealthy()) this.store.refresh();
  }
  setStartDraft(value: string): void {
    const recipient = this.recipient();
    if (recipient) this.store.setRecipientDraft(recipient, value);
  }

  dismissStarters(): void {
    const key = this.starterKey();
    if (key) this.storage.setString('local', key, '1');
    this.startersDismissed.set(true);
    this.startComposer()?.focus();
  }

  useStarter(): void {
    if (!this.showStarters()) return;
    this.setStartDraft(this.conversationStarter());
    this.startComposer()?.focus();
  }

  private readonly startComposer = viewChild<MessageComposer>('startComposer');

  private followOutgoingMessage(): void {
    this.backToLatest(false);
    this.docking = true;
    this.unseen.set(false);
  }

  send(text: string): void {
    if (this.offline() || !this.canSend() || !text) return;
    this.followOutgoingMessage();
    void this.store.send(text);
  }
  sendGif(gif: GifItem, composer: MessageComposer): void {
    if (!this.canSend() || this.offline() || !this.media()?.gif || !gif.providerId) return;
    const queued = this.store.enqueueGif(gif.providerId, {
      providerId: gif.providerId,
      url: gif.stillUrl || gif.previewUrl,
      previewUrl: gif.previewUrl,
      stillUrl: gif.stillUrl,
      altText: gif.title,
      ...gifRenditionSize(gif.previewUrl, gif.stillUrl || gif.previewUrl, gif.width, gif.height),
      previewWidth: gif.width,
      previewHeight: gif.height,
    });
    if (!queued) return;
    composer.clearSelectedGif();
    this.followOutgoingMessage();
  }

  sendVoice(draft: VoiceDraft, composer: MessageComposer): void {
    const limits = this.voiceLimits();
    if (!this.canSend() || !limits || this.roomMicInUse()) return;
    if (this.offline()) {
      this.store.actionError.set('You’re offline. Your voice note is ready to retry.');
      return;
    }
    if (draft.recording.size > limits.bytes || draft.durationMs > limits.duration) {
      this.store.actionError.set('This voice note exceeds the available size or duration limit.');
      return;
    }
    if (!this.store.enqueueVoice(draft, limits.waveform)) return;
    composer.finishVoice();
    this.followOutgoingMessage();
  }

  changeGifDraft(scope: string, draft: GifItem | null): void {
    if (scope && this.composerScope() === scope) this.store.setGifDraft(draft);
  }

  changeVoiceDraft(scope: string, draft: VoiceDraft | null): void {
    if (scope && this.composerScope() === scope) this.store.setVoiceDraft(draft);
  }

  canRetryOutgoing(item: { kind?: string }): boolean {
    return (
      this.canSend() &&
      !this.offline() &&
      (item.kind !== 'GIF' || this.media()?.gif === true) &&
      (item.kind !== 'VOICE' || !!this.voiceLimits())
    );
  }

  retryOutgoing(item: { kind?: string; clientMessageId: string }): void {
    if (this.canRetryOutgoing(item)) void this.store.retry(item.clientMessageId);
  }

  start(text: string): void {
    const recipient = this.recipient(),
      account = this.store.accountId();
    if (
      this.offline() ||
      !recipient ||
      !text ||
      this.store.starting() ||
      this.recipientLookup() !== 'new' ||
      !account ||
      account !== this.availability.accountId()
    )
      return;
    const original = this.draftStart();
    this.store.start(recipient, text, (result) => {
      if (!result || this.destroyRef.destroyed || account !== this.store.accountId()) return;
      if (original === this.store.getRecipientDraft(recipient)) this.store.setRecipientDraft(recipient, '');
      if (this.recipient() === recipient) {
        void this.router.navigate(['/chats', result.conversationId], { queryParams: this.inboxParams() });
      }
    });
  }
  selectInboxView(view: InboxView): void {
    if (view === this.inboxView() && !this.focused()) return;
    void this.router.navigate(['/chats'], {
      queryParams: view === 'all' ? {} : { view },
    });
  }

  readonly checkingPermission = computed(
    () => this.capabilityResource.isLoading() || this.details.isLoading() ||
      (this.availability.readSnapshots() && this.store.loadingHistory() && !this.store.activeDetails()),
  );

  retryConversation(): void {
    this.capabilityResource.reload();
    this.refreshDetails();
    void this.store.refresh();
  }

  retryRecipientLookup(): void {
    this.lookupRecipient.reload();
  }

  canReplyTo(message: ChatItem): boolean {
    return (
      this.media()?.privateReplies === true &&
      !this.editMessage() &&
      this.canSend() &&
      message.id !== null &&
      message.delivery === 'sent' &&
      !message.deletedAt &&
      !message.locallyDeleted &&
      this.id() === message.conversationId
    );
  }

  beginReply(message: ChatItem): void {
    if (!this.selectReply(message)) return;
    this.focusTextComposer(() => this.store.replyDraft()?.messageId === message.id);
  }

  private selectReply(message: ChatItem): boolean {
    if (!this.canReplyTo(message) || !this.store.selectReply(message)) return false;
    void this.liveAnnouncer.announce('Reply selected', 'polite', 1800);
    return true;
  }

  private quotePreview(reply: ChatReply): { sender: string; text: string; available: boolean } {
    const deleted = this.deletedOriginals().has(reply.messageId);
    const sender = !reply.available || !reply.senderId
      ? 'Earlier message'
      : reply.senderId === this.store.accountId()
        ? 'You'
        : this.threadParticipant()?.displayName || 'Other participant';
    return {
      sender,
      text: deleted ? 'Original message deleted' : this.replyText(reply),
      available: reply.available && !deleted,
    };
  }

  revealMessageActions(event: MouseEvent, key: string): void {
    if (
      !(event.target instanceof Element) ||
      event.target.closest('button, a, input, textarea, audio, video, [contenteditable]') ||
      this.doc.getSelection()?.isCollapsed === false
    )
      return;
    this.selectedMessageActions.set(key);
  }

  private replyText(reply: ChatReply): string {
    if (!reply.available) return 'Original message unavailable';
    if (reply.kind === 'GIF') return 'GIF';
    if (reply.kind === 'VOICE') return 'Voice message';
    return reply.text?.trim() || 'Message';
  }

  goToReply(reply: ChatReply, sourceKey: string): void {
    if (!reply.available || this.replyJump() || !this.activeThreadScope()) return;
    this.reportNotice.set('');
    const pane = this.log()?.nativeElement;
    const found = Array.from(pane?.querySelectorAll<HTMLElement>('[data-message-id]') ?? []).find(
      (row) => row.dataset['messageId'] === reply.messageId,
    );
    if (
      found &&
      this.renderedMessages().some(
        (row) => row.id === reply.messageId && !row.deletedAt && !row.locallyDeleted,
      )
    ) {
      this.docking = false;
      found.scrollIntoView({ block: 'center', behavior: 'instant' });
      found.focus({ preventScroll: true });
      return;
    }
    this.enteringMessages.set(new Set());
    this.fadingTombstones.set(new Set());
    this.replyJump.set({ messageId: reply.messageId, sourceKey });
    this.store.selectReplyContext(reply.messageId);
  }

  private finishReplyJump(jump: ReplyJump, messages: ChatItem[] | undefined, error: unknown): void {
    this.replyJump.set(undefined);
    this.store.selectReplyContext(null);
    if (!messages?.length) {
      const unavailable =
        !error ||
        (typeof error === 'object' &&
          'status' in error &&
          [403, 404].includes(Number(error.status)));
      this.reportNotice.set(
        unavailable
          ? 'Original message unavailable.'
          : 'Couldn’t load the original message. Try again.',
      );
      return;
    }
    const returnTo = this.replyContext()?.returnTo ?? {
      key: jump.sourceKey,
      scrollTop: this.log()?.nativeElement.scrollTop ?? 0,
      docking: this.docking,
    };
    this.focusReplyTarget = jump.messageId;
    this.replyContext.set({ messages, returnTo });
  }

  backToLatest(restoreFocus = true): void {
    this.replyJump.set(undefined);
    this.store.selectReplyContext(null);
    const context = this.replyContext();
    if (!context) return;
    this.pendingFocusReturn = restoreFocus ? context.returnTo : null;
    this.replyContext.set(null);
  }

  readonly reactionOptions = CHAT_REACTION_OPTIONS;

  canReactTo(msg: ChatItem): boolean {
    return (
      this.media()?.messageReactions === true &&
      this.store.activeStatus() === 'ACTIVE' &&
      this.id() === this.store.activeId() &&
      !!msg.id &&
      !msg.deletedAt &&
      !msg.locallyDeleted &&
      msg.delivery === 'sent' &&
      this.store.canReactToMessage(msg.id)
    );
  }

  reactionLabel(emoji: ChatReactionEmoji): string {
    return CHAT_REACTION_OPTIONS.find((option) => option.emoji === emoji)?.label ?? 'Reaction';
  }

  selectedReaction(msg: ChatItem): ChatReactionEmoji | undefined {
    return msg.reactions?.find((reaction) => reaction.reactedByMe)?.emoji;
  }

  reactTo(msg: ChatItem, emoji: ChatReactionEmoji): void {
    if (msg.id && this.canReactTo(msg) && !this.offline())
      void this.store.toggleReaction(msg.id, emoji);
  }

  canActOnMessage(msg: ChatItem): boolean {
    return (
      !msg.deletedAt &&
      !msg.locallyDeleted &&
      !!(
        this.canOfferMutation(msg) ||
        this.canReplyTo(msg) ||
        this.canReactTo(msg) ||
        msg.text ||
        (msg.senderId !== this.store.accountId() && msg.delivery === 'sent' && msg.id)
      )
    );
  }

  onConversationVisibilityChange(): void {
    this.pageVisible.set(this.doc.visibilityState === 'visible');
    this.cancelMessageHold();
    this.recheckRead();
  }

  private restoreMessageActionsFocus(): void {
    const trigger = this.conversationMenuTrigger();
    if (trigger) trigger.focus('keyboard', { preventScroll: true });
    else this.heading()?.nativeElement.focus({ preventScroll: true });
  }

  handleMessageActionKey(event: KeyboardEvent): void {
    if (!this.hasMessageActions() || event.defaultPrevented) return;
    if (
      !((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu') ||
      this.doc.getSelection()?.isCollapsed === false ||
      !(event.target instanceof Element) ||
      event.target.closest('input, textarea, [contenteditable]')
    )
      return;
    const button = event.target
      .closest('.message')
      ?.querySelector<HTMLButtonElement>('.media-actions');
    if (!button) return;
    event.preventDefault();
    button.focus({ preventScroll: true });
    button.click();
  }

  navigateReactionStrip(event: KeyboardEvent): void {
    if (
      (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') ||
      !(event.currentTarget instanceof HTMLElement)
    )
      return;
    const strip = event.currentTarget;
    const choices = Array.from(strip.querySelectorAll<HTMLButtonElement>('button:not([disabled])'));
    const index = choices.findIndex((choice) => choice === this.doc.activeElement);
    if (index < 0 || !choices.length) return;
    const rtl = this.doc.defaultView?.getComputedStyle(strip).direction === 'rtl';
    const offset = (event.key === 'ArrowRight' ? 1 : -1) * (rtl ? -1 : 1);
    event.preventDefault();
    event.stopPropagation();
    choices[(index + offset + choices.length) % choices.length]?.focus();
  }

  private canReportMessage(message: ChatItem): boolean {
    return (
      !this.offline() &&
      message.senderId !== this.store.accountId() &&
      message.delivery === 'sent' &&
      !!message.id &&
      !message.deletedAt &&
      !message.locallyDeleted
    );
  }

  invitationLanguage(code: string): string {
    return displayLanguageName(code);
  }

  async sendRoomInvitation(): Promise<void> {
    const scope = this.roomInvitationScope();
    const previous = this.roomInvitationState();
    if (!scope || this.offline() ||
        (previous !== 'idle' && previous !== 'failed' && previous !== 'unknown')) return;
    const { room, participant, conversation, persistent } = scope;
    const persistentConversation = persistent ? conversation : null;
    const id = persistentConversation ? this.roomInvitation().id ?? globalThis.crypto.randomUUID() : null;
    this.roomInvitation.set({ state: 'sending', id });
    const isCurrent = () => !this.destroyRef.destroyed &&
      this.roomInvitationScope() === scope && this.roomInvitationState() !== 'sent';
    try {
      await firstValueFrom((persistentConversation && id
        ? this.voiceRoomApi.inviteToChat(room, participant, persistentConversation, id)
        : this.voiceRoomApi.inviteToRoom(room, participant)
      ).pipe(takeUntilDestroyed(this.destroyRef)), { defaultValue: undefined });
      if (!isCurrent()) return;
      this.roomInvitation.set({ state: 'sent', id });
      if (persistentConversation) this.reconcileRoomInvitation(persistentConversation);
    } catch (error) {
      if (!isCurrent()) return;
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      const refusal = status >= 400 && status < 500 && status !== 408;
      const state = status === 403 ? 'unavailable'
        : refusal && !(persistent && previous === 'unknown') ? 'failed' : 'unknown';
      this.roomInvitation.set({ state, id });
      if (state === 'unknown' && persistentConversation) this.reconcileRoomInvitation(persistentConversation);
    }
  }

  private reconcileRoomInvitation(conversationId: string): void {
    if (conversationId !== this.store.activeId() || conversationId !== this.id()) return;
    // The existing WATCH / revision stream already delivers committed messages for both members.
    if (this.store.watchedConversationId() !== conversationId || !this.stream.streamHealthy()) {
      this.store.onSync({ includeRequests: false, deltaConversationId: conversationId });
    }
  }

  async actOnInvitedRoom(roomId: string): Promise<void> {
    const scope = this.storeThreadScope();
    if (!scope || this.invitationNavigation()?.pending || !this.invitationRoomIds().includes(roomId)) return;
    const status = this.invitationStatuses().get(roomId);
    const returning = this.app.activeRoomId() === roomId;
    if (!returning && this.offline()) return;
    if (!returning && status !== 'available') {
      if (!status || status === 'unknown') {
        this.invitationCheck.update((previous) => ({ roomId, attempt: (previous?.attempt ?? 0) + 1 }));
      }
      return;
    }

    const pending = { roomId, pending: true };
    this.invitationNavigation.set(pending);
    try {
      if (await this.router.navigate(['/room', roomId], {
        state: { roomInviteConversationId: scope.conversation },
      })) {
        if (!this.destroyRef.destroyed && this.invitationNavigation() === pending) this.invitationNavigation.set(null);
        return;
      }
    } catch {
      // A failed route load should leave the invitation usable, without losing the conversation.
    }
    if (!this.destroyRef.destroyed && this.invitationNavigation() === pending) {
      this.invitationNavigation.set({ roomId, pending: false });
    }
  }

  private canSaveVocabulary(message: ChatItem): boolean {
    return !!this.store.accountId() && this.id() === this.store.activeId() &&
      message.conversationId === this.id() && message.delivery === 'sent' && !!message.id &&
      (message.kind == null || message.kind === 'TEXT') && !message.invitation && !!message.text?.trim() &&
      !message.deletedAt && !message.locallyDeleted;
  }

  private canSuggestCorrection(message: ChatItem): boolean {
    return this.canSaveVocabulary(message) && !message.correction && !this.offline() &&
      message.senderId !== this.store.accountId() && this.canReplyTo(message);
  }

  actionModel(message: ChatItem): MessageActionModel {
    const actions: MessageStandardAction[] = [];
    if (this.canReplyTo(message)) actions.push('reply');
    if (message.text) actions.push('copy');
    const showEdit = this.canOfferEdit(message);
    if (showEdit) actions.push('edit');
    if (this.canSuggestCorrection(message)) actions.push('correct');
    if (this.canSaveVocabulary(message)) actions.push('save');
    const showDelete = this.canOfferMutation(message);
    const deletion = showDelete ? this.messageActionsFor(message) : null;
    if (showDelete) actions.push('delete');
    if (this.canReportMessage(message)) actions.push('report');
    return {
      reactions: this.canReactTo(message) && !this.offline() ? this.reactionOptions : [],
      selectedReaction: this.selectedReaction(message) ?? null,
      actions,
      loading: this.messageActionsLoading(message),
      editDisabled: showEdit && !deletion?.canEdit,
      deleteForMeOnly: message.senderId !== this.store.accountId() ||
        (deletion?.canDeleteForMe === true && deletion.canDeleteForEveryone === false),
      reconnectToDelete: showDelete && (!this.stream.streamHealthy() || this.offline()) &&
        (deletion == null || deletion.canDeleteForMe || deletion.canDeleteForEveryone),
      deleteDisabled: showDelete && (
        !this.canRetryMessageDeletion() || !(deletion?.canDeleteForMe || deletion?.canDeleteForEveryone)
      ),
    };
  }

  private scopeForMessage(message: ChatItem): () => boolean {
    const account = this.store.accountId();
    const conversation = this.id();
    return () =>
      !!account &&
      conversation === message.conversationId &&
      account === this.store.accountId() &&
      conversation === this.id() &&
      !this.destroyRef.destroyed &&
      this.hasMessageActions();
  }

  private selectMutationTarget(message: ChatItem): void {
    const account = this.store.accountId();
    this.mutationTarget.set(
      account && message.id && this.canOfferMutation(message)
        ? { account, conversation: message.conversationId, message: message.id }
        : null,
    );
  }

  private dismissMessageActions(): void {
    const opened = this.openedActions;
    if (opened?.kind === 'menu') opened.trigger.closeMenu();
    if (opened?.kind === 'sheet') opened.ref.dismiss();
  }

  setOpenedMessageMenu(message: ChatItem, trigger: MatMenuTrigger): void {
    this.openedActions = { kind: 'menu', key: message.key, trigger };
    this.selectMutationTarget(message);
  }

  openMessageActionSheet(event: MouseEvent, message: ChatItem): void {
    if (
      !this.useMessageActionSheet() ||
      this.openedActions ||
      this.hasReadOverlay() ||
      !this.canActOnMessage(message)
    )
      return;
    const valid = this.scopeForMessage(message);
    if (!valid()) return;
    this.selectedMessageActions.set(message.key);
    const origin = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    origin?.focus({ preventScroll: true });
    this.selectMutationTarget(message);
    const currentMessage = () => this.messageByKey().get(message.key);
    const model = computed(() => {
      const current = currentMessage();
      return current && valid() && this.canActOnMessage(current)
        ? this.actionModel(current)
        : { reactions: [], selectedReaction: null, actions: [] };
    });
    const ref = this.bottomSheet.open<
      MessageActionsSheet,
      MessageActionsSheetData,
      MessageActionChoice
    >(MessageActionsSheet, {
      ariaLabel: 'Message actions',
      restoreFocus: false,
      data: {
        model,
        copy: () => {
          const current = currentMessage();
          if (valid() && current?.text && !current.deletedAt && !current.locallyDeleted) {
            void this.copyMessage(current.text);
          }
        },
      },
    });
    const opened: OpenMessageActions = { kind: 'sheet', key: message.key, ref };
    this.openedActions = opened;
    void firstValueFrom(ref.afterDismissed()).then((choice) => {
      if (this.openedActions !== opened) return;
      this.openedActions = undefined;
      this.selectedMessageActions.set(null);
      this.heldGifFrame = null;
      const current = currentMessage();
      if (valid()) {
        if (!this.doc.activeElement || this.doc.activeElement === this.doc.body) {
          if (origin?.isConnected) origin.focus({ preventScroll: true });
          else if (!this.focusMessageAction(message.id)) this.restoreMessageActionsFocus();
        }
        if (choice && current && choice.kind !== 'copy') {
          void this.applyMessageAction(choice, current, valid);
        }
      }
      this.mutationTarget.set(null);
    });
  }

  chooseDesktopMessageAction(
    choice: MessageActionChoice,
    message: ChatItem,
    trigger: MatMenuTrigger,
  ): void {
    const valid = this.scopeForMessage(message);
    if (!valid()) return;
    if (choice.kind !== 'delete' && choice.kind !== 'report' && choice.kind !== 'correct' && choice.kind !== 'save') {
      void this.applyMessageAction(choice, message, valid);
      return;
    }
    this.afterMenuDetached(trigger, message.key, () => {
      const current = this.messageByKey().get(message.key);
      if (current && valid()) void this.applyMessageAction(choice, current, valid);
      this.mutationTarget.set(null);
    });
  }

  private afterMenuDetached(trigger: MatMenuTrigger, key: string, callback: () => void): void {
    // Defer a follow-up modal until the actual menu DOM and its focus trap have been removed.
    const panel = this.doc.getElementById(trigger.menu?.panelId ?? '');
    if (!panel?.isConnected) {
      callback();
      return;
    }
    this.deferredMenuAction = { key, panel, run: callback };
    trigger.closeMenu();
  }

  private async applyMessageAction(
    choice: MessageActionChoice,
    message: ChatItem,
    valid: () => boolean,
  ): Promise<void> {
    if (!valid() || !this.canActOnMessage(message)) return;
    if (choice.kind === 'reaction') {
      this.reactTo(message, choice.emoji);
      return;
    }
    if (!this.actionModel(message).actions.includes(choice.kind)) return;
    switch (choice.kind) {
      case 'reply':
        this.beginReply(message);
        break;
      case 'copy':
        if (message.text) await this.copyMessage(message.text);
        break;
      case 'correct':
      case 'save':
        await this.openLearningPicker(message, choice.kind, valid);
        break;
      case 'edit':
        this.beginEdit(message);
        break;
      case 'delete':
        await this.confirmMessageDeletion(message);
        break;
      case 'report': {
        const current = () => {
          const latest = this.messageByKey().get(message.key);
          return valid() && !!latest && this.canReportMessage(latest);
        };
        await this.openReportPicker(message.id, message.text, current);
        break;
      }
    }
  }

  private async openLearningPicker(message: ChatItem, kind: ChatLearningKind, scoped: () => boolean): Promise<void> {
    const account = this.store.accountId();
    const current = () => this.messageByKey().get(message.key);
    const valid = () => {
      const row = current();
      return !!account && scoped() && !!row && row.text === message.text && row.editedAt === message.editedAt &&
        (kind === 'correct' ? this.canSuggestCorrection(row) : this.canSaveVocabulary(row));
    };
    if (!account || !message.text || !valid() || this.openedLearningPicker) return;
    const { ChatLearningDialog, correctionReplyText } = await import('../ui/chat-learning-dialog/chat-learning-dialog');
    if (!valid() || this.openedLearningPicker) return;
    const data: ChatLearningData = {
      kind,
      original: message.correction?.wording ?? message.text,
      valid,
      submit: (phrase, note) => {
        if (!valid()) return 'This message changed. Close and try again.';
        if (kind === 'correct') {
          const target = current();
          const correction = this.media()?.structuredCorrections === true
            ? { wording: phrase, ...(note ? { explanation: note } : {}) }
            : undefined;
          if (!target || !this.store.enqueueTextReply(target, correctionReplyText(phrase, note), correction))
            return 'Couldn’t queue your suggestion. Try again.';
          this.followOutgoingMessage();
        } else {
          if (this.notebook.has(account, phrase)) {
            this.reportNotice.set('Already saved in your notebook.');
          } else {
            const saved = this.notebook.save(account, phrase, note, 'Private chat');
            if (!saved) return 'Couldn’t save to notebook. Check available space and try again.';
            this.reportNotice.set('Saved to your notebook.');
          }
        }
        return null;
      },
    };
    const ref = this.dialog.open(ChatLearningDialog, {
      data,
      autoFocus: this.useMessageActionSheet() ? 'first-heading' : 'first-tabbable',
      width: 'min(440px, calc(100vw - 24px))',
      maxWidth: 'calc(100vw - 24px)',
    });
    const modal = { valid, dismiss: () => ref.close() };
    this.openedLearningPicker = modal;
    void firstValueFrom(ref.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)), {
      defaultValue: undefined,
    }).then(() => {
      if (this.openedLearningPicker === modal) this.openedLearningPicker = undefined;
    });
  }

  reportRequest(id: string, text: string | null, trigger: MatMenuTrigger): void {
    const account = this.store.accountId();
    const thread = this.id();
    const valid = () =>
      !!account &&
      account === this.store.accountId() &&
      thread === this.id() &&
      this.incoming()?.initialMessage.id === id &&
      !this.offline() &&
      !this.destroyRef.destroyed;
    if (!valid()) return;
    this.afterMenuDetached(trigger, id, () => void this.openReportPicker(id, text, valid));
  }

  private async openReportPicker(
    id: string | null,
    preview: string | null,
    valid: () => boolean,
  ): Promise<void> {
    if (!id || !valid()) return;
    const data = { preview };
    const config = { data, ariaLabel: 'Report message', autoFocus: 'first-heading' as const };
    const ref = this.useMessageActionSheet()
      ? this.bottomSheet.open<ReportMessagePicker, typeof data, ReportReason>(
          ReportMessagePicker,
          config,
        )
      : this.dialog.open<ReportMessagePicker, typeof data, ReportReason>(
          ReportMessagePicker,
          config,
        );
    const modal = {
      valid,
      dismiss: () => ('dismiss' in ref ? ref.dismiss() : ref.close()),
    };
    this.openedReportPicker = modal;
    try {
      const reason = await firstValueFrom(
        'afterDismissed' in ref ? ref.afterDismissed() : ref.afterClosed(),
      );
      if (reason && valid()) this.report(id, reason);
    } finally {
      if (this.openedReportPicker === modal) this.openedReportPicker = undefined;
    }
  }

  chooseReactionChip(
    event: MouseEvent,
    message: ChatItem,
    emoji: ChatReactionEmoji,
    own: boolean,
  ): void {
    if (own) {
      this.reactTo(message, emoji);
      return;
    }
    if (!(event.currentTarget instanceof HTMLElement)) return;
    const trigger = event.currentTarget
      .closest('.message')
      ?.querySelector<HTMLButtonElement>('.media-actions');
    trigger?.focus({ preventScroll: true });
    trigger?.click();
  }

  restoreClosedMessageMenu(
    reason: void | 'click' | 'keydown' | 'tab',
    trigger: MatMenuTrigger,
  ): void {
    if (reason === 'keydown')
      queueMicrotask(() => trigger.focus('keyboard', { preventScroll: true }));
  }

  clearOpenedMessageMenu(key: string): void {
    if (this.openedActions?.kind === 'menu' && this.openedActions.key === key) {
      this.openedActions = undefined;
      this.heldGifFrame = null;
      if (this.deferredMenuAction?.key !== key) this.mutationTarget.set(null);
    }
  }

  private gifHoldFrame(target: EventTarget | null): Element | null {
    if (!(target instanceof Element)) return null;
    const frame = target.closest('[data-chat-gif-hold]');
    if (!frame) return null;
    const control = target.closest('button, a, input, video, audio, [contenteditable]');
    return !control || control.hasAttribute('data-chat-gif-playback') ? frame : null;
  }

  onMessageContextMenu(event: MouseEvent): void {
    const frame = this.gifHoldFrame(event.target);
    if (
      frame &&
      (this.messageHold?.gifFrame === frame || (this.heldGifFrame === frame && this.openedActions))
    ) {
      // Only a GIF touch hold that we are handling suppresses its competing image callout.
      event.preventDefault();
    }
  }

  startMessageHold(event: PointerEvent, message?: ChatItem): void {
    this.cancelMessageHold();
    this.heldGifFrame = null;
    const target = event.target;
    const gifFrame = this.gifHoldFrame(target);
    const canHold = target instanceof Element && (target.classList.contains('bubble') || gifFrame);
    const canSwipe =
      !!message &&
      this.canReplyTo(message) &&
      target instanceof Element &&
      !target.closest(
        'button, a, input, textarea, video, audio, [contenteditable], [role="button"]',
      );
    // Keep browser-native selection and media controls. Only inert padding or GIF frames hold.
    if (
      !(target instanceof Element) ||
      (!canHold && !canSwipe) ||
      !this.hasMessageActions() ||
      this.hasReadOverlay() ||
      !mayHoldMessage(
        event,
        this.doc.documentElement.clientWidth,
        this.doc.getSelection()?.isCollapsed !== false,
      )
    )
      return;
    const row = target.closest<HTMLElement>('.message');
    const button = row?.querySelector<HTMLButtonElement>('.media-actions');
    if (!button) return;
    const content = row?.querySelector<HTMLElement>('.message-content');
    const scope = this.id();
    const { pointerId: id, clientX: x, clientY: y } = event;
    const listeners = new AbortController();
    const opts = { passive: true, signal: listeners.signal };
    const window = this.doc.defaultView;
    window?.addEventListener('pointermove', (event) => this.moveMessageHold(event), opts);
    window?.addEventListener('pointerdown', (event) => this.interruptMessageHold(event), opts);
    window?.addEventListener('pointerup', (event) => this.finishMessageHold(event), opts);
    window?.addEventListener('pointercancel', () => this.cancelMessageHold(), opts);
    if (canSwipe) {
      row?.addEventListener(
        'touchmove',
        (event) => {
          const hold = this.messageHold;
          const point = event.touches[0];
          if (
            hold?.swipe &&
            event.cancelable &&
            event.touches.length === 1 &&
            point &&
            replySwipeDistance(hold, point, hold.swipe.rtl) > 10
          ) {
            // Claim only the horizontal swipe. Leaving it to browser pan can swallow
            // the next tap on the composer, particularly if a draft already exists.
            event.preventDefault();
          }
        },
        { passive: false, signal: listeners.signal },
      );
    }

    this.messageHold = {
      id,
      x,
      y,
      listeners,
      gifFrame,
      swipe:
        canSwipe && row && content
          ? { message, rtl: getComputedStyle(button).direction === 'rtl', row, content }
          : undefined,
      timer: setTimeout(() => {
        if (!canHold) return;
        this.cancelMessageHold();
        if (
          this.id() !== scope ||
          !button.isConnected ||
          !this.hasMessageActions() ||
          this.doc.getSelection()?.isCollapsed === false ||
          this.hasReadOverlay()
        )
          return;
        this.heldGifFrame = gifFrame;
        gifFrame?.dispatchEvent(new CustomEvent('chat-gif-hold', { bubbles: true, detail: id }));
        button.focus({ preventScroll: true });
        button.click();
      }, 500),
    };
  }

  cancelMessageHold(): void {
    if (this.messageHold) {
      clearTimeout(this.messageHold.timer);
      this.messageHold.listeners.abort();
      const content = this.messageHold.swipe?.content;
      content?.classList.remove('reply-swipe-tracking');
      content?.style.removeProperty('--reply-swipe-x');
      this.messageHold.swipe?.row.classList.remove('reply-swipe-ready');
      this.messageHold.swipe?.row.style.removeProperty('--reply-swipe-progress');
    }
    this.messageHold = undefined;
  }

  interruptMessageHold(event: PointerEvent): void {
    if (this.messageHold && this.messageHold.id !== event.pointerId) this.cancelMessageHold();
  }

  moveMessageHold(event: PointerEvent): void {
    const hold = this.messageHold;
    if (!hold || hold.id !== event.pointerId || !messageHoldMoved(hold, event)) return;
    clearTimeout(hold.timer);
    const swipe = hold.swipe;
    const distance = swipe ? replySwipeDistance(hold, event, swipe.rtl) : 0;
    if (!swipe || !distance || this.doc.getSelection()?.isCollapsed === false) {
      this.cancelMessageHold();
      return;
    }
    swipe.content.classList.add('reply-swipe-tracking');
    const progress = Math.min(distance / 56, 1);
    swipe.row.style.setProperty('--reply-swipe-progress', progress.toFixed(2));
    swipe.row.classList.toggle('reply-swipe-ready', progress === 1);
    const displacement = Math.min(distance * 0.4, 26) * (swipe.rtl ? -1 : 1);
    swipe.content.style.setProperty('--reply-swipe-x', `${displacement}px`);
  }

  private finishMessageHold(event: PointerEvent): void {
    const hold = this.messageHold;
    this.cancelMessageHold();
    if (
      hold?.id === event.pointerId &&
      hold.swipe &&
      replySwipeDistance(hold, event, hold.swipe.rtl) >= 56 &&
      this.doc.getSelection()?.isCollapsed !== false &&
      !this.hasReadOverlay()
    ) {
      const current = this.messageByKey().get(hold.swipe.message.key);
      // Do not open the software keyboard inside a touch gesture.
      if (current) this.selectReply(current);
    }
  }

  private canOfferMutation(message: ChatItem): boolean {
    return (
      this.media()?.messageMutations === true &&
      this.store.activeStatus() === 'ACTIVE' &&
      !this.replyContext() &&
      !!message.id &&
      message.delivery === 'sent' &&
      !message.deletedAt &&
      !message.locallyDeleted &&
      this.id() === message.conversationId &&
      this.store.activeId() === message.conversationId
    );
  }

  private mutationScopeCurrent(target: MutationTarget): boolean {
    return (
      !this.destroyRef.destroyed &&
      target.account === this.store.accountId() &&
      target.account === this.availability.accountId() &&
      target.conversation === this.id() &&
      target.conversation === this.store.activeId()
    );
  }

  private readMessageActions(message: ChatItem) {
    if (this.offline() || !this.mutationActions.hasValue() || !this.canOfferMutation(message)) return null;
    const target = this.mutationTarget();
    return target && target.message === message.id && this.mutationScopeCurrent(target)
      ? { target, actions: this.mutationActions.value() }
      : null;
  }

  messageActionsFor(message: ChatItem): MessageActionCapabilities | null {
    return this.readMessageActions(message)?.actions ?? null;
  }

  messageActionsLoading(message: ChatItem): boolean {
    return this.mutationTarget()?.message === message.id && this.mutationActions.isLoading();
  }

  private canOfferEdit(message: ChatItem): boolean {
    const composer = this.threadComposer();
    return (
      this.canOfferMutation(message) && message.senderId === this.store.accountId() &&
      !message.invitation && !message.correction &&
      this.canSend() &&
      !this.editMessage() &&
      !this.savingEdit() &&
      !!message.text &&
      (message.kind == null || message.kind === 'TEXT') &&
      !this.store.voiceDraft() &&
      !composer?.voiceOpen() &&
      !this.store.gifDraft()
    );
  }

  beginEdit(message: ChatItem): void {
    const value = this.readMessageActions(message);
    if (!value?.actions.canEdit || !message.text || !this.canOfferEdit(message)) return;
    const expectedEditedAt = value.actions.editedAt ?? null;
    if (expectedEditedAt !== (message.editedAt ?? null)) {
      this.reportNotice.set('This message changed. Open its actions again once it refreshes.');
      this.store.onSync({ revalidateHistory: true });
      return;
    }
    this.reportNotice.set('');
    this.editMessage.set({ target: value.target, text: message.text, expectedEditedAt });
    this.focusTextComposer(() => this.editMessage()?.target === value.target, message.text.length);
  }

  private focusTextComposer(valid: () => boolean = () => true, caret?: number): void {
    const account = this.store.accountId();
    const conversation = this.id();
    afterNextRender(() => {
      if (!this.destroyRef.destroyed && account === this.store.accountId() &&
          conversation === this.id() && valid()) {
        this.threadComposer()?.focus(caret);
      }
    }, { injector: this.renderInjector });
  }

  private focusMessageAction(messageId?: string | null): boolean {
    if (!messageId) return false;
    const log = this.log()?.nativeElement;
    if (!log) return false;
    const row = [...log.querySelectorAll<HTMLElement>('[data-message-id]')]
      .find((candidate) => candidate.dataset['messageId'] === messageId);
    const trigger = row?.querySelector<HTMLButtonElement>('.media-actions');
    if (!trigger) return false;
    const { top, bottom } = trigger.getBoundingClientRect();
    const viewport = log.getBoundingClientRect();
    if (bottom <= viewport.top || top >= viewport.bottom) return false;
    trigger.focus({ preventScroll: true });
    return true;
  }

  changeComposerText(text: string): void {
    const edit = this.editMessage();
    if (edit) this.editMessage.set({ ...edit, text });
    else {
      this.store.setDraft(text);
      const scope = this.activeThreadScope();
      if (scope && text.trim() && this.canSend()) this.stream.sendTyping(scope.conversation);
    }
  }

  dismissComposerContext(): void {
    const edit = this.editMessage();
    const source = edit?.target.message ?? this.store.replyDraft()?.messageId;
    if (edit) {
      if (this.savingEdit()) return;
      this.editMessage.set(null);
      this.reportNotice.set('');
    } else {
      this.store.clearReply();
    }
    if (!this.focusMessageAction(source)) this.focusTextComposer();
  }

  submitComposer(text: string): void {
    const edit = this.editMessage();
    if (!edit) {
      this.send(text);
      return;
    }
    if (
      !this.canSend() ||
      this.offline() ||
      !text ||
      this.savingEdit() ||
      edit.conflict ||
      !this.mutationScopeCurrent(edit.target)
    )
      return;
    this.savingEdit.set(true);
    this.reportNotice.set('');
    const target = edit.target;
    this.api.editMessage(target.conversation, target.message, text, edit.expectedEditedAt, (result) => {
      if (!this.destroyRef.destroyed) this.savingEdit.set(false);
      if (!this.mutationScopeCurrent(target)) return;
      if (!result.ok || !result.value?.editedAt) {
        this.handleEditFailure(edit, result.ok ? null : result.error);
        return;
      }
      this.store.acceptMessageEdit(
        target.account,
        target.conversation,
        target.message,
        text,
        edit.expectedEditedAt,
        result.value.editedAt,
        this.stream.mutationUpdates(),
      );
      if (this.editMessage()?.target === target) {
        this.editMessage.set(null);
        this.reportNotice.set('Message edited');
        this.focusTextComposer();
      }
    });
  }

  private handleEditFailure(edit: EditSession, error: unknown): void {
    if (!this.mutationScopeCurrent(edit.target) || this.editMessage()?.target !== edit.target)
      return;
    const code = mutationStatus(error);
    if (code === 409 || code === 403 || code === 404 || code === 410) {
      this.editMessage.update((session) => (session ? { ...session, conflict: true } : null));
      this.store.onSync({ revalidateHistory: true });
      this.reportNotice.set(
        code === 409
          ? 'This message changed. Copy your edit, then reopen the message.'
          : 'This message can no longer be edited. You can still copy your changes.',
      );
    } else {
      this.reportNotice.set('Couldn’t save your edit. Try again.');
    }
  }

  async confirmMessageDeletion(message: ChatItem): Promise<void> {
    const selection = this.readMessageActions(message);
    if (!selection?.actions || !this.canRetryMessageDeletion()) return;
    const { actions, target } = selection;
    if (!actions.canDeleteForMe && !actions.canDeleteForEveryone) return;
    this.deletingMessage.set(true);
    this.reportNotice.set('');
    const finish = () => {
      if (!this.destroyRef.destroyed) this.deletingMessage.set(false);
    };
    try {
      const ref = this.dialog.open<DeleteChatMessageDialog, MessageActionCapabilities, MessageDeleteScope>(
        DeleteChatMessageDialog, {
          data: actions,
          autoFocus: 'first-tabbable',
          restoreFocus: false,
          maxWidth: 'min(28rem, calc(100vw - 2rem))',
        },
      );
      const scope = await firstValueFrom(ref.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)));
      if (!this.mutationScopeCurrent(target)) {
        finish();
        return;
      }
      if (this.doc.activeElement === this.doc.body && !this.focusMessageAction(target.message)) {
        this.restoreMessageActionsFocus();
      }
      if (!scope || (scope === 'for-me' ? !actions.canDeleteForMe : !actions.canDeleteForEveryone)) {
        finish();
        return;
      }
      this.deleteConfirmedMessage(target, scope);
    } catch {
      finish();
    }
  }

  retryMessageDeletion(failure: MessageDeleteFailure): void {
    if (failure !== this.messageDeleteFailure() || !failure.retryable || !this.canRetryMessageDeletion() || !this.mutationScopeCurrent(failure.target)) return;
    this.deletingMessage.set(true);
    this.deleteConfirmedMessage(failure.target, failure.scope);
  }

  private deleteConfirmedMessage(target: MutationTarget, scope: MessageDeleteScope): void {
    if (this.offline() || !this.stream.streamHealthy()) {
      this.deletingMessage.set(false);
      this.showDeleteFailure(target, scope, true);
      return;
    }
    this.api.deleteMessage(target.conversation, target.message, scope, (result) => {
      if (!this.destroyRef.destroyed) this.deletingMessage.set(false);
      if (!this.mutationScopeCurrent(target)) return;
      if (!result.ok) {
        const status = mutationStatus(result.error);
        const retryable = [0, 408, 429, 500, 502, 503, 504].includes(status ?? -1);
        this.showDeleteFailure(target, scope, retryable);
        return;
      }
      this.messageDeleteFailure.set(null);
      this.store.acceptMessageDeletion(target.account, target.conversation, target.message, scope, this.stream.mutationUpdates());
      if (this.editMessage()?.target.message === target.message) this.editMessage.set(null);
      void this.liveAnnouncer.announce(
        scope === 'for-me' ? 'Message deleted for you' : 'Message deleted for everyone',
        'polite',
        1800,
      );
      afterNextRender(
        () => {
          if (this.mutationScopeCurrent(target) && this.doc.activeElement === this.doc.body) {
            this.restoreMessageActionsFocus();
          }
        },
        { injector: this.renderInjector },
      );
    });
  }

  private showDeleteFailure(target: MutationTarget, scope: MessageDeleteScope, retryable: boolean): void {
    if (!this.mutationScopeCurrent(target)) return;
    this.messageDeleteFailure.set({ target, scope, retryable });
    if (!retryable) this.store.onSync({ revalidateHistory: true });
    void this.liveAnnouncer.announce('Couldn’t delete the message', 'polite', 1800);
  }

  async copyMessage(text: string): Promise<void> {
    const attempt = ++this.copyAttempt;
    const conversation = this.id();
    const account = this.store.accountId();
    const current = () =>
      !this.destroyRef.destroyed &&
      attempt === this.copyAttempt &&
      conversation === this.id() &&
      account === this.store.accountId();
    try {
      const clipboard = this.doc.defaultView?.navigator.clipboard;
      if (!clipboard) throw new Error('Clipboard unavailable');
      await clipboard.writeText(text);
      if (!current()) return;
      if (!this.copyConfirmed()) {
        void this.liveAnnouncer.announce('Message copied', 'polite', COPY_FEEDBACK_MS);
      }
      this.copyConfirmed.set(true);
      clearTimeout(this.copyFeedbackTimer);
      this.copyFeedbackTimer = setTimeout(() => this.copyConfirmed.set(false), COPY_FEEDBACK_MS);
    } catch {
      if (!current()) return;
      this.resetCopyFeedback();
      this.reportNotice.set('Couldn’t copy. You can select the text to copy it.');
    }
  }

  private resetCopyFeedback(): void {
    this.copyAttempt++;
    clearTimeout(this.copyFeedbackTimer);
    this.copyConfirmed.set(false);
  }

  previewProfile(): void {
    const person = this.threadParticipant(),
      account = this.store.accountId();
    if (!person || !account) return;
    this.profiles.loadPreview({
      userId: person.id,
      currentUserId: account,
      destroyRef: this.destroyRef,
      target: { kind: 'member' },
      onReady: (data) => {
        if (this.store.accountId() !== account || this.threadParticipant()?.id !== person.id)
          return;
        openHostProfileDialog(
          this.dialog,
          data,
          (id) => void this.router.navigate(id ? ['/people', id] : ['/profile']),
          this.bottomSheet,
        );
      },
    });
  }

  async confirmBlock(template: TemplateRef<unknown>, senderId?: string): Promise<void> {
    const target = this.blockTarget();
    if (!target || this.blocking() || this.deciding() || this.offline()) return;
    if (senderId !== undefined && senderId !== target.userId) return;

    this.blocking.set(true);
    this.reportNotice.set('');
    const currentConversation = () =>
      this.store.accountId() === target.account &&
      this.id() === target.conversation &&
      !this.destroyRef.destroyed;

    try {
      const confirmed = await firstValueFrom(
        this.dialog
          .open<unknown, string, boolean>(template, {
            data: target.name,
            autoFocus: 'first-tabbable',
          })
          .afterClosed(),
      );
      if (
        !confirmed ||
        !currentConversation() ||
        this.offline() ||
        this.blockTarget()?.userId !== target.userId
      )
        return;

      const wasFollowing = this.relations.followedByMe(target.userId, false);
      await firstValueFrom(
        this.users.block(target.userId).pipe(takeUntilDestroyed(this.destroyRef)),
      );
      if (this.store.accountId() !== target.account || this.destroyRef.destroyed) return;
      this.relations.clearAfterBlock(target.userId, wasFollowing);
      this.store.applyBlock(target.conversation);
      if (currentConversation()) {
        this.reportNotice.set('User blocked. You can no longer message each other.');
        this.heading()?.nativeElement.focus({ preventScroll: true });
      }
    } catch {
      if (currentConversation()) {
        this.reportNotice.set('Couldn’t block this user. Try again.');
      }
    } finally {
      if (!this.destroyRef.destroyed) this.blocking.set(false);
    }
  }

  durationLabel(durationMs: number): string {
    const seconds = Math.max(0, Math.floor(durationMs / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  decide(choice: 'accept' | 'decline'): void {
    const row = this.incoming(), account = this.store.accountId();
    if (!row || this.deciding() || this.blocking()) return;
    this.deciding.set(true);
    this.store.decide(row.conversationId, choice, (saved) => {
      if (this.destroyRef.destroyed) return;
      this.deciding.set(false);
      if (!saved || this.id() !== row.conversationId || this.store.accountId() !== account) return;
      if (choice === 'decline') {
        void this.router.navigate(['/chats'], { queryParams: { view: 'requests' } });
      } else {
        // Accept returns no permissions. Refresh them before enabling the composer.
        this.refreshDetails();
        this.heading()?.nativeElement.focus({ preventScroll: true });
        if (this.requestsView()) {
          void this.router.navigate(['/chats', row.conversationId], { replaceUrl: true });
        }
      }
    });
  }

  report(messageId: string | null, reason: ReportReason): void {
    const id = this.id(), account = this.store.accountId();
    if (!id || !messageId) return;
    this.reportNotice.set('');
    this.store.report(id, messageId, reason, (saved) => {
      if (saved && !this.destroyRef.destroyed && id === this.id() && account === this.store.accountId())
        this.reportNotice.set('Report sent.');
    });
  }
}

function mutationStatus(error: unknown): number | undefined {
  return typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    typeof error.status === 'number'
    ? error.status
    : undefined;
}

