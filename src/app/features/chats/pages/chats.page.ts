import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Dialog, type DialogRef } from '@angular/cdk/dialog';
import { DatePipe, DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  linkedSignal,
  signal,
  TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { MatBottomSheet, MatBottomSheetModule } from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import { MatDivider } from '@angular/material/divider';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { UsersApi } from '../../../core/auth/users-api';
import { ToastNotifier } from '../../../core/services/toast-notifier';
import { AppStore } from '../../../core/store/app.store';
import { PreferencesStore } from '../../../core/preferences/preferences.store';
import { KlipyGifSearch } from '../../../shared/data-access/klipy-gifs';
import type { GifItem } from '../../../shared/models/gif.model';
import { AppButton } from '../../../shared/ui/app-button/app-button';
import { CountBadge } from '../../../shared/ui/count-badge/count-badge';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { MessageComposer } from '../../../shared/ui/message-composer/message-composer';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { SearchField } from '../../../shared/ui/search-field/search-field';
import {
  SegmentedControl,
  type SegmentedOption,
} from '../../../shared/ui/segmented-control/segmented-control';
import { SwipeReveal, type SwipeRevealSide } from '../../../shared/ui/swipe-reveal/swipe-reveal';
import { UserAvatar } from '../../../shared/ui/user-avatar/user-avatar';
import { PEOPLE_PICKER_SHEET } from '../../../shared/utils/people-picker-sheet';
import { DM_LIMITS } from '../../dm/constants/dm.constants';
import { DmFacade } from '../../dm/dm.facade';
import {
  DM_REACTIONS,
  type DmActionResult,
  type DmConversation,
  type DmEmoji,
  type DmMessage,
  type DmReportReason,
} from '../../dm/models/dm.models';
import { RoomsApi } from '../../rooms/data-access/rooms-api';
import {
  sameRoomIds,
  selectAvailabilityRoomIds,
  watchRoomAvailability,
  type RoomInvitationStatus,
} from '../../rooms/data-access/room-availability-feed';
import { ChatGifPlayback } from '../data-access/chat-gif-playback';
import { readRecentGifs, rememberGif } from '../data-access/recent-gifs';
import {
  createRecipientSearch,
  type PickerRecipient,
} from '../data-access/chat-recipient-suggestions';
import { ChatCorrection } from '../ui/chat-correction/chat-correction';
import { ChatGifMedia } from '../ui/chat-gif-media/chat-gif-media';
import { ChatInvitationMessage } from '../ui/chat-invitation-message/chat-invitation-message';
import { ChatRoomInvite, type ChatRoomInviteState } from '../ui/chat-room-invite/chat-room-invite';
import { ChatVoiceDock } from '../ui/chat-voice-dock/chat-voice-dock';
import { ChatVoiceNote } from '../ui/chat-voice-note/chat-voice-note';
import { ChatsRecipientPicker } from '../ui/chats-recipient-picker/chats-recipient-picker';
import {
  AnchoredMessageActions,
  type AnchoredMessageActionsData,
} from '../ui/anchored-message-actions/anchored-message-actions';
import type {
  MessageActionChoice,
  MessageActionModel,
  MessageStandardAction,
} from '../ui/message-actions/message-actions';
import { DeleteChatMessageDialog } from '../ui/delete-chat-message-dialog/delete-chat-message-dialog';
import { SwipeToReply } from '../ui/swipe-to-reply/swipe-to-reply';
import { ReportMessagePicker, type ReportMessageData } from '../ui/report-message/report-message';

const tabs = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
  { value: 'requests', label: 'Requests' },
  { value: 'archived', label: 'Archived' },
] as const satisfies readonly SegmentedOption[];
const emojiLabels: Record<(typeof DM_REACTIONS)[number], string> = {
  '👍': 'Thumbs up',
  '❤️': 'Heart',
  '😂': 'Laugh',
  '😮': 'Surprised',
  '😢': 'Sad',
  '🔥': 'Fire',
  '🙏': 'Thanks',
  '👏': 'Clap',
  '😊': 'Smile',
};

