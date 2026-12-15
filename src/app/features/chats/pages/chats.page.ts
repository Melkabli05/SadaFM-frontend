import { DOCUMENT, DatePipe, isPlatformBrowser } from '@angular/common';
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
  type ContactPolicy,
  type ChatGif,
  type Participant,
} from '../data-access/chats.api';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { displayLanguageName } from '../../profile/utils/profile-format.utils';
import { groupMessages } from './chat-message-groups';
import { CountBadge } from '../../../shared/ui/count-badge/count-badge';
import { UserAvatar } from '../../../shared/ui/user-avatar/user-avatar';
import { UsersApi } from '../../../core/auth/users-api';
import { ChatsAvailability } from '../../../core/services/chats-availability';
import { NotificationStreamService } from '../../notifications/data-access/notification-stream.service';
import { ChatsStore } from '../data-access/chats.store';
import { ChatVoiceNote } from '../ui/chat-voice-note';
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
    EmptyState,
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
  styleUrls: ['./chats.page.scss', './chats.mobile.scss'],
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
  readonly savingPrivacy = signal(false);
  readonly privacyNotice = signal('');
  readonly contactChoices: readonly { value: ContactPolicy; label: string; detail: string }[] = [
    { value: 'OFF', label: 'No one', detail: 'You can still write to others.' },
    {
      value: 'MUTUALS',
      label: 'Mutual followers',
      detail: 'People you follow who follow you back.',
    },
    {
      value: 'ALLOW_REQUESTS',
      label: 'Anyone can request',
      detail: 'People who aren’t mutual followers need your approval.',
    },
  ];
  readonly contactPolicy = computed(() => this.store.privacy()?.contactPolicy);
  readonly contactLabel = computed(
    () => this.contactChoices.find((choice) => choice.value === this.contactPolicy())?.label,
  );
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
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly doc = inject(DOCUMENT);
  private readonly params = toSignal(this.route.paramMap);
  private readonly query = toSignal(this.route.queryParamMap);
  private readonly log = viewChild<ElementRef<HTMLElement>>('history');
  private readonly inboxScroll = viewChild<ElementRef<HTMLElement>>('inboxScroll');
  readonly composeCompact = signal(false);
  private restoredInboxKey: string | null = null;
  private lastInboxScrollTop = 0;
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
  readonly messageRows = computed(() => groupMessages(this.store.messages()));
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
    const count = this.store.requests().length;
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
  readonly conversation = this.store.activeConversation;
  readonly incoming = computed(() =>
    this.store.requests().find((x) => x.conversationId === this.id()),
  );
  private readonly users = inject(UsersApi);
  private readonly requesterBatch = computed(() => {
    const account = this.availability.accountId();
    if (!account || account !== this.store.accountId()) return undefined;
    const ids = this.requestsView()
      ? this.store.requests().map((request) => request.requesterId)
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
  readonly starting = this.store.starting;
  readonly deciding = signal(false);
  readonly reportNotice = signal('');
  private readonly starterDraft = signal<string | null>(null);
  readonly showStarters = computed(
    () => !this.draftStart().trim() || this.draftStart() === this.starterDraft(),
  );
  readonly unseen = signal(false);
  readonly offline = signal(this.doc.defaultView?.navigator.onLine === false);
  readonly maxLength = MESSAGE_MAX_LENGTH;
  readonly canSend = computed(
    () =>
      this.id() !== null &&
      this.id() === this.store.activeId() &&
      this.store.accountId() === this.availability.accountId() &&
      this.store.activeStatus() === 'ACTIVE' &&
      this.store.activeDetails()?.canSend !== false &&
      this.store.privacy()?.eligible === true,
  );
  readonly gifs = inject(KlipyGifSearch);
  private readonly app = inject(AppStore);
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
  readonly voiceUpload = signal<string | null>(null);
  private readonly voiceRetries = new WeakMap<Blob, string>();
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
      const id = this.store.accountId() ? this.id() : null;
      untracked(() => this.store.open(id));
    });
    effect(() => {
      this.recipient();
      this.store.accountId();
      this.starterDraft.set(null);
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
      this.lastInboxScrollTop = Math.max(0, pane.scrollTop);
      this.composeCompact.set(this.lastInboxScrollTop > 24);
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
    const top = Math.max(0, pane.scrollTop);
    if (top <= 12) {
      this.composeCompact.set(false);
      this.lastInboxScrollTop = top;
    } else if (Math.abs(top - this.lastInboxScrollTop) >= 12) {
      this.composeCompact.set(top > this.lastInboxScrollTop);
      this.lastInboxScrollTop = top;
    }
    this.store.rememberInboxPosition(key, top);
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

  useStarter(value: string): void {
    this.starterDraft.set(value);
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
    void this.store.sendGif(gif.providerId);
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

  async sendVoice(draft: VoiceDraft, composer: MessageComposer): Promise<void> {
    const scope = this.composerScope();
    const media = this.media();
    if (!scope || !media?.voice || this.roomMicInUse() || this.voiceUpload() === scope) return;
    if (this.offline()) {
      this.store.actionError.set('You’re offline. Your voice note is ready to retry.');
      return;
    }
    const key = this.voiceRetries.get(draft.recording) ?? globalThis.crypto.randomUUID();
    this.voiceRetries.set(draft.recording, key);
    this.voiceUpload.set(scope);
    try {
      const sent = await this.store.sendVoice(key, draft.recording, draft.durationMs);
      if (sent && scope === this.composerScope() && !this.destroyRef.destroyed) {
        this.docking = true;
        this.unseen.set(false);
        composer.finishVoice();
      }
    } finally {
      if (this.voiceUpload() === scope) this.voiceUpload.set(null);
    }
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
      this.store.privacy()?.eligible !== true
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

  async confirmBlock(template: TemplateRef<unknown>): Promise<void> {
    const person = this.threadParticipant(),
      account = this.store.accountId(),
      conversation = this.id();
    if (!person || !account || !conversation || this.relations.isBlocked(person.id)) return;
    const confirmed = await firstValueFrom(
      this.dialog
        .open<unknown, unknown, boolean>(template, { autoFocus: 'first-tabbable' })
        .afterClosed(),
    );
    if (
      !confirmed ||
      account !== this.store.accountId() ||
      conversation !== this.id() ||
      this.destroyRef.destroyed
    )
      return;
    try {
      const wasFollowing = this.relations.followedByMe(person.id, false);
      await firstValueFrom(this.users.block(person.id).pipe(takeUntilDestroyed(this.destroyRef)));
      if (this.store.accountId() !== account || this.destroyRef.destroyed) return;
      this.relations.clearAfterBlock(person.id, wasFollowing);
      this.store.applyBlock(conversation);
      this.reportNotice.set('User blocked');
    } catch {
      if (
        this.store.accountId() === account &&
        conversation === this.id() &&
        !this.destroyRef.destroyed
      ) {
        this.reportNotice.set('Couldn’t block this user. Try again.');
      }
    }
  }

  durationLabel(durationMs: number): string {
    const seconds = Math.max(0, Math.floor(durationMs / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  async decide(choice: 'accept' | 'decline'): Promise<void> {
    const row = this.incoming(),
      account = this.store.accountId();
    if (!row || this.deciding()) return;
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
  async changeContactPolicy(policy: ContactPolicy): Promise<void> {
    if (
      this.savingPrivacy() ||
      !this.store.privacy() ||
      this.store.privacy()?.contactPolicy === policy
    )
      return;
    this.savingPrivacy.set(true);
    this.privacyNotice.set('');
    try {
      if (await this.store.updatePrivacy(policy)) this.privacyNotice.set('Privacy settings saved.');
    } finally {
      this.savingPrivacy.set(false);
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
