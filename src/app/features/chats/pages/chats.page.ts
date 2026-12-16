import { describeChatUpdate } from '../utils/chat-announcement';
import { DOCUMENT, DatePipe, NgTemplateOutlet, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  LOCALE_ID,
  PLATFORM_ID,
  TemplateRef,
  DestroyRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { OverlayContainer } from '@angular/cdk/overlay';
import { MatRadioModule } from '@angular/material/radio';
import { BreakpointObserver } from '@angular/cdk/layout';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { catchError, debounceTime, firstValueFrom, map, of } from 'rxjs';
import { MessageComposer } from '../../../shared/ui/message-composer/message-composer';
import { rxResource, takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatMenuModule, type MatMenuTrigger } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  ChatsApi,
  MESSAGE_MAX_LENGTH,
  type ReportReason,
  type ConversationMuteDuration,
  type Participant,
} from '../data-access/chats.api';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { displayLanguageName } from '../../profile/utils/profile-format.utils';
import { groupMessages } from './chat-message-groups';
import { CountBadge } from '../../../shared/ui/count-badge/count-badge';
import { UserAvatar } from '../../../shared/ui/user-avatar/user-avatar';
import { UsersApi } from '../../../core/auth/users-api';
import { ChatsAvailability } from '../../../core/services/chats-availability';
import { NotificationStreamService } from '../../notifications/data-access/notification-stream.service';
import { ChatsStore, type ChatItem } from '../data-access/chats.store';
import { ChatGifMedia } from '../ui/chat-gif-media/chat-gif-media';
import { ChatVoiceNote } from '../ui/chat-voice-note';
import { PrivateChatAttention } from '../../../core/services/private-chat-attention';
import { BrowserStorage } from '../../../core/services/browser-storage';
import { InRoomBanner } from '../../../layout/ui/inroom-banner/inroom-banner';
import { AppStore } from '../../../core/store/app.store';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { ProfilePreviewService } from '../../../shared/services/profile-preview';
import { openHostProfileDialog } from '../../../shared/ui/host-profile-dialog/host-profile-dialog';
import { SearchField } from '../../../shared/ui/search-field/search-field';
import {
  SegmentedControl,
  type SegmentedOption,
} from '../../../shared/ui/segmented-control/segmented-control';
import { mayHoldMessage, messageHoldMoved } from './message-hold';
import { gifRenditionSize } from '../utils/gif-rendition-size';
import { createInboxTimestampFormatter } from '../utils/inbox-timestamp';
import { KlipyGifSearch } from '../../../shared/data-access/klipy-gifs';
import type { GifItem } from '../../../shared/models/gif.model';
import type { VoiceDraft } from '../../../shared/ui/voice-message/voice-recorder';

type InboxView = 'all' | 'unread' | 'requests';