@Component({
  selector: 'app-chats.page',
  imports: [
    AppButton,
    CountBadge,
    DatePipe,
    EmptyState,
    PageHeader,
    RouterLink,
    SearchField,
    SegmentedControl,
    UserAvatar,
    MessageComposer,
    MatBottomSheetModule,
    MatButtonModule,
    MatDialogModule,
    MatDivider,
    MatIconModule,
    MatMenuModule,
    MatProgressBarModule,
    ChatGifMedia,
    ChatCorrection,
    SwipeToReply,
    SwipeReveal,
    ChatInvitationMessage,
    ChatRoomInvite,
    ChatVoiceDock,
    ChatVoiceNote,
    ChatsRecipientPicker,
  ],
  providers: [KlipyGifSearch, ChatGifPlayback],
  templateUrl: './chats.page.html',
  styleUrls: [
    '../../../shared/ui/swipe-reveal/_swipe-reveal.scss',
    './chats.page.scss',
    './chats.inbox-swipe.scss',
    './chats.thread.scss',
    './chats.mobile.scss',
  ],
  styles: `
    .dm-highlighted .bubble {
      outline: 2px solid var(--mat-sys-primary);
    }
    .history-context {
      text-align: center;
    }
  `,
  host: {
    '(document:visibilitychange)': 'readAtEnd()',
    '(window:focus)': 'readAtEnd()',
  },
})
export class ChatsPage {
  protected readonly dm = inject(DmFacade);
  protected readonly app = inject(AppStore);
  protected readonly shareReadReceipts = inject(PreferencesStore).readReceiptSharingConfirmed;
  protected readonly gifs = inject(KlipyGifSearch);
  protected readonly picker = createRecipientSearch();
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly dialogs = inject(MatDialog);
  private readonly contextDialogs = inject(Dialog);
  private readonly toast = inject(ToastNotifier);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly sheets = inject(MatBottomSheet);
  private readonly users = inject(UsersApi);
  private readonly rooms = inject(RoomsApi);
  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  private readonly query = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  private readonly pickerTemplate = viewChild.required<TemplateRef<unknown>>('recipientPicker');
  private readonly history = viewChild<ElementRef<HTMLElement>>('history');
  private readonly composer = viewChild(MessageComposer);
  protected readonly messageActionsId = signal<string | null>(null);
  private messageActionsRef?: DialogRef<MessageActionChoice>;
  private pickerRef?: ReturnType<MatBottomSheet['open']>;
  private pinned = true;
  private enteredFor = '';

