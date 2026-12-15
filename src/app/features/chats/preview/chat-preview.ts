import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormField, form, maxLength } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router } from '@angular/router';
import { PREVIEW_THREADS } from './chat-preview.fixtures';
import {
  MAX_PREVIEW_MESSAGE_LENGTH,
  isConnectedMessage,
  messageLabel,
  previewEntries,
  type InboxFilter,
  type PreviewMessage,
  type PreviewThread,
} from './chat-preview.model';

@Component({
  selector: 'app-chat-preview',
  imports: [FormField, MatButtonModule, MatButtonToggleModule, MatIconModule, MatMenuModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './chat-preview.html',
  styleUrl: './chat-preview.scss',
})
export class ChatPreview {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly history = viewChild<ElementRef<HTMLElement>>('history');
  private readonly threadHeading = viewChild<ElementRef<HTMLElement>>('threadHeading');
  private readonly inboxHeading = viewChild<ElementRef<HTMLElement>>('inboxHeading');
  private readonly composeInput = viewChild<ElementRef<HTMLTextAreaElement>>('composeInput');
  private readonly routeQuery = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  private readonly drafts = signal<Readonly<Record<string, string>>>({});
  private readonly replies = signal<Readonly<Record<string, string>>>({});
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private sequence = 0;

  readonly threads = signal<readonly PreviewThread[]>(PREVIEW_THREADS);
  readonly filter = signal<InboxFilter>('all');
  readonly search = signal('');
  readonly failNextSend = signal(false);
  readonly notice = signal('');
  readonly requestedId = computed(() => this.routeQuery().get('with'));
  readonly active = computed(() => this.threads().find((t) => t.id === this.requestedId()));
  readonly draft = linkedSignal({
    source: () => this.active()?.id ?? '',
    computation: (id) => untracked(() => ({ text: this.drafts()[id] ?? '' })),
  });
  readonly composer = form(this.draft, (field) => {
    maxLength(field.text, MAX_PREVIEW_MESSAGE_LENGTH);
  });

  readonly entries = computed(() =>
    previewEntries(this.threads(), this.filter(), this.search(), this.drafts()),
  );
  readonly unreadCount = computed(
    () => this.threads().filter((t) => !t.request && t.unread > 0).length,
  );
  readonly requestCount = computed(() => this.threads().filter((t) => t.request).length);
  readonly currentReply = computed(() => {
    const id = this.active()?.id;
    return id ? this.replies()[id] : undefined;
  });
  readonly connected = isConnectedMessage;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      for (const timer of this.timers) clearTimeout(timer);
    });
  }

  updateDraft(event?: Event): void {
    const id = this.active()?.id;
    const value = (event?.target as HTMLTextAreaElement | null)?.value ?? this.draft().text;
    if (id) this.drafts.update((all) => ({ ...all, [id]: value }));
  }

  async open(id: string): Promise<void> {
    this.updateDraft();
    if (!(await this.navigate(id))) return;
    this.changeThread(id, (thread) => ({ ...thread, unread: 0 }));
    afterNextRender(
      () => {
        this.threadHeading()?.nativeElement.focus();
        this.scrollToLatest();
      },
      { injector: this.injector },
    );
  }

  async close(restoreFocus = true): Promise<void> {
    const id = this.active()?.id;
    this.updateDraft();
    if (!(await this.navigate(null))) return;
    if (restoreFocus)
      afterNextRender(
        () => {
          const row = id ? this.document.getElementById(`preview-inbox-${id}`) : null;
          (row ?? this.inboxHeading()?.nativeElement)?.focus();
        },
        { injector: this.injector },
      );
  }

  selectFilter(next: InboxFilter): void {
    this.filter.set(next);
  }

  accept(id: string): void {
    this.changeThread(id, (thread) => ({ ...thread, request: false }));
    this.filter.set('all');
    this.notice.set('Request accepted in preview.');
    afterNextRender(() => this.composeInput()?.nativeElement.focus(), { injector: this.injector });
  }

  async decline(id: string): Promise<void> {
    await this.close(false);
    if (this.active()?.id !== id) {
      this.threads.update((threads) => threads.filter((thread) => thread.id !== id));
      this.notice.set('Request declined in preview.');
      afterNextRender(() => this.inboxHeading()?.nativeElement.focus(), {
        injector: this.injector,
      });
    }
  }

  reply(message: PreviewMessage, threadId: string): void {
    this.replies.update((all) => ({
      ...all,
      [threadId]:
        messageLabel(message) === 'Shared a room'
          ? 'Shared a room'
          : messageLabel(message).slice(0, 160),
    }));
    this.composeInput()?.nativeElement.focus();
  }

  clearReply(threadId: string): void {
    this.replies.update((all) => {
      const next = { ...all };
      delete next[threadId];
      return next;
    });
  }

  onComposerKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229)
      return;
    // Keep Enter available for new lines on touch keyboards. Ctrl/⌘+Enter
    // remains an explicit shortcut regardless of the viewport.
    if (
      !event.ctrlKey &&
      !event.metaKey &&
      !this.document.defaultView?.matchMedia('(hover: hover) and (pointer: fine)').matches
    )
      return;
    event.preventDefault();
    this.send();
  }

  send(): void {
    const thread = this.active();
    const text = this.draft().text.trim();
    if (!thread || thread.request || !text || this.composer.text().invalid()) return;
    const message: PreviewMessage = {
      id: `local-${++this.sequence}`,
      author: 'self',
      time: 'Now',
      content: { kind: 'text', text },
      reply: this.currentReply(),
      state: 'pending',
    };
    this.changeThread(thread.id, (entry) => ({ ...entry, messages: [...entry.messages, message] }));
    this.draft.set({ text: '' });
    this.updateDraft();
    this.clearReply(thread.id);
    this.finishLocalSend(thread.id, message.id);
    this.scrollAfterRender();
  }

  retry(id: string, messageId: string): void {
    if (
      this.threads()
        .find((t) => t.id === id)
        ?.messages.find((m) => m.id === messageId)?.state !== 'failed'
    )
      return;
    this.setMessageState(id, messageId, 'pending');
    this.finishLocalSend(id, messageId);
  }

  private finishLocalSend(threadId: string, messageId: string): void {
    const fail = this.failNextSend();
    this.failNextSend.set(false);
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.setMessageState(threadId, messageId, fail ? 'failed' : 'local');
      this.notice.set(fail ? 'Message not sent in preview.' : 'Message added to preview.');
    }, 350);
    this.timers.add(timer);
  }

  private setMessageState(
    threadId: string,
    messageId: string,
    state: PreviewMessage['state'],
  ): void {
    this.changeThread(threadId, (thread) => ({
      ...thread,
      messages: thread.messages.map((message) =>
        message.id === messageId ? { ...message, state } : message,
      ),
    }));
  }

  private changeThread(id: string, apply: (thread: PreviewThread) => PreviewThread): void {
    this.threads.update((threads) =>
      threads.map((thread) => (thread.id === id ? apply(thread) : thread)),
    );
  }

  private navigate(id: string | null): Promise<boolean> {
    return this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { with: id },
      replaceUrl: id === null,
    });
  }

  private scrollAfterRender(): void {
    afterNextRender(() => this.scrollToLatest(), { injector: this.injector });
  }

  private scrollToLatest(): void {
    const viewport = this.history()?.nativeElement;
    if (viewport) viewport.scrollTop = viewport.scrollHeight;
  }
}
