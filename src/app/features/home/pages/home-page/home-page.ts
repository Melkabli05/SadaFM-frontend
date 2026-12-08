import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { sanitizeReturnUrl } from '../../../../core/auth/auth.utils';
import { IdentityStore } from '../../../../core/auth/identity';
import { SessionExpiryHandler } from '../../../../core/http/session-expiry';
import { PwaService } from '../../../../core/services/pwa';
import { ThemeService } from '../../../../core/services/theme';
import { VoiceRoomDto } from '../../../../shared/models/voice-room.model';
import {
  EASE_EDITORIAL,
  GREETING_INTERVAL_MS,
  ROOM_CYCLE_INTERVAL_MS,
} from '../../constants/home.constants';
import { HomeStore } from '../../store/home.store';

@Component({
  selector: 'app-home-page',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatTooltipModule],
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePage {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly store = inject(HomeStore);
  readonly identity = inject(IdentityStore);
  readonly theme = inject(ThemeService);
  readonly pwa = inject(PwaService);
  readonly sessionExpiry = inject(SessionExpiryHandler);
  readonly activeRoomId = this.store.activeRoomId;

  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  readonly isAuthCallback = computed(
    () => this.queryParams().has('code') && this.queryParams().has('state'),
  );
  readonly nextTarget = computed(() => sanitizeReturnUrl(this.queryParams().get('next'), '/rooms'));
  readonly authBusy = computed(() => this.identity.isLoading() || this.isAuthCallback());

  readonly themeToggleLabel = computed(() =>
    this.theme.isDark() ? 'Switch to light mode' : 'Switch to dark mode',
  );

  private readonly liveStripRef = viewChild<ElementRef<HTMLElement>>('liveStrip');
  private redirected = false;
  private greetingTimer: number | null = null;
  private roomTimer: number | null = null;

  readonly greetings = this.store.greetings;
  readonly greetingIndex = this.store.greetingIndex;
  readonly selectedRoomIndex = this.store.selectedRoomIndex;
  readonly autoCyclePaused = this.store.autoCyclePaused;

  readonly rooms = this.store.rooms;
  readonly activeGreeting = this.store.activeGreeting;
  readonly liveSummary = this.store.liveSummary;
  readonly selectedRoom = this.store.selectedRoom;
  readonly selectedRoomMeta = this.store.selectedRoomMeta;
  readonly activeCounterLabel = this.store.activeCounterLabel;

  constructor() {
    effect(() => {
      if (this.identity.isLoading() || !this.identity.isAuthenticated()) return;
      const target = this.nextTarget();
      untracked(() => {
        if (this.redirected) return;
        this.redirected = true;
        void this.router.navigateByUrl(target, { replaceUrl: true });
      });
    });

    this.destroyRef.onDestroy(() => {
      this.sessionExpiry.clear();
      this.stopCycling();
    });

    afterNextRender(() => {
      this.startCycling();
    });
  }

  ionViewWillEnter(): void {
    this.startCycling();
  }

  ionViewWillLeave(): void {
    this.stopCycling();
  }

  cycleRoom(): void {
    if (this.store.cycleRoom(true)) {
      this.animateLiveStrip();
    }
  }

  cycleGreeting(): void {
    this.store.cycleGreeting();
  }

  private startCycling(): void {
    if (
      this.greetingTimer !== null ||
      this.roomTimer !== null ||
      typeof window === 'undefined' ||
      this.prefersReducedMotion()
    ) {
      return;
    }
    this.greetingTimer = window.setInterval(() => this.cycleGreeting(), GREETING_INTERVAL_MS);
    this.roomTimer = window.setInterval(() => {
      if (this.autoCyclePaused()) return;
      if (this.store.cycleRoom(false)) this.animateLiveStrip();
    }, ROOM_CYCLE_INTERVAL_MS);
  }

  private stopCycling(): void {
    if (this.greetingTimer !== null) window.clearInterval(this.greetingTimer);
    if (this.roomTimer !== null) window.clearInterval(this.roomTimer);
    this.greetingTimer = null;
    this.roomTimer = null;
  }

  onPrimaryMagnetMove(event: PointerEvent): void {
    if (this.prefersReducedMotion() || event.pointerType !== 'mouse') return;
    const target = event.currentTarget;
    if (!(target instanceof HTMLElement)) return;
    const rect = target.getBoundingClientRect();
    const dx = ((event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * 3.5;
    const dy = ((event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * 2.5;
    target.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
  }

  onPrimaryMagnetLeave(event: PointerEvent): void {
    const target = event.currentTarget;
    if (!(target instanceof HTMLElement)) return;
    target.style.transform = '';
  }

  enterRooms(): void {
    if (this.authBusy()) return;
    const target = this.nextTarget();
    if (this.identity.isAuthenticated()) {
      void this.router.navigateByUrl(target);
      return;
    }
    this.identity.signIn('login', target);
  }

  openStartRoom(): void {
    if (this.authBusy()) return;
    if (!this.identity.isAuthenticated()) {
      this.identity.signIn('login', '/rooms?action=start');
      return;
    }
    this.store.openStartRoom(this.destroyRef);
  }

  joinRoom(room: VoiceRoomDto): void {
    if (this.authBusy()) return;
    if (!this.identity.isAuthenticated()) {
      this.identity.signIn('login', `/room/${room.id}`);
      return;
    }
    void this.router.navigate(['/room', room.id]);
  }

  readonly showInstallCta = this.pwa.canInstall;

  onInstallApp(): void {
    this.pwa.promptInstall();
  }

  private prefersReducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  private supportsWebAnimations(): boolean {
    return typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';
  }

  private animateLiveStrip(): void {
    if (this.prefersReducedMotion() || !this.supportsWebAnimations()) return;
    const strip = this.liveStripRef()?.nativeElement;
    if (!strip) return;
    strip.animate(
      { opacity: [0.25, 1], transform: ['translateY(6px)', 'translateY(0)'] },
      { duration: 280, easing: EASE_EDITORIAL },
    );
  }
}
