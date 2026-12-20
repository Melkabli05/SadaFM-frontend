import { BreakpointObserver } from '@angular/cdk/layout';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  ElementRef,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { MatSidenavModule } from '@angular/material/sidenav';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { ChatsAvailability } from '../../core/services/chats-availability';
import { AppStore } from '../../core/store/app.store';
import { GoogleAnalyticsService } from '../../core/services/google-analytics';
import { ensureFlagIconsStylesheet } from '../../core/utils/flag-icons-loader';
import { MessagingAttentionService } from '../../features/notifications/data-access/messaging-attention.service';
import { MessagingNoticeBanner } from '../../features/notifications/ui/messaging-notice-banner';
import { NotificationsStore } from '../../features/notifications/store/notifications.store';
import { NotificationInbox } from '../../features/notifications/ui/notification-inbox/notification-inbox';
import { RoomsStore } from '../../features/rooms/store/rooms.store';
import type { AppView } from '../models/layout.model';
import { AudioRecoveryBanner } from '../ui/audio-recovery-banner/audio-recovery-banner';
import { InRoomBanner } from '../ui/inroom-banner/inroom-banner';
import { MobileTabbar } from '../ui/mobile-tabbar/mobile-tabbar';
import { Sidebar } from '../ui/sidebar/sidebar';

@Component({
  selector: 'app-main-layout',
  imports: [
    RouterOutlet,
    NgTemplateOutlet,
    MatIconModule,
    MatSidenavModule,
    Sidebar,
    MobileTabbar,
    InRoomBanner,
    AudioRecoveryBanner,
    NotificationInbox,
    MessagingNoticeBanner,
  ],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.scss',
})
export class MainLayout {
  readonly app = inject(AppStore);
  readonly chats = inject(ChatsAvailability);
  readonly roomsStore = inject(RoomsStore);
  readonly notificationsStore = inject(NotificationsStore);
  readonly attention = inject(MessagingAttentionService);
  private readonly document = inject(DOCUMENT);
  private readonly breakpointObserver = inject(BreakpointObserver);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly analytics = inject(GoogleAnalyticsService);
  private readonly mainContent = viewChild<ElementRef<HTMLElement>>('mainContent');
  private tutorialBeginReported = false;

  private readonly navigationBars = viewChildren(MobileTabbar, { read: ElementRef<HTMLElement> });
  readonly mobileNavHeight = signal<string | null>(null);
  readonly roomsNavTucked = signal(false);
  readonly chatViewportHeight = signal<string | null>(null);

