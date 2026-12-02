import { BreakpointObserver } from '@angular/cdk/layout';
import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';
import { ToastNotifier } from '../../core/services/toast-notifier';
import { AppStore } from '../../core/store/app.store';
import { ensureFlagIconsStylesheet } from '../../core/utils/flag-icons-loader';
import { NotificationsStore } from '../../features/notifications/store/notifications.store';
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
    MatButtonModule,
    MatIconModule,
    Sidebar,
    MobileTabbar,
    InRoomBanner,
    AudioRecoveryBanner,
  ],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.scss',
})
export class MainLayout {
  readonly app = inject(AppStore);
  readonly roomsStore = inject(RoomsStore);
  readonly notificationsStore = inject(NotificationsStore);
  private readonly document = inject(DOCUMENT);
  private readonly breakpointObserver = inject(BreakpointObserver);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastNotifier, { optional: true });

  readonly isPhoneViewport = toSignal(
    this.breakpointObserver.observe('(max-width: 767px)').pipe(map((state) => state.matches)),
    { initialValue: false },
  );

  readonly activeView = computed<AppView>(() => {
    const finalUrl = this.router.lastSuccessfulNavigation()?.finalUrl;
    const url = finalUrl ? this.router.serializeUrl(finalUrl) : this.router.url;
    const path = (url.split('?')[0] ?? '').split('#')[0] ?? '';
    const seg = path.replace(/^\/+/, '').split('/')[0] ?? '';
    return seg === 'room' || seg === 'people' || seg === 'notifications' || seg === 'profile'
      ? seg
      : 'rooms';
  });

  constructor() {
    afterNextRender(() => {
      ensureFlagIconsStylesheet(this.document);
      this.roomsStore.ensureLoaded();
    });
    effect(() => {
      if (this.app.needsOnboarding() && this.activeView() !== 'profile') {
        void this.router.navigate(['/profile']);
      }
    });
  }

  toggleSidebar(): void {
    this.app.toggleSidebar();
  }

  onOpenStartRoom(): void {
    this.app.openStartRoom(this.destroyRef);
  }

  onBackToRoom(): void {
    this.app.backToRoom(this.destroyRef);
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

  onDismissIosNotice(): void {
    this.app.dismissIosBackgroundNotice();
  }

  onEnablePushFromBanner(): void {
    this.notificationsStore.enablePushFromClick((ok) => {
      if (ok) {
        this.toast?.show('Live alerts enabled.');
      } else if (this.notificationsStore.pushCapability() === 'denied') {
        this.toast?.show('Notifications are blocked in your browser settings.');
      }
    });
  }
}