@Component({
  selector: 'app-chats-page',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    InRoomBanner,
    EmptyState,
    PageHeader,
    MessageComposer,
    ChatVoiceNote,
    ChatGifMedia,
    MatProgressBarModule,
    CountBadge,
    UserAvatar,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatDialogModule,
    MatRadioModule,
    SearchField,
    SegmentedControl,
  ],
  providers: [KlipyGifSearch],
  templateUrl: './chats.page.html',
  styleUrls: ['./chats.page.scss', './chats.thread.scss', './chats.mobile.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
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
  readonly availability = inject(ChatsAvailability);
  private readonly stream = inject(NotificationStreamService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly privateAudio = signal<HTMLAudioElement | null>(null);
  private readonly privateAttention = inject(PrivateChatAttention);
  private readonly reviewingRequest = viewChild<ElementRef<HTMLElement>>('reviewingRequest');
  private readonly threadComposer = viewChild<MessageComposer>('threadComposer');
  private lastReviewedRequest = '';
  private readonly liveAnnouncer = inject(LiveAnnouncer);
  private readonly overlay = inject(OverlayContainer);
  private readonly dialog = inject(MatDialog);
  private readonly bottomSheet = inject(MatBottomSheet);
  private readonly profiles = inject(ProfilePreviewService);
  private readonly relations = inject(SocialRelationshipStore);
  private readonly supportBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly formatTimestamp = createInboxTimestampFormatter(inject(LOCALE_ID));
  private readonly now = signal(Date.now());
  readonly timestamp = (value: string) => this.formatTimestamp(value, this.now());
  readonly inboxSearch = this.store.inboxSearchText;
  private readonly debouncedSearch = toSignal(
    toObservable(this.inboxSearch).pipe(debounceTime(300)),
    { initialValue: this.inboxSearch() },
  );
  private readonly breakpoints = inject(BreakpointObserver);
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
      : this.store.inbox().find((row) => row.participant.id === id)?.participant;
  });
  readonly recipientName = computed(() => this.recipientProfile()?.displayName || 'New message');
  readonly spokenLanguage = computed(() =>
    displayLanguageName(this.threadParticipant()?.nativeLanguage),
  );
  readonly conversationStarters = computed(() => {
    const learning = this.app.me()?.learningLanguages ?? [];
    const language = this.recipientProfile()?.nativeLanguage;
    const shared = learning.some((entry) => entry.languageCode === language)
      ? displayLanguageName(language)
      : '';
    return [
      shared
        ? `Would you like to practise ${shared} together?`
        : 'Hi! Would you like to practise together?',
      'What language are you working on?',
    ];
  });
  readonly messageRows = computed(() =>
    groupMessages(this.store.messages(), this.firstUnreadMessage()),
  );
  private readonly unreadSnapshot = signal<{
    thread: string;
    account: string;
    cursor: number | null;
  } | null>(null);
  readonly firstUnreadMessage = computed(() => {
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
  readonly enteringMessage = signal<string | null>(null);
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
      : this.inboxView() + ':' + this.debouncedSearch().trim(),
  );
  readonly inboxViews = computed<readonly SegmentedOption<InboxView>[]>(() => {
    const count = this.visibleRequests().length;
    return [
      { value: 'all', label: 'All' },
      ...(this.media()?.inboxFilters ? [{ value: 'unread' as const, label: 'Unread' }] : []),
      {
        value: 'requests',
        label: 'Requests',
        count: count ? (this.store.hasMoreRequests() ? `${count}+` : count) : null,
      },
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
  private readonly directRequestKey = computed(() => {
    const account = this.store.accountId(),
      conversation = this.id();
    return account &&
      account === this.availability.accountId() &&
      conversation &&
      conversation === this.store.activeId() &&
      this.requestsView() &&
      this.store.activeDetails()?.status === 'PENDING' &&
      this.store.activeStatus() === 'PENDING' &&
      !this.visibleRequests().some((item) => item.conversationId === conversation)
      ? account + ':' + conversation
      : undefined;
  });
  private readonly directRequest = rxResource({
    params: () => {
      const key = this.directRequestKey();
      const cut = key?.indexOf(':') ?? -1;
      return key && cut >= 0
        ? { account: key.slice(0, cut), conversation: key.slice(cut + 1) }
        : undefined;
    },
    stream: ({ params }) =>
      this.api.pendingRequest(params.conversation).pipe(
        map((request) => ({ account: params.account, request })),
        catchError(() => of(null)),
      ),
  });
  private readonly users = inject(UsersApi);
  private readonly requesterBatch = computed(() => {
    const account = this.availability.accountId();
    if (!account || account !== this.store.accountId()) return undefined;
    const ids = this.requestsView()
      ? this.visibleRequests().map((request) => request.requesterId)
      : this.incoming()
        ? [this.incoming()!.requesterId]
        : [];
    return ids.length ? account + ':' + [...new Set(ids)].sort().join(',') : undefined;
  });
  private readonly requesterLookup = rxResource({
    params: () => this.requesterBatch(),
    stream: ({ params }) =>
      this.users.getBatch(params.split(':', 2)[1]?.split(',') ?? []).pipe(catchError(() => of([]))),
  });
  readonly requesterProfiles = computed(
    () => new Map((this.requesterLookup.value() ?? []).map((person) => [person.id, person])),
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
      (this.incoming() ? this.requesterProfiles().get(this.incoming()!.requesterId) : undefined),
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
  readonly conversationMuted = computed(() => {
    const detail = this.store.activeDetails();
    return detail?.mutedIndefinitely === true || Date.parse(detail?.mutedUntil ?? '') > this.now();
  });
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
  readonly starting = this.store.starting;
  readonly deciding = signal(false);
  readonly reportNotice = signal('');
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
  readonly messageActionsMode = signal(false);
  readonly hasMessageActions = computed(
    () =>
      this.id() === this.store.activeId() &&
      this.store.activeStatus() === 'ACTIVE' &&
      this.store.messages().some((msg) => this.canActOnMessage(msg)),
  );
  private readonly messageActionsToggle = viewChild<MatMenuTrigger>('messageActionsToggle');
  private messageHold?: {
    id: number;
    x: number;
    y: number;
    timer: ReturnType<typeof setTimeout>;
    listeners: AbortController;
  };
  private openedMessageMenu?: { key: string; trigger: MatMenuTrigger };
  readonly isToday = (value: string) =>
    new Date(value).toDateString() === new Date(this.now()).toDateString();
  readonly unseen = signal(false);
  readonly offline = signal(this.doc.defaultView?.navigator.onLine === false);
  readonly maxLength = MESSAGE_MAX_LENGTH;
  readonly canSend = computed(
    () =>
      this.id() !== null &&
      this.id() === this.store.activeId() &&
      this.store.accountId() === this.availability.accountId() &&
      this.store.activeStatus() === 'ACTIVE' &&
      this.store.activeDetails()?.canSend === true &&
      this.availability.available(),
  );
  readonly gifs = inject(KlipyGifSearch);
  readonly app = inject(AppStore);
  private readonly api = inject(ChatsApi);
  private readonly capabilityResource = rxResource({
    params: () => this.store.accountId() ?? undefined,
    stream: () => this.api.mediaCapabilities().pipe(catchError(() => of(null))),
  });
  readonly media = computed(() => this.capabilityResource.value() ?? null);
  private readonly lookupRecipient = rxResource({
    params: () => {
      const account = this.store.accountId(),
        recipient = this.recipient();
      return this.media()?.conversationLookup &&
        account === this.availability.accountId() &&
        recipient &&
        !this.id()
        ? { account, recipient }
        : undefined;
    },
    stream: ({ params }) =>
      this.api.existingWith(params.recipient).pipe(
        map((details) => ({ kind: 'found' as const, details })),
        catchError((error: { status?: number }) =>
          of({ kind: error.status === 404 ? ('new' as const) : ('error' as const) }),
        ),
      ),
  });
  readonly recipientLookup = computed(() => {
    if (this.capabilityResource.isLoading()) return 'loading';
    if (!this.media()?.conversationLookup) return 'new';
    return this.lookupRecipient.value()?.kind ?? 'loading';
  });
  private readonly details = rxResource({
    params: () => {
      const account = this.store.accountId(),
        conversation = this.id();
      return this.media()?.conversationLookup &&
        account &&
        account === this.availability.accountId() &&
        conversation
        ? { account, conversation }
        : undefined;
    },
    stream: ({ params }) =>
      this.api.details(params.conversation).pipe(
        map((detail) => ({ account: params.account, detail })),
        catchError((error: { status?: number }) =>
          of({
            account: params.account,
            conversation: params.conversation,
            denied: error.status === 401 || error.status === 403 || error.status === 404,
          }),
        ),
      ),
  });
  readonly roomMicInUse = computed(() => {
    const status = this.app.voiceRoomConnection().status;
    return Boolean(this.app.activeRoomId()) || status === 'joining' || status === 'connected';
  });
  readonly composerScope = computed(() =>
    this.canSend() ? `${this.store.accountId()}:${this.id()}` : '',
  );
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
  private newest: string | undefined;
  private anchor: { element: HTMLElement; top: number } | null = null;
  private docking = true;
  private restoreDistance: number | undefined;
  private detailsRefreshTimer: ReturnType<typeof setTimeout> | undefined;
  private lastDetailsRefresh = 0;

  constructor() {
    this.store.bindAccount(this.availability.accountId);
    effect(() => {
      const loaded = this.directRequest.value();
      if (loaded) untracked(() => this.store.adoptPendingRequest(loaded.account, loaded.request));
    });
    effect(() => {
      const revision = this.stream.messagingRefresh();
      if (revision > 0 && this.availability.accountId()) {
        untracked(() => {
          this.store.onSync(this.stream.messagingRefreshLive?.() === true);
          this.scheduleDetailsRefresh();
        });
      }
    });
    effect(() => {
      if (this.store.sendPermissionsChanged() > 0) {
        untracked(() => this.details.reload());
      }
    });
    effect(() => {
      const id = this.store.accountId() ? this.id() : null;
      untracked(() => this.store.open(id));
    });
    effect(() => {
      this.recipient();
      this.store.accountId();
      this.id();
      this.reportNotice.set('');
      this.messageActionsMode.set(false);
      this.cancelMessageHold();
      this.openedMessageMenu?.trigger.closeMenu();
    });
    effect(() => {
      const active = this.hasMessageActions();
      const items = this.store.messages();
      if (!active) this.messageActionsMode.set(false);
      const menu = this.openedMessageMenu;
      if (
        menu &&
        (!active || !items.some((msg) => msg.key === menu.key && this.canActOnMessage(msg)))
      ) {
        menu.trigger.closeMenu();
        queueMicrotask(() => this.restoreMessageActionsFocus());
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
      const overlays = new MutationObserver(() => this.recheckRead());
      overlays.observe(this.overlay.getContainerElement(), { childList: true, subtree: true });
      const viewport = this.doc.defaultView?.visualViewport;
      const recheckRead = () => this.recheckRead();
      viewport?.addEventListener('resize', recheckRead);
      viewport?.addEventListener('scroll', recheckRead);
      this.destroyRef.onDestroy(() => {
        this.cancelMessageHold();
        mediaListening.abort();
        clearTimeout(this.detailsRefreshTimer);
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
      const query = this.debouncedSearch().trim();
      const unreadOnly = this.unreadView();
      const filter = supported && !requests ? { query, unreadOnly } : {};
      untracked(() => this.store.setInboxFilter(filter));
    });
    effect(() => {
      const match = this.lookupRecipient.value();
      if (this.recipient() && !this.id() && match?.kind === 'found') {
        untracked(
          () =>
            void this.router.navigate(['/chats', match.details.conversationId], {
              replaceUrl: true,
              queryParams: this.inboxParams(),
            }),
        );
      }
    });
    effect(() => {
      const result = this.details.value();
      const thread = this.store.activeId(),
        account = this.store.accountId();
      if (!thread || !account) {
        this.unreadSnapshot.set(null);
      } else if (
        result &&
        'denied' in result &&
        result.denied &&
        result.conversation === thread &&
        result.account === account
      ) {
        untracked(() => this.store.invalidateSendPermission(account, thread));
      } else if (
        result &&
        'detail' in result &&
        result.detail.conversationId === thread &&
        result.account === account
      ) {
        untracked(() => {
          this.store.adoptDetails(account, result.detail);
          const prior = this.unreadSnapshot();
          if (prior?.thread !== thread || prior.account !== account) {
            this.unreadSnapshot.set({
              thread,
              account,
              cursor: result.detail.lastReadSequence ?? null,
            });
          }
        });
      }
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
        ((filter.query ?? '') !== this.debouncedSearch().trim() ||
          Boolean(filter.unreadOnly) !== this.unreadView())
      )
        return;
      // Restore only on entry or view changes, not when new messages reorder the inbox.
      this.restoredInboxKey = signature;
      pane.scrollTop = this.store.inboxPosition(key);
      const prior = this.router.lastSuccessfulNavigation()?.previousNavigation?.finalUrl;
      const segments = prior?.root.children['primary']?.segments;
      if (segments?.length === 2 && segments[0]?.path === 'chats') {
        const row = Array.from(pane.querySelectorAll<HTMLElement>('[data-conversation-id]')).find(
          (entry) => entry.dataset['conversationId'] === segments[1]?.path,
        );
        (row ?? pane).focus({ preventScroll: true });
      }
    });
    afterRenderEffect(() => {
      const current = this.id() ?? this.recipient();
      const entries = this.store.messages(),
        el = this.log()?.nativeElement;
      if (current !== this.previous) {
        this.previous = current;
        this.restoreDistance = this.id() ? this.store.readingPosition(this.id()!) : undefined;
        this.docking = this.restoreDistance === undefined;
        this.newest = undefined;
        this.enteringMessage.set(null);
        this.anchor = null;
        this.unseen.set(false);
        this.heading()?.nativeElement.focus({ preventScroll: true });
      }
      this.markReviewedRequest();
      if (!el || !this.id()) return;
      if (this.restoreDistance !== undefined && !this.store.loadingHistory() && entries.length) {
        el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight - this.restoreDistance);
        this.restoreDistance = undefined;
      }
      if (this.anchor && !this.store.loadingOlder()) {
        const { element, top } = this.anchor;
        if (el.contains(element)) el.scrollTop += element.getBoundingClientRect().top - top;
        this.anchor = null;
      }
      const newest = entries.at(-1)?.key;
      if (this.docking) {
        this.bottom(el);
        if (this.newest && newest && newest !== this.newest && !this.anchor) {
          this.enteringMessage.set(newest);
        }
      } else if (this.newest && newest && newest !== this.newest) {
        this.unseen.set(true);
      }
      this.newest = newest;
      if (!this.store.loadingHistory()) this.markVisible(el);
    });
  }

  async chooseRecipient(): Promise<void> {
    const account = this.store.accountId();
    if (!account) return;
    const { openChatsRecipientPicker } = await import('../ui/chats-recipient-picker');
    if (this.destroyRef.destroyed || account !== this.store.accountId()) return;
    const recent = this.store
      .recentInbox()
      .filter((row) => row.status !== 'RESTRICTED')
      .map((row) => row.participant);
    const person = await firstValueFrom(
      openChatsRecipientPicker(this.dialog, this.breakpoints, recent),
    );
    if (!person || this.destroyRef.destroyed || account !== this.store.accountId()) return;
    const existing = this.store
      .inbox()
      .find((row) => row.participant.id === person.id && row.status !== 'RESTRICTED');
    if (existing) {
      void this.router.navigate(['/chats', existing.conversationId], {
        queryParams: this.inboxParams(),
      });
      return;
    }
    void this.router.navigate(['/chats'], {
      queryParams: { ...this.inboxParams(), recipientId: person.id },
      info: { chatRecipient: person },
    });
  }

  requestName(id: string): string {
    return (
      this.requesterProfiles().get(id)?.displayName ??
      this.store.inbox().find((row) => row.participant.id === id)?.participant.displayName ??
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
    const distance = el.scrollHeight - el.clientHeight - el.scrollTop;
    this.docking = distance <= 64;
    const id = this.id();
    if (id && !this.store.loadingHistory() && this.restoreDistance === undefined) {
      this.store.rememberReadingPosition(id, distance);
    }
    if (this.docking) this.unseen.set(false);
    this.markVisible(el);
  }
  older(el: HTMLElement): void {
    const top = el.getBoundingClientRect().top;
    const first = Array.from(el.querySelectorAll<HTMLElement>('[data-sequence]')).find(
      (row) => row.getBoundingClientRect().bottom > top,
    );
    this.anchor = first ? { element: first, top: first.getBoundingClientRect().top } : null;
    this.docking = false;
    const account = this.store.accountId();
    const conversation = this.id();
    void this.store.loadOlder().then((loaded) => {
      if (
        loaded &&
        !this.destroyRef.destroyed &&
        account === this.store.accountId() &&
        conversation === this.id() &&
        this.doc.hasFocus() &&
        this.doc.visibilityState === 'visible'
      ) {
        void this.liveAnnouncer.announce('Earlier messages loaded', 'polite', 1800);
      }
    });
  }
  jump(el: HTMLElement): void {
    this.docking = true;
    this.bottom(el);
    this.onScroll(el);
  }
  private bottom(el: HTMLElement): void {
    el.scrollTop = el.scrollHeight;
  }
  onWindowFocus(): void {
    this.scheduleDetailsRefresh();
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
        this.details.reload();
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
    const account = this.store.accountId();
    const rows = el.querySelectorAll<HTMLElement>('[data-sequence]:not(.mine)');
    for (let i = rows.length - 1; i >= 0; i--) {
      const row = rows[i];
      if (!row) continue;
      const rect = row.getBoundingClientRect();
      // The end of a long message must be exposed, but its start need not fit at the same time.
      if (rect.bottom > top && rect.bottom <= bottom + 1) {
        const seq = Number(row.dataset['sequence']);
        if (account && Number.isSafeInteger(seq) && seq > 0) void this.store.markRead(seq);
        break;
      }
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
      if (!duration || !current() || this.offline()) return;
      const saved = await this.store.setMute(duration);
      if (saved && current()) {
        this.reportNotice.set(unmute ? 'Conversation unmuted.' : 'Conversation muted.');
      }
    } catch {
      if (current())
        this.reportNotice.set('Couldn’t update conversation notifications. Try again.');
    } finally {
      if (!this.destroyRef.destroyed) this.savingMute.set(false);
    }
  }
  updateConnectivity(): void {
    this.offline.set(this.doc.defaultView?.navigator.onLine === false);
    if (!this.offline()) void this.store.refresh();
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

  useStarter(value: string): void {
    if (!this.showStarters() || !this.conversationStarters().includes(value)) return;
    this.setStartDraft(value);
    this.startComposer()?.focus();
  }

  private readonly startComposer = viewChild<MessageComposer>('startComposer');

  send(text: string): void {
    if (this.offline() || !this.canSend() || !text) return;
    this.docking = true;
    this.unseen.set(false);
    void this.store.send(text);
  }
  sendGif(gif: GifItem): void {
    if (!this.canSend() || this.offline() || !this.media()?.gif || !gif.providerId) return;
    this.docking = true;
    this.unseen.set(false);
    void this.store.sendGif(gif.providerId, {
      providerId: gif.providerId,
      url: gif.stillUrl || gif.previewUrl,
      previewUrl: gif.previewUrl,
      stillUrl: gif.stillUrl,
      altText: gif.title,
      ...gifRenditionSize(gif.previewUrl, gif.stillUrl || gif.previewUrl, gif.width, gif.height),
      previewWidth: gif.width,
      previewHeight: gif.height,
    });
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
    this.docking = true;
    this.unseen.set(false);
    if (this.store.enqueueVoice(draft, limits.waveform)) composer.finishVoice();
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

  async start(text: string): Promise<void> {
    const recipient = this.recipient(),
      account = this.store.accountId();
    if (
      this.offline() ||
      !recipient ||
      !text ||
      this.starting() ||
      this.recipientLookup() !== 'new' ||
      !account ||
      account !== this.availability.accountId()
    )
      return;
    const original = this.draftStart();
    const result = await this.store.start(recipient, text);
    if (
      result &&
      account === this.store.accountId() &&
      original === this.store.getRecipientDraft(recipient)
    )
      this.store.setRecipientDraft(recipient, '');
    if (result && this.recipient() === recipient && this.store.accountId() === account) {
      void this.router.navigate(['/chats', result.conversationId], {
        queryParams: this.inboxParams(),
      });
    }
  }
  selectInboxView(view: InboxView): void {
    if (view === this.inboxView() && !this.focused()) return;
    void this.router.navigate(['/chats'], {
      queryParams: view === 'all' ? {} : { view },
    });
  }

  readonly checkingPermission = computed(
    () => this.capabilityResource.isLoading() || this.details.isLoading(),
  );

  retryConversation(): void {
    this.capabilityResource.reload();
    this.details.reload();
    void this.store.refresh();
  }

  retryRecipientLookup(): void {
    this.lookupRecipient.reload();
  }

  canActOnMessage(msg: ChatItem): boolean {
    return (
      !msg.deletedAt &&
      !!(msg.text || (msg.senderId !== this.store.accountId() && msg.delivery === 'sent' && msg.id))
    );
  }

  onConversationVisibilityChange(): void {
    this.cancelMessageHold();
    this.recheckRead();
  }

  private restoreMessageActionsFocus(): void {
    const trigger = this.messageActionsToggle();
    if (trigger) trigger.focus('keyboard', { preventScroll: true });
    else this.heading()?.nativeElement.focus({ preventScroll: true });
  }

  handleMessageActionKey(event: KeyboardEvent): void {
    if (!this.hasMessageActions() || event.defaultPrevented) return;
    if (event.key === 'Escape' && this.messageActionsMode() && !this.openedMessageMenu) {
      event.preventDefault();
      event.stopPropagation();
      this.messageActionsMode.set(false);
      this.doc.defaultView?.requestAnimationFrame(() => {
        if (!this.destroyRef.destroyed && !this.messageActionsMode())
          this.restoreMessageActionsFocus();
      });
      return;
    }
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

  setOpenedMessageMenu(key: string, trigger: MatMenuTrigger): void {
    this.openedMessageMenu = { key, trigger };
  }

  restoreClosedMessageMenu(
    reason: void | 'click' | 'keydown' | 'tab',
    trigger: MatMenuTrigger,
  ): void {
    if (reason === 'keydown')
      queueMicrotask(() => trigger.focus('keyboard', { preventScroll: true }));
  }

  clearOpenedMessageMenu(key: string): void {
    if (this.openedMessageMenu?.key === key) this.openedMessageMenu = undefined;
  }

  startMessageHold(event: PointerEvent): void {
    this.cancelMessageHold();
    const target = event.target;
    // Text, GIF controls and audio retain their browser-native gestures. Only inert padding holds.
    if (
      !(target instanceof Element) ||
      !target.classList.contains('bubble') ||
      !this.hasMessageActions() ||
      this.hasReadOverlay() ||
      !mayHoldMessage(
        event,
        this.doc.documentElement.clientWidth,
        this.doc.getSelection()?.isCollapsed !== false,
      )
    )
      return;
    const button = target.closest('.message')?.querySelector<HTMLButtonElement>('.media-actions');
    if (!button) return;
    const scope = this.id();
    const { pointerId: id, clientX: x, clientY: y } = event;
    const listeners = new AbortController();
    const opts = { passive: true, signal: listeners.signal };
    const window = this.doc.defaultView;
    window?.addEventListener('pointermove', (event) => this.moveMessageHold(event), opts);
    window?.addEventListener('pointerdown', (event) => this.interruptMessageHold(event), opts);
    window?.addEventListener('pointerup', () => this.cancelMessageHold(), opts);
    window?.addEventListener('pointercancel', () => this.cancelMessageHold(), opts);
    this.messageHold = {
      id,
      x,
      y,
      listeners,
      timer: setTimeout(() => {
        this.cancelMessageHold();
        if (
          this.id() !== scope ||
          !button.isConnected ||
          !this.hasMessageActions() ||
          this.doc.getSelection()?.isCollapsed === false ||
          this.hasReadOverlay()
        )
          return;
        button.focus({ preventScroll: true });
        button.click();
      }, 500),
    };
  }

  cancelMessageHold(): void {
    if (this.messageHold) {
      clearTimeout(this.messageHold.timer);
      this.messageHold.listeners.abort();
    }
    this.messageHold = undefined;
  }

  interruptMessageHold(event: PointerEvent): void {
    if (this.messageHold && this.messageHold.id !== event.pointerId) this.cancelMessageHold();
  }

  moveMessageHold(event: PointerEvent): void {
    if (
      this.messageHold &&
      (this.messageHold.id !== event.pointerId || messageHoldMoved(this.messageHold, event))
    )
      this.cancelMessageHold();
  }

  async copyMessage(text: string): Promise<void> {
    this.reportNotice.set('');
    const navigator = this.doc.defaultView?.navigator;
    try {
      if (!navigator?.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text);
      if (!this.destroyRef.destroyed) this.reportNotice.set('Copied');
    } catch {
      if (!this.destroyRef.destroyed)
        this.reportNotice.set('Couldn’t copy. You can select the text to copy it.');
    }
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

  async decide(choice: 'accept' | 'decline'): Promise<void> {
    const row = this.incoming(),
      account = this.store.accountId();
    if (!row || this.deciding() || this.blocking()) return;
    this.deciding.set(true);
    try {
      if (
        (await this.store.decide(row.conversationId, choice)) &&
        this.id() === row.conversationId &&
        this.store.accountId() === account
      ) {
        if (choice === 'decline') {
          void this.router.navigate(['/chats'], { queryParams: { view: 'requests' } });
        } else {
          this.heading()?.nativeElement.focus({ preventScroll: true });
        }
      }
    } finally {
      this.deciding.set(false);
    }
  }
  async report(messageId: string | null, reason: ReportReason): Promise<void> {
    const id = this.id(),
      account = this.store.accountId();
    if (!id || !messageId) return;
    this.reportNotice.set('');
    if (
      (await this.store.report(id, messageId, reason)) &&
      id === this.id() &&
      account === this.store.accountId()
    ) {
      this.reportNotice.set('Report sent.');
    }
  }
}
