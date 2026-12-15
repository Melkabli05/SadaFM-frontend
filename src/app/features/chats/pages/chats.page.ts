import { DOCUMENT, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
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
import { MatDialog } from '@angular/material/dialog';
import { catchError, firstValueFrom, of } from 'rxjs';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  MESSAGE_MAX_LENGTH,
  type ReportReason,
  type ContactPolicy,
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

@Component({
  selector: 'app-chats-page',
  imports: [
    DatePipe,
    EmptyState,
    CdkTextareaAutosize,
    MatProgressBarModule,
    CountBadge,
    UserAvatar,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
  ],
  templateUrl: './chats.page.html',
  styleUrl: './chats.page.scss',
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
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly doc = inject(DOCUMENT);
  private readonly params = toSignal(this.route.paramMap);
  private readonly query = toSignal(this.route.queryParamMap);
  private readonly log = viewChild<ElementRef<HTMLElement>>('history');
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
    displayLanguageName(
      this.conversation()?.participant?.nativeLanguage ?? this.recipientProfile()?.nativeLanguage,
    ),
  );
  readonly conversationStarters = [
    'Hi! Would you like to practise together?',
    'What language are you working on?',
  ];
  readonly messageRows = computed(() => groupMessages(this.store.messages()));
  readonly enteringMessage = signal<string | null>(null);
  readonly requestsView = computed(() => this.query()?.get('view') === 'requests');
  readonly focused = computed(() => Boolean(this.id() || this.recipient()));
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
  readonly draftStart = signal('');
  readonly starting = this.store.starting;
  readonly deciding = signal(false);
  readonly reportNotice = signal('');
  private starterDraft: string | null = null;
  readonly showStarters = signal(true);
  readonly unseen = signal(false);
  readonly offline = signal(this.doc.defaultView?.navigator.onLine === false);
  readonly maxLength = MESSAGE_MAX_LENGTH;
  readonly canSend = computed(
    () => this.store.activeStatus() === 'ACTIVE' && this.store.privacy()?.eligible === true,
  );
  private composing = false;
  private previous: string | null = null;
  private newest: string | undefined;
  private anchor: { element: HTMLElement; top: number } | null = null;
  private docking = true;

  constructor() {
    this.store.bindAccount(this.availability.accountId);
    effect(() => {
      const revision = this.stream.messagingRefresh();
      if (revision > 0 && this.availability.accountId()) {
        untracked(() => this.store.onSync());
      }
    });
    effect(() => {
      const id = this.store.accountId() ? this.id() : null;
      untracked(() => this.store.open(id));
    });
    effect(() => {
      this.recipient();
      this.store.accountId();
      this.draftStart.set('');
      this.starterDraft = null;
      this.showStarters.set(true);
      this.reportNotice.set('');
    });
    afterRenderEffect(() => {
      const current = this.id() ?? this.recipient();
      const entries = this.store.messages(),
        el = this.log()?.nativeElement;
      if (current !== this.previous) {
        this.previous = current;
        this.docking = true;
        this.newest = undefined;
        this.enteringMessage.set(null);
        this.anchor = null;
        this.unseen.set(false);
        this.heading()?.nativeElement.focus({ preventScroll: true });
      }
      if (!el || !this.id()) return;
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
    const person = await firstValueFrom(openChatsRecipientPicker(this.dialog, this.breakpoints));
    if (!person || this.destroyRef.destroyed || account !== this.store.accountId()) return;
    const existing = this.store
      .inbox()
      .find((row) => row.participant.id === person.id && row.status !== 'RESTRICTED');
    if (existing) {
      void this.router.navigate(['/chats', existing.conversationId]);
      return;
    }
    void this.router.navigate(['/chats'], {
      queryParams: { recipientId: person.id },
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
  onScroll(el: HTMLElement): void {
    this.docking = el.scrollHeight - el.clientHeight - el.scrollTop <= 64;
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
    if (!this.docking || this.doc.visibilityState !== 'visible' || !this.canSend()) return;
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
  setComposing(value: boolean): void {
    this.composing = value;
  }
  key(event: KeyboardEvent, isStart = false): void {
    if (
      event.key !== 'Enter' ||
      event.shiftKey ||
      this.composing ||
      event.isComposing ||
      event.keyCode === 229
    )
      return;
    event.preventDefault();
    if (isStart) void this.start();
    else this.send();
  }
  setStartDraft(value: string): void {
    this.draftStart.set(value);
    this.showStarters.set(!value.trim() || value === this.starterDraft);
  }

  useStarter(value: string): void {
    this.starterDraft = value;
    this.setStartDraft(value);
    this.startComposer()?.nativeElement.focus();
  }

  private readonly startComposer = viewChild<ElementRef<HTMLTextAreaElement>>('startComposer');

  send(): void {
    if (this.offline() || !this.canSend() || this.composing || !this.store.draft().trim()) return;
    this.docking = true;
    this.unseen.set(false);
    void this.store.send();
  }
  async start(): Promise<void> {
    const recipient = this.recipient(),
      text = this.draftStart().trim(),
      account = this.store.accountId();
    if (
      this.offline() ||
      !recipient ||
      !text ||
      this.starting() ||
      this.composing ||
      this.store.privacy()?.eligible !== true
    )
      return;
    const result = await this.store.start(recipient, text);
    if (result && this.recipient() === recipient && this.store.accountId() === account) {
      void this.router.navigate(['/chats', result.conversationId]);
    }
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