  readonly isPhoneViewport = toSignal(
    this.breakpointObserver.observe('(max-width: 767px)').pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  readonly isWideDesktopViewport = toSignal(
    this.breakpointObserver.observe('(min-width: 80rem)').pipe(map((state) => state.matches)),
    { initialValue: false },
  );

  private readonly notificationsDrawerOpenState = signal(false);
  private readonly notificationsDrawerMountedState = signal(false);
  readonly showNotificationsDrawer = computed(
    () => !this.isPhoneViewport() && this.notificationsDrawerOpenState(),
  );
  readonly renderNotificationsDrawer = computed(
    () => !this.isPhoneViewport() && this.notificationsDrawerMountedState(),
  );
  readonly notificationsDrawerMode = computed<'side' | 'over'>(() =>
    this.isWideDesktopViewport() ? 'side' : 'over',
  );
  readonly notificationsDrawerHasBackdrop = computed(() => !this.isWideDesktopViewport());

  private readonly currentUrl = computed(() => {
    const finalUrl = this.router.lastSuccessfulNavigation()?.finalUrl;
    return finalUrl ? this.router.serializeUrl(finalUrl) : this.router.url;
  });
  private readonly routePath = computed(() => this.currentUrl().split(/[?#]/, 1)[0] ?? '');
  readonly focusedChat = computed(
    () =>
      this.routePath().startsWith('/chats/') ||
      (this.routePath() === '/chats' &&
        this.router.parseUrl(this.currentUrl()).queryParamMap.has('recipientId')),
  );
  readonly activeView = computed<AppView>(() => {
    const seg = this.routePath().replace(/^\/+/, '').split('/')[0] ?? '';
    return seg === 'room' ||
      seg === 'people' ||
      seg === 'chats' ||
      seg === 'notifications' ||
      seg === 'profile'
      ? seg
      : 'rooms';
  });

  constructor() {
    effect((onCleanup) => {
      const win = this.document.defaultView;
      if (
        !win ||
        !this.isPhoneViewport() ||
        this.routePath() !== '/rooms' ||
        this.app.inRoom() ||
        this.app.needsOnboarding() ||
        this.app.startRoomOpening()
      )
        return;

      const listeners = new AbortController();
      const signal = listeners.signal;
      const passive = { passive: true, signal };
      let frame = 0;
      let gestureUntil = 0;
      let previous = win.scrollY;
      let travel = 0;
      const reveal = () => {
        gestureUntil = 0;
        travel = 0;
        this.roomsNavTucked.set(false);
      };
      const markGesture = () => {
        if (win.performance.now() >= gestureUntil) travel = 0;
        gestureUntil = win.performance.now() + 650;
      };
      win.addEventListener(
        'wheel',
        (event) => {
          if (!event.ctrlKey) markGesture();
        },
        passive,
      );
      win.addEventListener(
        'touchmove',
        (event) => {
          if (event.touches.length === 1) markGesture();
        },
        passive,
      );
      win.addEventListener(
        'keydown',
        (event) => {
          if (
            ['Tab', 'Home', 'End', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', ' '].includes(
              event.key,
            )
          )
            reveal();
        },
        { signal },
      );
      this.document.addEventListener(
        'focusin',
        (event) => {
          if ((event.target as Element | null)?.closest('.mobile-tab-nav')) reveal();
        },
        { signal },
      );
      win.addEventListener(
        'scroll',
        () => {
          if (frame) return;
          frame = win.requestAnimationFrame(() => {
            frame = 0;
            const max = Math.max(
              0,
              (this.document.scrollingElement?.scrollHeight ?? 0) - win.innerHeight,
            );
            const y = Math.max(0, Math.min(max, win.scrollY));
            const delta = y - Math.min(previous, max);
            previous = y;
            if (y <= 16 || max < (this.roomsNavTucked() ? 72 : 160)) {
              travel = 0;
              this.roomsNavTucked.set(false);
              return;
            }
            if (
              !delta ||
              win.performance.now() >= gestureUntil ||
              this.document.activeElement?.closest('.mobile-tab-nav') ||
              this.document.querySelector('mat-dialog-container, mat-bottom-sheet-container')
            )
              return;
            travel = Math.sign(delta) === Math.sign(travel) ? travel + delta : delta;
            if (travel >= 56) this.roomsNavTucked.set(true);
            else if (travel <= -20) this.roomsNavTucked.set(false);
          });
        },
        passive,
      );
      onCleanup(() => {
        listeners.abort();
        win.cancelAnimationFrame(frame);
        this.roomsNavTucked.set(false);
      });
    });
    effect((onCleanup) => {
      const nav = this.navigationBars()[0]?.nativeElement;
      if (!nav) {
        this.mobileNavHeight.set(null);
        return;
      }
      const measure = () =>
        this.mobileNavHeight.set(`${Math.ceil(nav.getBoundingClientRect().height)}px`);
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(nav);
      onCleanup(() => observer.disconnect());
    });
    this.destroyRef.onDestroy(() => this.attention.updateContext(null));
    afterNextRender(() => {
      ensureFlagIconsStylesheet(this.document);
      const viewport = this.document.defaultView?.visualViewport;
      if (viewport) {
        const resizeChatViewport = () =>
          this.chatViewportHeight.set(
            viewport.scale === 1 ? `${Math.round(viewport.height)}px` : null,
          );
        resizeChatViewport();
        viewport.addEventListener('resize', resizeChatViewport, {
          passive: true,
        });
        this.destroyRef.onDestroy(() => viewport.removeEventListener('resize', resizeChatViewport));
      }
      this.roomsStore.ensureLoaded();
      let previousPath = this.router.url.split(/[?#]/, 1)[0];
      this.router.events
        .pipe(
          filter((event): event is NavigationEnd => event instanceof NavigationEnd),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe(({ urlAfterRedirects }) => {
          const path = urlAfterRedirects.split(/[?#]/, 1)[0];
          const changed = path !== previousPath;
          previousPath = path;
          if (
            changed &&
            !urlAfterRedirects.includes('#') &&
            (this.isPhoneViewport() || path !== '/notifications') &&
            !this.showNotificationsDrawer() &&
            !this.document.querySelector('mat-dialog-container, mat-bottom-sheet-container')
          ) {
            this.mainContent()?.nativeElement.focus({ preventScroll: true });
          }
        });
    });
    effect(() => {
      if (
        this.app.needsOnboarding() &&
        this.activeView() !== 'profile' &&
        this.activeView() !== 'room'
      ) {
        // The redirect effect can re-run while onboarding is still open
        // (e.g. the user navigates away from /profile); the tutorial only
        // begins once per app session.
        if (!this.tutorialBeginReported) {
          this.tutorialBeginReported = true;
          this.analytics.sendEvent('tutorial_begin');
        }
        void this.router.navigate(['/profile']);
      }
    });
    effect(() => {
      if (this.isPhoneViewport()) {
        untracked(() => {
          this.notificationsDrawerOpenState.set(false);
          this.notificationsDrawerMountedState.set(false);
        });
      } else if (this.activeView() === 'notifications' && !this.app.needsOnboarding()) {
        untracked(() => {
          this.notificationsDrawerMountedState.set(true);
          this.notificationsDrawerOpenState.set(true);
          void this.router.navigate(['/rooms'], { replaceUrl: true });
        });
      }
    });
    effect(() => {
      if (this.app.needsOnboarding() || !this.chats.available()) {
        this.attention.updateContext(null);
        return;
      }
      const [, view, thread] = this.routePath().split('/');
      const conversationId = view === 'chats' && thread ? thread : undefined;
      const roomRoute = !!thread && (view === 'room' || view === 'rooms');
      this.attention.updateContext({
        surface: roomRoute
          ? 'ROOM'
          : view !== 'chats'
            ? 'OTHER'
            : this.focusedChat()
              ? 'CHAT'
              : 'INBOX',
        ...(conversationId ? { conversationId } : {}),
        voice: this.app.activeRoomMicOn() ? 'SPEAKING' : this.app.inRoom() ? 'LISTENING' : 'NONE',
      });
    });
    effect(() => {
      this.notificationsStore.syncLiveRooms(
        this.roomsStore.alertLiveRooms(),
        this.roomsStore.closedRoomIds(),
      );
    });
    effect(() => {
      this.notificationsStore.syncActiveRoom(this.app.activeRoomId());
      const state = this.app.voiceRoomConnection();
      this.notificationsStore.syncRoomTransition(
        state.status === 'joining' ? state.roomId : null,
        'unavailableRoomId' in state ? (state.unavailableRoomId ?? null) : null,
      );
    });
  }

  skipToMain(event: MouseEvent): void {
    const main = this.mainContent()?.nativeElement;
    if (!main) return;
    event.preventDefault();
    main.focus();
  }

  toggleSidebar(): void {
    this.app.toggleSidebar();
  }

  toggleNotificationsDrawer(): void {
    if (this.isPhoneViewport()) {
      return;
    }
    if (this.notificationsDrawerOpenState()) {
      this.closeNotificationsDrawer();
    } else {
      this.notificationsDrawerMountedState.set(true);
      this.notificationsDrawerOpenState.set(true);
    }
  }

  closeNotificationsDrawer(): void {
    this.notificationsDrawerOpenState.set(false);
  }

  onNotificationsDrawerClosed(): void {
    if (!this.notificationsDrawerOpenState()) {
      this.notificationsDrawerMountedState.set(false);
    }
  }

  onOpenStartRoom(): void {
    this.app.openStartRoom(this.destroyRef);
  }

  onBackToRoom(): void {
    this.app.backToRoom(this.destroyRef);
  }

  onOpenHostProfile(): void {
    this.app.openActiveRoomHostProfile(this.destroyRef);
  }

  onToggleActiveMic(): void {
    this.app.toggleActiveRoomMic();
  }

  onLeaveActiveRoom(): void {
    this.app.leaveActiveRoom(this.destroyRef);
  }

  onResumeActiveAudio(): void {
    this.app.resumeActiveRoomAudio();
  }
}
