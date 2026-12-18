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
import { AppStore } from '../../../core/store/app.store';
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
import { UserAvatar } from '../../../shared/ui/user-avatar/user-avatar';
import { PEOPLE_PICKER_SHEET } from '../../../shared/utils/people-picker-sheet';
import { DM_LIMITS } from '../../dm/constants/dm.constants';
import { DmFacade } from '../../dm/dm.facade';
import {
  DM_REACTIONS,
  type DmActionResult,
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
import {
  createRecipientSearch,
  type PickerRecipient,
} from '../data-access/chat-recipient-suggestions';
import { ChatGifMedia } from '../ui/chat-gif-media/chat-gif-media';
import { ChatInvitationMessage } from '../ui/chat-invitation-message/chat-invitation-message';
import { ChatRoomInvite, type ChatRoomInviteState } from '../ui/chat-room-invite/chat-room-invite';
import { ChatVoiceNote } from '../ui/chat-voice-note/chat-voice-note';
import { ChatsRecipientPicker } from '../ui/chats-recipient-picker/chats-recipient-picker';
import {
  MessageActionsSheet,
  type MessageActionChoice,
  type MessageActionsSheetData,
} from '../ui/message-actions/message-actions';
import { DeleteChatMessageDialog } from '../ui/delete-chat-message-dialog/delete-chat-message-dialog';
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

interface CorrectionDraft {
  readonly message: DmMessage;
  readonly original: string;
  readonly account: string;
  readonly text: ReturnType<typeof signal<string>>;
  readonly error: ReturnType<typeof signal<string | null>>;
  readonly sending: ReturnType<typeof signal<boolean>>;
  close?: () => void;
}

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
    ChatInvitationMessage,
    ChatRoomInvite,
    ChatVoiceNote,
    ChatsRecipientPicker,
  ],
  providers: [KlipyGifSearch, ChatGifPlayback],
  templateUrl: './chats.page.html',
  styleUrls: ['./chats.page.scss', './chats.thread.scss', './chats.mobile.scss'],
  styles: `
    .dm-highlighted .bubble {
      outline: 2px solid var(--mat-sys-primary);
    }
    .history-context {
      text-align: center;
    }
  `,
  host: { '(document:visibilitychange)': 'readAtEnd()', '(window:focus)': 'readAtEnd()' },
})
export class ChatsPage {
  protected readonly dm = inject(DmFacade);
  protected readonly app = inject(AppStore);
  protected readonly gifs = inject(KlipyGifSearch);
  protected readonly picker = createRecipientSearch();
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly dialogs = inject(MatDialog);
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
  protected readonly opening = signal(false);
  protected readonly error = linkedSignal({
    source: () => [this.dm.currentUserId(), this.id()],
    computation: (): string | null => null,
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
  protected readonly correctionMode = linkedSignal({
    source: this.draftScope,
    computation: () => this.dm.editingMessage()?.kind === 'CORRECTION',
  });
  protected readonly canSend = computed(() => {
    const thread = this.dm.activeConversation();
    return (
      thread?.state === 'ACTIVE' || (thread?.state === 'PENDING_REQUEST' && !thread.incomingRequest)
    );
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
    return this.dm
      .conversations()
      .filter(
        (row) =>
          (this.view() !== 'unread' || row.unreadCount > 0) &&
          (!term || profiles.get(row.peerId)?.displayName?.toLocaleLowerCase().includes(term)),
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
            message?.scrollIntoView({ block: 'center', behavior: reduced ? 'instant' : 'smooth' });
          } else if (!detached && this.pinned) {
            history.scrollTop = history.scrollHeight;
            this.readAtEnd();
          }
        },
        { injector: this.injector },
      );
    });
    this.destroy.onDestroy(() => {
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
    const confirmed = await firstValueFrom(dialog.afterClosed(), { defaultValue: undefined });
    if (!confirmed || account !== this.dm.currentUserId() || thread !== this.id()) return;
    await this.showResult(
      this.dm.blockUser(peerId).then(async () => {
        if (account === this.dm.currentUserId() && thread === this.id())
          await this.router.navigate(['/chats']);
      }),
    );
  }

  protected onHistoryScroll(): void {
    const history = this.history()?.nativeElement;
    if (!history) return;
    this.pinned = history.scrollHeight - history.scrollTop - history.clientHeight <= 24;
    if (this.pinned) this.readAtEnd();
  }
  protected readAtEnd(): void {
    const history = this.history()?.nativeElement;
    if (
      !history ||
      !this.pinned ||
      this.document.hidden ||
      !this.document.hasFocus() ||
      history.clientHeight === 0 ||
      this.dm.isDetachedWindow() ||
      history.scrollHeight - history.scrollTop - history.clientHeight > 24
    )
      return;
    void this.dm.markLatestRead();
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

  protected correct(message: DmMessage, template: TemplateRef<unknown>): void {
    const account = this.dm.currentUserId();
    const original = message.body?.trim();
    if (!account || !original || !this.canCorrect(message)) return;
    const data: CorrectionDraft = {
      message,
      original,
      account,
      text: signal(original),
      error: signal(null),
      sending: signal(false),
    };
    const ref = this.dialogs.open(template, {
      data,
      autoFocus: 'textarea',
      width: 'min(26rem, calc(100vw - 2rem))',
    });
    data.close = () => ref.close();
  }

  protected async submitCorrection(event: Event, data: CorrectionDraft): Promise<void> {
    event.preventDefault();
    const text = data.text().trim();
    if (
      !text ||
      text === data.original ||
      text.length > DM_LIMITS.correctionMaxLength ||
      data.sending()
    )
      return;
    const current = this.dm.messages().find((message) => message.id === data.message.id);
    if (
      !current ||
      !this.canCorrect(current) ||
      current.body?.trim() !== data.original ||
      data.account !== this.dm.currentUserId() ||
      data.message.conversationId !== this.id()
    ) {
      data.error.set('The original message changed or is no longer available.');
      return;
    }
    data.error.set(null);
    data.sending.set(true);
    try {
      const result = await this.dm.sendCorrection(data.original, text, data.message.id);
      if (result.ok || result.retryClientMsgId) data.close?.();
      else data.error.set(result.reason);
    } catch {
      data.error.set('Couldn’t send the correction. Try again.');
    } finally {
      data.sending.set(false);
    }
  }

  protected async pickReaction(message: DmMessage): Promise<void> {
    if (!this.dm.canReactInActiveThread() || this.dm.pendingReactionIds().has(message.id)) return;
    const account = this.dm.currentUserId();
    const sheet = this.sheets.open<
      MessageActionsSheet,
      MessageActionsSheetData,
      MessageActionChoice
    >(MessageActionsSheet, {
      ariaLabel: 'React to message',
      data: {
        model: signal({
          reactions: this.reactionChoices,
          selectedReaction:
            message.reactions.find((reaction) => reaction.userId === account)?.emoji ?? null,
          actions: [],
        }),
        title: 'React to message',
      },
    });
    const choice = await firstValueFrom(sheet.afterDismissed(), { defaultValue: undefined });
    if (
      choice?.kind === 'reaction' &&
      account === this.dm.currentUserId() &&
      message.conversationId === this.id() &&
      this.dm.canReactInActiveThread()
    ) {
      await this.showResult(this.dm.toggleReaction(message.id, choice.emoji));
    }
  }

  protected startReply(message: DmMessage): void {
    this.dm.startReply(message);
    this.composer()?.focus();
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

  protected leaveCorrection(): void {
    this.correctionMode.set(false);
    this.composer()?.focus();
  }

  protected startEdit(message: DmMessage): void {
    this.dm.startEdit(message);
    this.composer()?.focus();
  }
  protected dismissContext(): void {
    if (this.dm.editingMessage()) this.dm.startEdit(null);
    else this.dm.startReply(null);
  }
  protected async sendText(raw: string): Promise<void> {
    const scope = this.draftScope();
    const original = raw.trim();
    const corrected = this.corrected().trim();
    if (!this.canSend() || !original || (this.correctionMode() && !corrected)) return;
    this.pinned = true;
    const result = await (this.dm.editingMessage()
      ? this.dm.commitEdit(original, this.correctionMode() ? corrected : undefined)
      : this.correctionMode()
        ? this.dm.sendCorrection(original, corrected)
        : this.dm.sendText(original));
    if (scope[0] !== this.dm.currentUserId() || scope[1] !== this.id()) return;
    if (
      (result.ok || result.retryClientMsgId) &&
      (this.draft() === raw || this.draftScope() !== scope)
    ) {
      this.draft.set('');
      this.corrected.set('');
      this.correctionMode.set(false);
    }
  }
  protected async sendGif(gif: GifItem, composer: MessageComposer): Promise<void> {
    this.pinned = true;
    const result = await this.dm.sendGif(gif.url);
    if ((result.ok || result.retryClientMsgId) && composer === this.composer())
      composer.clearSelectedGif();
  }
  protected async decide(accept: boolean): Promise<void> {
    const id = this.id();
    const account = this.dm.currentUserId();
    const result = await (accept ? this.dm.acceptRequest() : this.dm.declineRequest());
    if (!accept && result.ok && id === this.id() && account === this.dm.currentUserId())
      await this.router.navigate(['/chats'], { queryParams: { view: 'requests' } });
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
    const scope = await firstValueFrom(dialog.afterClosed(), { defaultValue: undefined });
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
    const reason = await firstValueFrom(dialog.afterClosed(), { defaultValue: undefined });
    if (reason && account === this.dm.currentUserId() && target === this.id())
      await this.dm.reportMessage(message.id, reason);
  }
  protected async showResult(request: Promise<DmActionResult | void>): Promise<void> {
    const id = this.id();
    const account = this.dm.currentUserId();
    this.error.set(null);
    try {
      const result = await request;
      if (result && !result.ok && id === this.id() && account === this.dm.currentUserId())
        this.error.set(result.reason);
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
    if (scope === 'sending' || scope === 'sent') return;
    const conversation = this.id();
    const account = this.dm.currentUserId();
    this.inviteState.set('sending');
    const result = await this.dm.sendRoomInvite(roomId);
    if (
      conversation === this.id() &&
      account === this.dm.currentUserId() &&
      roomId === this.app.activeRoomId()
    )
      this.inviteState.set(result.ok ? 'sent' : 'failed');
  }
}