  protected readonly id = computed(() => this.params().get('conversationId'));
  protected readonly recipientId = computed(() =>
    this.id() ? null : this.query().get('recipientId'),
  );
  protected readonly tabs = tabs;
  private readonly reactionChoices = DM_REACTIONS.map((emoji) => ({
    emoji,
    label: emojiLabels[emoji],
  }));
  protected readonly emojiLabels = emojiLabels;
  protected readonly limits = DM_LIMITS;
  protected readonly view = computed(() => {
    const view = this.query().get('view');
    return view === 'unread' || view === 'requests' || view === 'archived' ? view : 'all';
  });
  protected readonly inboxQuery = signal('');
  protected readonly inboxSwipe = linkedSignal({
    source: () => [this.dm.currentUserId(), this.view(), this.id(), this.inboxQuery()],
    computation: (): { id: string; side: SwipeRevealSide } | null => null,
  });
  protected readonly pinnedChats = linkedSignal({
    source: this.dm.currentUserId,
    computation: (account): ReadonlySet<string> => {
      if (!account) return new Set();
      try {
        const saved: unknown = JSON.parse(
          this.document.defaultView?.localStorage.getItem(this.pinKey(account)) ?? '[]',
        );
        return new Set(
          Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [],
        );
      } catch {
        return new Set();
      }
    },
  });
  protected readonly opening = signal(false);
  protected readonly error = linkedSignal({
    source: () => [this.dm.currentUserId(), this.id()],
    computation: (): string | null => null,
  });
  private readonly gifScope = computed(() => [this.dm.currentUserId(), this.id()] as const);
  protected readonly gifDraft = linkedSignal({
    source: this.gifScope,
    computation: (): GifItem | null => null,
  });
  protected readonly gifRetry = linkedSignal({
    source: this.gifDraft,
    computation: (): { clientId?: string; error: string } | null => null,
  });
  protected readonly recentGifs = linkedSignal({
    source: this.dm.currentUserId,
    computation: (account): readonly GifItem[] =>
      account ? readRecentGifs(this.document.defaultView, account) : [],
  });
  protected readonly displayedMessages = computed(() => {
    const retry = this.gifRetry()?.clientId;
    const messages = this.dm.messages();
    // A staged retry belongs in the composer; the bubble's retry returns if it is removed there.
    return retry
      ? messages.filter(
          (message) => message.clientMsgId !== retry || message.deliveryStatus !== 'FAILED',
        )
      : messages;
  });
  private readonly draftScope = computed(
    () => [this.dm.currentUserId(), this.id(), this.dm.editingMessage()?.id] as const,
  );
  protected readonly draft = linkedSignal({
    source: this.draftScope,
    computation: () => this.dm.editingMessage()?.body ?? '',
  });
  protected readonly corrected = linkedSignal({
    source: this.draftScope,
    computation: () => this.dm.editingMessage()?.correctedBody ?? '',
  });
  protected readonly correctionTarget = linkedSignal({
    source: this.draftScope,
    computation: (): DmMessage | null => null,
  });
  protected readonly suggestion = linkedSignal(() => this.correctionTarget()?.body?.trim() ?? '');
  protected readonly editingCorrection = computed(
    () => this.dm.editingMessage()?.kind === 'CORRECTION',
  );
  protected readonly composerText = computed(() =>
    this.correctionTarget()
      ? this.suggestion()
      : this.editingCorrection()
        ? this.corrected()
        : this.draft(),
  );
  protected readonly teaching = computed(
    () => !!this.correctionTarget() || this.editingCorrection(),
  );
  protected updateComposerText(value: string): void {
    if (this.correctionTarget()) this.suggestion.set(value);
    else if (this.editingCorrection()) this.corrected.set(value);
    else this.draft.set(value);
  }
  protected readonly canSend = computed(() => {
    const thread = this.dm.activeConversation();
    return (
      thread?.state === 'ACTIVE' || (thread?.state === 'PENDING_REQUEST' && !thread.incomingRequest)
    );
  });
  protected readonly visibleText = computed(() => {
    const text = new Map<string, string>();
    for (const row of this.dm.messages())
      if (!row.deleted && row.kind === 'TEXT' && row.body) text.set(row.id, row.body);
    return text;
  });
  protected readonly lastSentId = computed(() => {
    if (this.dm.isDetachedWindow()) return undefined;
    const me = this.dm.currentUserId();
    const rows = this.dm.messages();
    for (let i = rows.length - 1; i >= 0; i--) {
      const message = rows[i];
      if (
        message &&
        message.senderId === me &&
        !message.deleted &&
        (!message.deliveryStatus || message.deliveryStatus === 'SENT')
      )
        return message.id;
    }
    return undefined;
  });
  private readonly profileIds = computed(
    () => {
      const active = this.dm.activeConversation()?.peerId;
      const ids = new Set([
        active,
        this.recipientId(),
        ...this.dm.conversations().map((row) => row.peerId),
      ]);
      return [...ids]
        .filter((id): id is string => !!id)
        .slice(0, 50)
        .sort();
    },
    { equal: sameRoomIds },
  );
  private readonly profileBatch = rxResource({
    params: () => {
      const account = this.dm.currentUserId();
      return account && this.profileIds().length ? { account, ids: this.profileIds() } : undefined;
    },
    stream: ({ params }) => this.users.getBatch(params.ids),
  });
  protected readonly profiles = computed(
    () =>
      new Map(
        this.profileBatch.hasValue()
          ? this.profileBatch.value().map((person) => [person.id, person])
          : [],
      ),
  );
  protected readonly rows = computed(() => {
    const term = this.inboxQuery().trim().toLocaleLowerCase();
    const profiles = this.profiles();
    const pinned = this.pinnedChats();
    return this.dm
      .conversations()
      .filter(
        (row) =>
          (this.view() !== 'unread' || row.unreadCount > 0) &&
          (!term || profiles.get(row.peerId)?.displayName?.toLocaleLowerCase().includes(term)),
      )
      .sort(
        (a, b) => Number(pinned.has(b.id) && !b.archived) - Number(pinned.has(a.id) && !a.archived),
      );
  });
  private readonly inviteRoomIds = computed(
    () =>
      selectAvailabilityRoomIds(
        [...this.dm.messages()]
          .reverse()
          .flatMap((message) => (message.invitation ? [message.invitation.roomId] : [])),
        [],
      ),
    { equal: sameRoomIds },
  );
  private readonly inviteRetry = signal(0);
  private readonly inviteAvailability = rxResource({
    params: () =>
      this.dm.currentUserId() && this.inviteRoomIds().length
        ? { ids: this.inviteRoomIds(), retry: this.inviteRetry() }
        : undefined,
    stream: ({ params }) => watchRoomAvailability(this.rooms, params.ids),
  });
  protected readonly joiningRoom = signal<string | null>(null);
  protected readonly inviteState = linkedSignal({
    source: () => [this.dm.currentUserId(), this.id(), this.app.activeRoomId()],
    computation: (): ChatRoomInviteState => 'idle',
  });

