import {
  afterRenderEffect,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  Injectable,
  type Signal,
  signal,
} from '@angular/core';
import type { DiscussionMessage } from '../models/live-room.model';
import {
  canScrollChat,
  formatLatestMessagesLabel,
  isNearChatBottom,
  resolveScrollPillState,
} from '../utils/chat-scroll.utils';

export interface ChatScrollSources {
  readonly scrollEl: Signal<ElementRef<HTMLDivElement> | undefined>;
  readonly messages: Signal<readonly DiscussionMessage[]>;
  readonly loading: Signal<boolean>;
  readonly chatError: Signal<boolean>;
}

@Injectable()
export class RoomChatScrollController {
  private readonly destroyRef = inject(DestroyRef);

  readonly showNewMessagesPill = signal(false);
  readonly unreadCount = signal(0);
  readonly isScrolledAway = signal(false);
  readonly latestMessagesLabel = computed(() => formatLatestMessagesLabel(this.unreadCount()));

  private scrollElSignal: Signal<ElementRef<HTMLDivElement> | undefined> | null = null;
  private hasInitialScrolled = false;
  private lastMessageCount = 0;
  private lastBottomMessageId: string | null = null;
  private isAutoScrolling = false;
  private lastScrollTop = 0;
  private autoScrollTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingThreadAnchor: { readonly el: HTMLElement; readonly top: number } | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.clearAutoScroll());
  }

  bind(sources: ChatScrollSources): void {
    this.scrollElSignal = sources.scrollEl;

    effect((onCleanup) => {
      const el = sources.scrollEl()?.nativeElement;
      if (!el || typeof ResizeObserver === 'undefined') return;
      const viewport = new ResizeObserver(() => {
        // The dock follows the native keyboard. Keep following the latest only
        // for readers already there; let the browser anchor an older comment.
        if (el.clientHeight > 0 && !this.isScrolledAway()) {
          el.scrollTop = el.scrollHeight;
          this.lastScrollTop = el.scrollTop;
        }
      });
      viewport.observe(el);
      onCleanup(() => viewport.disconnect());
    });

    afterRenderEffect({
      earlyRead: () => {
        const list = sources.messages();
        if (list.length === 0 && (sources.loading() || sources.chatError())) return null;
        const scrollEl = sources.scrollEl()?.nativeElement;
        if (!scrollEl) return null;
        const metrics = {
          scrollTop: scrollEl.scrollTop,
          scrollHeight: scrollEl.scrollHeight,
          clientHeight: scrollEl.clientHeight,
        };
        const latest = list.at(-1);
        return {
          scrollEl,
          bottom: metrics.scrollHeight,
          nearBottom: isNearChatBottom(metrics),
          scrollable: canScrollChat(metrics),
          messageCount: list.length,
          lastMessageId: latest?.id ?? null,
        };
      },
      write: (readResult) => {
        const snapshot = readResult();
        if (!snapshot) return;

        const { scrollEl, bottom, nearBottom, scrollable, messageCount, lastMessageId } = snapshot;

        if (this.pendingThreadAnchor) {
          const { el, top } = this.pendingThreadAnchor;
          this.pendingThreadAnchor = null;
          if (el.isConnected) {
            const deltaY = el.getBoundingClientRect().top - top;
            if (Math.abs(deltaY) > 1) {
              scrollEl.scrollTop += deltaY;
              this.lastScrollTop = scrollEl.scrollTop;
            }
          }
        }

        const delta = Math.max(0, messageCount - this.lastMessageCount);
        const appended =
          delta > 0 || (lastMessageId !== null && lastMessageId !== this.lastBottomMessageId);
        this.lastMessageCount = messageCount;
        this.lastBottomMessageId = lastMessageId;

        if (!this.hasInitialScrolled) {
          this.hasInitialScrolled = true;
          scrollEl.scrollTop = bottom;
          this.lastScrollTop = scrollEl.scrollTop;
          this.showNewMessagesPill.set(false);
          this.unreadCount.set(0);
          this.isScrolledAway.set(false);
        } else if (appended && (nearBottom || this.isAutoScrolling)) {
          // Scroll to the post-render height, not the pre-render `bottom`
          // captured in earlyRead: the new message(s) grew the list, so the
          // old target stops short — most visible with tall/GIF messages.
          this.startProgrammaticScrollToBottom(scrollEl);
        } else if (appended) {
          this.showNewMessagesPill.set(true);
          this.unreadCount.update((count) => count + Math.max(1, delta));
          this.isScrolledAway.set(scrollable && !nearBottom);
        } else if (!scrollable) {
          this.showNewMessagesPill.set(false);
          this.unreadCount.set(0);
          this.isScrolledAway.set(false);
          this.clearAutoScroll();
        } else {
          this.isScrolledAway.set(!nearBottom);
        }
      },
    });
  }

  captureThreadAnchor(el: HTMLElement): void {
    this.pendingThreadAnchor = { el, top: el.getBoundingClientRect().top };
  }

  scrollToLatest(): void {
    const scrollEl = this.scrollElSignal?.()?.nativeElement;
    if (scrollEl) {
      this.startProgrammaticScrollToBottom(scrollEl);
    } else {
      this.showNewMessagesPill.set(false);
      this.unreadCount.set(0);
    }
  }

  onMediaLoad(): void {
    const scrollEl = this.scrollElSignal?.()?.nativeElement;
    if (!scrollEl) return;
    const metrics = {
      scrollTop: scrollEl.scrollTop,
      scrollHeight: scrollEl.scrollHeight,
      clientHeight: scrollEl.clientHeight,
    };
    if (this.isAutoScrolling || isNearChatBottom(metrics, 160)) {
      this.startProgrammaticScrollToBottom(scrollEl);
    }
  }

  onScroll(): void {
    const scrollEl = this.scrollElSignal?.()?.nativeElement;
    if (!scrollEl) return;
    const metrics = {
      scrollTop: scrollEl.scrollTop,
      scrollHeight: scrollEl.scrollHeight,
      clientHeight: scrollEl.clientHeight,
    };
    const next = resolveScrollPillState({
      metrics,
      previousScrollTop: this.lastScrollTop,
      isAutoScrolling: this.isAutoScrolling,
      currentUnreadCount: this.unreadCount(),
    });
    this.lastScrollTop = scrollEl.scrollTop;
    this.showNewMessagesPill.set(next.showPill);
    this.unreadCount.set(next.unreadCount);
    this.isScrolledAway.set(
      !next.isAutoScrolling && canScrollChat(metrics) && !isNearChatBottom(metrics, 80),
    );
    if (!next.isAutoScrolling) {
      this.clearAutoScroll();
    }
  }

  private startProgrammaticScrollToBottom(el: HTMLDivElement, bottom = el.scrollHeight): void {
    this.showNewMessagesPill.set(false);
    this.unreadCount.set(0);
    this.isScrolledAway.set(false);
    this.isAutoScrolling = true;
    if (this.autoScrollTimer !== null) {
      clearTimeout(this.autoScrollTimer);
    }
    this.autoScrollTimer = setTimeout(() => {
      this.autoScrollTimer = null;
      this.isAutoScrolling = false;
    }, 650);
    this.scrollToBottomSmooth(el, bottom);
  }

  private clearAutoScroll(): void {
    this.isAutoScrolling = false;
    if (this.autoScrollTimer !== null) {
      clearTimeout(this.autoScrollTimer);
      this.autoScrollTimer = null;
    }
  }

  private scrollToBottomSmooth(el: HTMLDivElement, bottom = el.scrollHeight): void {
    if (typeof el.scrollTo === 'function') {
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el.scrollTo({ top: bottom, behavior: reduced ? 'instant' : 'smooth' });
    } else {
      el.scrollTop = bottom;
    }
  }
}
