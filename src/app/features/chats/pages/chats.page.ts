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
import { BreakpointObserver } from '@angular/cdk/layout';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { catchError, debounceTime, firstValueFrom, map, of } from 'rxjs';
import { MessageComposer } from '../../../shared/ui/message-composer/message-composer';
import { rxResource, takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  ChatsApi,
  MESSAGE_MAX_LENGTH,
  type ReportReason,
  type ChatGif,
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
import { ChatsStore } from '../data-access/chats.store';
import { ChatVoiceNote } from '../ui/chat-voice-note';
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
    MatProgressBarModule,
    CountBadge,
    UserAvatar,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatDialogModule,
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
  },
})
export class ChatsPage {
  readonly store = inject(ChatsStore);
  readonly availability = inject(ChatsAvailability);
  private readonly stream = inject(NotificationStreamService);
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
  readonly incoming = computed(() =>
    this.visibleRequests().find((x) => x.conversationId === this.id()),
  );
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
        catchError(() => of(null)),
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
  readonly reducesMotion = toSignal(this.breakpoints.observe('(prefers-reduced-motion: reduce)'));
  private previous: string | null = null;
  private newest: string | undefined;
  private anchor: { element: HTMLElement; top: number } | null = null;
  private docking = true;
  private restoreDistance: number | undefined;

  constructor() {
    this.store.bindAccount(this.availability.accountId);
    effect(() => {
      const revision = this.stream.messagingRefresh();
      if (revision > 0 && this.availability.accountId()) {
        untracked(() => {
          this.store.onSync();
          if (this.store.activeDetails()?.canSend === false) this.details.reload();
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
      this.reportNotice.set('');
    });
    if (this.supportBrowser) {
      const clock = setInterval(() => this.now.set(Date.now()), 60_000);
      this.destroyRef.onDestroy(() => clearInterval(clock));
    }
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
      } else if (result && result.detail.conversationId === thread && result.account === account) {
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
    void this.store.loadOlder();
  }
  jump(el: HTMLElement): void {
    this.docking = true;
    this.bottom(el);
    this.onScroll(el);
  }
  private bottom(el: HTMLElement): void {
    el.scrollTop = el.scrollHeight;
  }
  private markVisible(el: HTMLElement): void {
    if (
      !this.docking ||
      this.capabilityResource.isLoading() ||
      this.doc.visibilityState !== 'visible' ||
      this.store.activeStatus() !== 'ACTIVE'
    )
      return;
    if (
      this.media()?.conversationLookup &&
      (this.details.isLoading() || this.details.value() === undefined)
    )
      return;
    const messages = this.store.messages(),
      account = this.store.accountId();
    let seq: number | null = null;
    for (let i = messages.length - 1; i >= 0; i--) {
      const row = messages[i];
      if (row?.sequence != null && row.senderId !== account) {
        seq = row.sequence;
        break;
      }
    }
    if (!seq) return;
    const lastEl = el.querySelector<HTMLElement>('[data-sequence="' + seq + '"]');
    if (!lastEl) return;
    const rect = lastEl.getBoundingClientRect(),
      region = el.getBoundingClientRect();
    if (rect.bottom <= region.bottom + 1 && rect.bottom > region.top) void this.store.markRead(seq);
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
    });
  }

  gifDisplayUrl(gif: ChatGif): string | null {
    const still = this.reducesMotion()?.matches;
    const value = still ? gif.stillUrl || gif.previewUrl : gif.url;
    if (!value) return null;
    try {
      const url = new URL(value);
      if (url.origin !== 'https://static.klipy.com' || url.username || url.password) return null;
      return !still || /\.(?:png|jpe?g)$/i.test(url.pathname) ? url.href : null;
    } catch {
      return null;
    }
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