  constructor() {
    this.dm.showInbox(true);
    effect(() => {
      const view = this.view();
      untracked(() =>
        this.dm.selectTab(
          view === 'requests' ? 'REQUESTS' : view === 'archived' ? 'ARCHIVED' : 'PRIMARY',
        ),
      );
    });
    effect(() => {
      const id = this.id();
      const account = this.dm.currentUserId();
      untracked(() => {
        this.enteredFor = '';
        this.pinned = true;
        this.dm.enterThread(account ? id : null);
        this.pickerRef?.dismiss();
      });
    });
    effect(() => {
      const id = this.id();
      if (
        !id ||
        !this.dm.currentUserId() ||
        this.dm.activeConversationId() !== id ||
        this.dm.inboxLoading() ||
        this.dm.activeConversation() ||
        this.enteredFor === id
      )
        return;
      this.enteredFor = id;
      untracked(() => this.dm.resolveThreadSummary());
    });
    effect(() => {
      const key = this.dm.highlightedMessageId();
      const items = this.dm.messages();
      const detached = this.dm.isDetachedWindow();
      if (!items.length) return;
      afterNextRender(
        () => {
          const history = this.history()?.nativeElement;
          if (!history) return;
          if (key) {
            const message = Array.from(
              history.querySelectorAll<HTMLElement>('[data-message-id]'),
            ).find((node) => node.dataset['messageId'] === key);
            const reduced =
              this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ??
              true;
            message?.scrollIntoView({
              block: 'center',
              behavior: reduced ? 'instant' : 'smooth',
            });
          } else if (!detached && this.pinned && !this.messageActionsRef) {
            history.scrollTop = history.scrollHeight;
            this.readAtEnd();
          }
        },
        { injector: this.injector },
      );
    });
    this.destroy.onDestroy(() => {
      this.messageActionsRef?.close();
      this.pickerRef?.dismiss();
      this.picker.close();
      this.dm.enterThread(null);
      this.dm.showInbox(false);
    });
  }

  protected selectView(view: string): void {
    this.inboxQuery.set('');
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: view === 'all' ? null : view },
      queryParamsHandling: 'merge',
    });
  }
  protected openPicker(): void {
    const account = this.dm.currentUserId();
    if (!account || this.pickerRef) return;
    this.picker.open(
      account,
      this.dm.conversations().flatMap(({ peerId }) => {
        const person = this.profiles().get(peerId);
        return person ? [person] : [];
      }),
    );
    const ref = this.sheets.open(this.pickerTemplate(), PEOPLE_PICKER_SHEET);
    this.pickerRef = ref;
    void firstValueFrom(ref.afterDismissed(), { defaultValue: undefined }).then(() => {
      if (this.pickerRef === ref) {
        this.pickerRef = undefined;
        this.picker.close();
      }
    });
  }
  protected chooseRecipient(person: PickerRecipient): void {
    if (!this.picker.canSelect(person)) return;
    this.pickerRef?.dismiss();
    void this.openRecipient(person.id);
  }
  protected async openRecipient(person: string): Promise<void> {
    if (this.opening()) return;
    const account = this.dm.currentUserId();
    const selected = this.id();
    const intended = this.recipientId();
    const existing = this.dm.conversations().find((row) => row.peerId === person);
    this.error.set(null);
    this.opening.set(true);
    try {
      const thread = existing ?? (await this.dm.openOrCreateThread(person));
      if (
        !this.destroy.destroyed &&
        account === this.dm.currentUserId() &&
        this.id() === selected &&
        this.recipientId() === intended
      )
        await this.router.navigate(['/chats', thread.id], {
          queryParams: {
            view: thread.incomingRequest ? 'requests' : thread.archived ? 'archived' : null,
          },
        });
    } catch {
      if (
        !this.destroy.destroyed &&
        account === this.dm.currentUserId() &&
        selected === this.id() &&
        intended === this.recipientId()
      )
        this.error.set(this.dm.mutationError()?.message ?? 'Couldn’t open this conversation.');
    } finally {
      if (!this.destroy.destroyed) this.opening.set(false);
    }
  }

  protected closePicker(): void {
    this.pickerRef?.dismiss();
  }

  protected revealInboxActions(id: string, side: SwipeRevealSide | null): void {
    if (side) this.inboxSwipe.set({ id, side });
    else if (this.inboxSwipe()?.id === id) this.inboxSwipe.set(null);
  }

  protected canPin(row: DmConversation): boolean {
    return row.state === 'ACTIVE' && !row.incomingRequest && !row.archived;
  }

  private pinKey(account: string): string {
    return `sadafm:chat-pins:${account}`;
  }

  protected togglePin(row: DmConversation): void {
    const account = this.dm.currentUserId();
    if (!account || !this.canPin(row)) return;
    const next = new Set(this.pinnedChats());
    const unpin = next.delete(row.id);
    if (!unpin) next.add(row.id);
    this.pinnedChats.set(next);
    this.inboxSwipe.set(null);
    try {
      const storage = this.document.defaultView?.localStorage;
      if (next.size > 0) storage?.setItem(this.pinKey(account), JSON.stringify([...next]));
      else storage?.removeItem(this.pinKey(account));
    } catch {
      // Keep the current session usable if private browsing blocks storage.
    }
    this.toast.show(unpin ? 'Chat unpinned' : 'Chat pinned');
  }

  protected async updateInboxConversation(
    row: DmConversation,
    action: 'mute' | 'archive',
  ): Promise<void> {
    this.inboxSwipe.set(null);
    const account = this.dm.currentUserId();
    if (!account) return;
    this.error.set(null);
    const result = await (action === 'mute'
      ? this.dm.muteConversation(row.id, row.muted ? null : this.muteUntil())
      : this.dm.archiveConversation(row.id, !row.archived));
    if (this.destroy.destroyed || account !== this.dm.currentUserId()) return;
    this.toast.show(
      !result.ok
        ? result.reason
        : action === 'mute'
          ? row.muted
            ? 'Chat unmuted'
            : 'Muted for 24 hours'
          : row.archived
            ? 'Chat moved back to inbox'
            : 'Chat archived',
    );
  }

  protected muteUntil(): string {
    return new Date(Date.now() + 86_400_000).toISOString();
  }

  protected readonly voices = computed(
    () =>
      new Map(
        this.dm
          .messages()
          .filter((message) => message.kind === 'VOICE_NOTE' && !!message.voiceWaveform)
          .map((message) => [message.id, this.normalizeWaveform(message.voiceWaveform)]),
      ),
  );

  protected normalizeWaveform(peaks?: readonly number[] | null): readonly number[] {
    return peaks?.map((peak) => peak / 100) ?? [];
  }

  protected async confirmBlock(template: TemplateRef<unknown>, peerId: string): Promise<void> {
    const account = this.dm.currentUserId();
    const thread = this.id();
    const dialog = this.dialogs.open(template);
    const confirmed = await firstValueFrom(dialog.afterClosed(), {
      defaultValue: undefined,
    });
    if (!confirmed || account !== this.dm.currentUserId() || thread !== this.id()) return;
    await this.showResult(
      this.dm.blockUser(peerId).then(async () => {
        if (account === this.dm.currentUserId() && thread === this.id())
          await this.router.navigate(['/chats']);
      }),
    );
  }

  protected keepHistoryPinned(): void {
    if (!this.pinned || this.dm.isDetachedWindow()) return;
    afterNextRender(
      () => {
        const history = this.history()?.nativeElement;
        if (
          history &&
          this.pinned &&
          !this.messageActionsRef &&
          !this.dm.isDetachedWindow() &&
          !this.dm.highlightedMessageId()
        ) {
          history.scrollTop = history.scrollHeight;
          this.readAtEnd();
        }
      },
      { injector: this.injector },
    );
  }

  protected onHistoryScroll(): void {
    if (this.messageActionsRef) return;
    const history = this.history()?.nativeElement;
    if (!history) return;
    this.pinned = history.scrollHeight - history.scrollTop - history.clientHeight <= 24;
    if (this.pinned) this.readAtEnd();
  }
  protected readAtEnd(): void {
    const history = this.history()?.nativeElement;
    if (
      !history ||
      this.messageActionsRef ||
      !this.pinned ||
      this.document.hidden ||
      !this.document.hasFocus() ||
      history.clientHeight === 0 ||
      this.dm.isDetachedWindow() ||
      history.scrollHeight - history.scrollTop - history.clientHeight > 24
    )
      return;
    let visibleId: string | undefined;
    if (this.shareReadReceipts()) {
      const target = this.dm.readTarget();
      if (target) {
        const bubble = history.querySelector(
          `[data-message-id="${CSS.escape(target.id)}"] .bubble`,
        );
        if (bubble) {
          const viewport = history.getBoundingClientRect();
          const bounds = bubble.getBoundingClientRect();
          const visible =
            Math.min(bounds.bottom, viewport.bottom, this.document.documentElement.clientHeight) -
            Math.max(bounds.top, viewport.top, 0);
          if (bounds.height > 0 && visible >= Math.min(bounds.height, 24)) visibleId = target.id;
        }
      }
    }
    void this.dm.markLatestRead(visibleId);
  }
  protected async loadEarlier(): Promise<void> {
    const history = this.history()?.nativeElement;
    if (!history) return;
    const before = history.scrollHeight - history.scrollTop;
    this.pinned = false;
    await this.dm.loadOlderMessages();
    if (this.destroy.destroyed) return;
    afterNextRender(
      () => {
        if (history === this.history()?.nativeElement)
          history.scrollTop = history.scrollHeight - before;
      },
      { injector: this.injector },
    );
  }
  protected jump(messageId: string): void {
    this.pinned = false;
    void this.showResult(this.dm.jumpToMessage(messageId));
  }
  protected latest(): void {
    this.pinned = true;
    this.dm.jumpToLatest();
  }
  protected canCorrect(message: DmMessage): boolean {
    const body = message.body?.trim();
    return (
      this.dm.activeConversation()?.state === 'ACTIVE' &&
      message.senderId !== this.dm.currentUserId() &&
      message.kind === 'TEXT' &&
      !message.deleted &&
      (!message.deliveryStatus || message.deliveryStatus === 'SENT') &&
      !!body &&
      body.length <= DM_LIMITS.correctionMaxLength
    );
  }

  protected correct(message: DmMessage): void {
    if (!this.canCorrect(message)) return;
    this.error.set(null);
    this.correctionTarget.set(message);
    this.composer()?.focus();
  }

  protected async openMessageActions(
    message: DmMessage,
    anchor: HTMLElement,
    event: MouseEvent,
  ): Promise<void> {
    const account = this.dm.currentUserId();
    const history = this.history()?.nativeElement;
    if (!account || !history || this.messageActionsRef) return;
    const current = () =>
      this.dm.currentUserId() === account && this.id() === message.conversationId
        ? this.dm.messages().find((row) => row.id === message.id)
        : undefined;
    const model = computed<MessageActionModel | null>(() => {
      const row = current();
      if (!row) return null;
      const mine = row.senderId === account;
      const actions: MessageStandardAction[] = [];
      if (!row.deleted) {
        if (this.canSend()) actions.push('reply');
        if ((row.kind === 'TEXT' && row.body) || (row.kind === 'CORRECTION' && row.correctedBody))
          actions.push('copy');
        if (this.canCorrect(row)) actions.push('correct');
        if (this.dm.canEdit(row)) actions.push('edit');
        if (!mine) actions.push('report');
      }
      actions.push('delete');
      return {
        actions,
        reactions:
          !row.deleted &&
          this.dm.canReactInActiveThread() &&
          !this.dm.pendingReactionIds().has(row.id)
            ? this.reactionChoices
            : [],
        selectedReaction:
          row.reactions.find((reaction) => reaction.userId === account)?.emoji ?? null,
        deleteForMeOnly: !mine || row.deleted,
      };
    });
    const fromKeyboard = event.detail === 0;
    const ref = this.contextDialogs.open<MessageActionChoice, AnchoredMessageActionsData>(
      AnchoredMessageActions,
      {
        width: '100dvw',
        height: '100dvh',
        maxWidth: 'none',
        maxHeight: 'none',
        direction:
          history.ownerDocument.defaultView?.getComputedStyle(anchor).direction === 'rtl'
            ? 'rtl'
            : 'ltr',
        ariaLabel: 'Message actions',
        ariaModal: true,
        autoFocus: fromKeyboard ? 'first-tabbable' : 'dialog',
        restoreFocus: fromKeyboard ? (event.currentTarget as HTMLElement) : false,
        hasBackdrop: false,
        data: {
          anchor,
          history,
          mine: message.senderId === account,
          model,
          copy: () => {
            const row = current();
            const body = row?.kind === 'CORRECTION' ? row.correctedBody : row?.body;
            const clipboard = history.ownerDocument.defaultView?.navigator.clipboard;
            if (!body) return;
            const notify = (copied: boolean) => {
              if (
                !this.destroy.destroyed &&
                this.dm.currentUserId() === account &&
                this.id() === message.conversationId
              )
                this.toast.show(copied ? 'Copied' : 'Couldn’t copy. Select the text to copy it.');
            };
            if (clipboard)
              void clipboard.writeText(body).then(
                () => notify(true),
                () => notify(false),
              );
            else notify(false);
          },
        },
      },
    );
    this.messageActionsRef = ref;
    this.messageActionsId.set(message.id);
    const choice = await firstValueFrom(ref.closed, {
      defaultValue: undefined,
    });
    if (this.messageActionsRef === ref) {
      this.messageActionsRef = undefined;
      this.messageActionsId.set(null);
    }
    const row = current();
    if (!choice || !row) return;
    switch (choice.kind) {
      case 'reaction':
        if (model()?.reactions.some((reaction) => reaction.emoji === choice.emoji))
          await this.react(row.id, choice.emoji);
        break;
      case 'reply':
        if (model()?.actions.includes('reply')) this.startReply(row);
        break;
      case 'correct':
        if (model()?.actions.includes('correct')) this.correct(row);
        break;
      case 'edit':
        if (model()?.actions.includes('edit')) this.startEdit(row);
        break;
      case 'report':
        if (model()?.actions.includes('report')) await this.report(row);
        break;
      case 'delete':
        await this.remove(row);
        break;
    }
  }

  protected startReply(message: DmMessage): void {
    this.correctionTarget.set(null);
    this.dm.startReply(message);
    this.composer()?.focus();
  }
  protected swipeReply(message: DmMessage): void {
    if (
      !this.canSend() ||
      message.deleted ||
      message.conversationId !== this.id() ||
      this.messageActionsRef ||
      this.dm.editingMessage() ||
      this.correctionTarget()
    )
      return;
    this.dm.startReply(message);
    // Selecting a quote by touch shouldn't pop the keyboard or discard the current draft.
    void this.announcer.announce('Reply selected', 'polite', 1800);
  }

  /** One chip per emoji: count + whether I reacted, for label and pressed state. */
  protected aggregatedReactions(message: DmMessage): readonly {
    readonly emoji: DmEmoji;
    readonly count: number;
    readonly mine: boolean;
    readonly label: string;
  }[] {
    const byEmoji = new Map<DmEmoji, { count: number; mine: boolean }>();
    for (const reaction of message.reactions) {
      const entry = byEmoji.get(reaction.emoji) ?? { count: 0, mine: false };
      entry.count += 1;
      entry.mine ||= reaction.userId === this.dm.currentUserId();
      byEmoji.set(reaction.emoji, entry);
    }
    return [...byEmoji].map(([emoji, entry]) => ({
      emoji,
      ...entry,
      label:
        `${this.emojiLabels[emoji]}, ${entry.count} reaction${entry.count === 1 ? '' : 's'}` +
        (entry.mine ? ', including you' : ''),
    }));
  }

  protected connectsMessages(first: DmMessage | undefined, second: DmMessage | undefined): boolean {
    return (
      !!first &&
      !!second &&
      first.kind === 'TEXT' &&
      second.kind === 'TEXT' &&
      first.senderId === second.senderId &&
      !first.deleted &&
      !second.deleted &&
      !first.editedAt &&
      !second.editedAt &&
      (!first.deliveryStatus || first.deliveryStatus === 'SENT') &&
      (!second.deliveryStatus || second.deliveryStatus === 'SENT') &&
      first.createdAt.slice(0, 16) === second.createdAt.slice(0, 16)
    );
  }

  protected startEdit(message: DmMessage): void {
    this.correctionTarget.set(null);
    this.dm.startEdit(message);
    this.composer()?.focus();
  }
  protected dismissContext(): void {
    if (this.correctionTarget()) {
      this.correctionTarget.set(null);
      this.error.set(null);
      this.composer()?.focus();
    } else if (this.dm.editingMessage()) this.dm.startEdit(null);
    else this.dm.startReply(null);
  }

  protected async sendText(raw: string): Promise<void> {
    const scope = this.draftScope();
    const text = raw.trim();
    if (!this.canSend() || !text) return;
    const target = this.correctionTarget();
    const editing = this.dm.editingMessage();
    if (target) {
      const original = target.body?.trim();
      if (!original || text === original || text.length > DM_LIMITS.correctionMaxLength) return;
      const current = this.dm.messages().find((message) => message.id === target.id);
      if (
        !current ||
        !this.canCorrect(current) ||
        current.body?.trim() !== original ||
        target.conversationId !== this.id()
      ) {
        this.error.set('The original message changed or is no longer available.');
        return;
      }
      this.error.set(null);
      this.pinned = true;
      const result = await this.dm.sendCorrection(original, text, target.id);
      if (
        scope[0] !== this.dm.currentUserId() ||
        scope[1] !== this.id() ||
        this.correctionTarget()?.id !== target.id
      )
        return;
      if (result.ok || result.retryClientMsgId) {
        if (this.suggestion() === raw) this.correctionTarget.set(null);
      } else this.error.set(result.reason);
      return;
    }

    this.pinned = true;
    const result = await (editing
      ? editing.kind === 'CORRECTION'
        ? this.dm.commitEdit(editing.body ?? '', text)
        : this.dm.commitEdit(text)
      : this.dm.sendText(text));
    if (scope[0] !== this.dm.currentUserId() || scope[1] !== this.id()) return;
    if (
      (result.ok || result.retryClientMsgId) &&
      this.draft() === raw &&
      this.draftScope() === scope
    )
      this.draft.set('');
  }
  protected async sendGif(gif: GifItem, composer: MessageComposer): Promise<void> {
    const scope = this.gifScope();
    const [account, conversation] = scope;
    if (!account || !conversation || this.gifDraft() !== gif || this.dm.sending()) return;
    const retry = this.gifRetry()?.clientId;
    this.pinned = true;
    const result = await (retry ? this.dm.retryMessage(retry) : this.dm.sendGif(gif.url));
    if (
      this.destroy.destroyed ||
      scope !== this.gifScope() ||
      composer !== this.composer() ||
      this.gifDraft() !== gif
    )
      return;
    if (result.ok) {
      this.recentGifs.update((previous) =>
        rememberGif(this.document.defaultView, account, gif, previous),
      );
      composer.clearSelectedGif();
    } else {
      this.gifRetry.set({ clientId: result.retryClientMsgId ?? retry, error: result.reason });
    }
  }
  protected async decide(accept: boolean): Promise<void> {
    const id = this.id();
    const account = this.dm.currentUserId();
    const result = await (accept ? this.dm.acceptRequest() : this.dm.declineRequest());
    if (!accept && result.ok && id === this.id() && account === this.dm.currentUserId())
      await this.router.navigate(['/chats'], {
        queryParams: { view: 'requests' },
      });
  }
  protected async remove(message: DmMessage): Promise<void> {
    const account = this.dm.currentUserId();
    const target = this.id();
    const dialog = this.dialogs.open<DeleteChatMessageDialog, unknown, 'for-me' | 'for-everyone'>(
      DeleteChatMessageDialog,
      {
        data: {
          canDeleteForMe: true,
          canDeleteForEveryone: message.senderId === account && !message.deleted,
        },
      },
    );
    const scope = await firstValueFrom(dialog.afterClosed(), {
      defaultValue: undefined,
    });
    if (scope && account === this.dm.currentUserId() && target === this.id())
      await this.dm.deleteMessage(message.id, scope === 'for-everyone' ? 'EVERYONE' : 'SELF');
  }
  protected async report(message: DmMessage): Promise<void> {
    const account = this.dm.currentUserId();
    const target = this.id();
    const dialog = this.dialogs.open<ReportMessagePicker, ReportMessageData, DmReportReason>(
      ReportMessagePicker,
      { data: { preview: message.body ?? null } },
    );
    const reason = await firstValueFrom(dialog.afterClosed(), {
      defaultValue: undefined,
    });
    if (reason && account === this.dm.currentUserId() && target === this.id())
      await this.dm.reportMessage(message.id, reason);
  }
  protected react(messageId: string, emoji: DmEmoji): Promise<void> {
    const user = this.dm.currentUserId();
    const mine = this.dm
      .messages()
      .find((row) => row.id === messageId)
      ?.reactions.some((reaction) => reaction.userId === user && reaction.emoji === emoji);
    const name = this.emojiLabels[emoji];
    return this.showResult(this.dm.toggleReaction(messageId, emoji), () => {
      void this.announcer.announce(mine ? `${name} reaction removed` : `${name} reaction added`);
    });
  }

  protected async showResult(
    request: Promise<DmActionResult | void>,
    onSuccess?: () => void,
  ): Promise<void> {
    const id = this.id();
    const account = this.dm.currentUserId();
    this.error.set(null);
    try {
      const result = await request;
      if (this.destroy.destroyed || id !== this.id() || account !== this.dm.currentUserId()) return;
      if (result?.ok) onSuccess?.();
      else if (result) this.error.set(result.reason);
    } catch {
      if (id === this.id() && account === this.dm.currentUserId())
        this.error.set('Couldn’t complete the action. Try again.');
    }
  }

  protected roomStatus(id: string): RoomInvitationStatus {
    if (this.app.activeRoomId() === id) return 'available';
    if (!this.inviteRoomIds().includes(id)) return 'unknown';
    const snapshot = this.inviteAvailability.hasValue()
      ? this.inviteAvailability.value()
      : 'checking';
    return typeof snapshot === 'string' ? snapshot : snapshot.has(id) ? 'available' : 'unavailable';
  }
  protected async joinRoom(id: string): Promise<void> {
    if (this.joiningRoom()) return;
    const status = this.roomStatus(id);
    if (status === 'unknown') {
      if (this.inviteRoomIds().includes(id)) this.inviteRetry.update((count) => count + 1);
      else
        await this.showResult(
          (async () => {
            if ((await this.dm.verifyRoomInviteActive(id)) === 'available') {
              await this.navigateToRoom(id);
              return;
            }
            return { ok: false, reason: 'Couldn’t open the room.' } as const;
          })(),
        );
      return;
    }
    if (status === 'available') await this.navigateToRoom(id);
  }
  private async navigateToRoom(id: string): Promise<void> {
    if (this.joiningRoom() || this.destroy.destroyed) return;
    this.joiningRoom.set(id);
    try {
      const opened = await this.router.navigate(['/room', id], {
        state: { roomInviteConversationId: this.id() },
      });
      if (!opened && !this.destroy.destroyed) this.error.set('Couldn’t open the room.');
    } catch {
      if (!this.destroy.destroyed) this.error.set('Couldn’t open the room.');
    } finally {
      if (!this.destroy.destroyed) this.joiningRoom.set(null);
    }
  }
  protected async invite(roomId: string): Promise<void> {
    const scope = this.inviteState();
    if (scope === 'sending' || scope === 'sent' || scope === 'already') return;
    const conversation = this.id();
    const account = this.dm.currentUserId();
    this.inviteState.set('sending');
    const result = await this.dm.sendRoomInvite(roomId);
    if (
      conversation === this.id() &&
      account === this.dm.currentUserId() &&
      roomId === this.app.activeRoomId()
    )
      this.inviteState.set(
        result.ok ? ('alreadyInvited' in result ? 'already' : 'sent') : 'failed',
      );
  }
}
