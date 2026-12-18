import { afterNextRender, Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { sanitizeReturnUrl } from '../../../../core/auth/auth.utils';
import { IdentityStore } from '../../../../core/auth/identity';
import { SessionExpiryHandler } from '../../../../core/http/session-expiry';
import { PwaService } from '../../../../core/services/pwa';
import { ThemeService } from '../../../../core/services/theme';
import { VoiceRoomDto } from '../../../../shared/models/voice-room.model';
import { GREETING_INTERVAL_MS } from '../../constants/home.constants';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { HomeStore } from '../../store/home.store';

@Component({
  selector: 'app-home-page',
  imports: [RouterLink, MatButtonModule, MatIconModule, AppButton],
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

  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  private redirected = false;

  readonly isAuthCallback = computed(
    () => this.queryParams().has('code') && this.queryParams().has('state'),
  );
  readonly nextTarget = computed(() => sanitizeReturnUrl(this.queryParams().get('next'), '/rooms'));
  // Only the Auth0 callback disables entry actions. Gating on isLoading made
  // Sign in dead while the background session check was still running.
  readonly authBusy = computed(() => this.isAuthCallback());
  readonly themeToggleLabel = computed(() =>
    this.theme.isDark() ? 'Switch to light mode' : 'Switch to dark mode',
  );

  readonly activeRoomId = this.store.activeRoomId;
  readonly rooms = this.store.rooms;
  readonly greetings = this.store.greetings;
  readonly motionPaused = signal(false);
  readonly greetingHovered = signal(false);
  readonly greetingFocused = signal(false);
  readonly activeGreeting = this.store.activeGreeting;
  readonly liveSummary = this.store.liveSummary;
  readonly selectedRoom = this.store.selectedRoom;
  readonly selectedRoomMeta = this.store.selectedRoomMeta;
  readonly activeCounterLabel = this.store.activeCounterLabel;
  readonly showInstallCta = this.pwa.canInstall;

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
    this.destroyRef.onDestroy(() => this.sessionExpiry.clear());

    afterNextRender(() => {
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
      const timer = window.setInterval(() => {
        if (document.hidden || reducedMotion.matches || this.motionPaused() ||
            this.greetingHovered() || this.greetingFocused()) return;
        this.cycleGreeting();
      }, GREETING_INTERVAL_MS);
      this.destroyRef.onDestroy(() => window.clearInterval(timer));
    });
  }

  toggleMotion(): void {
    this.motionPaused.update(paused => !paused);
  }

  cycleRoom(): void {
    this.store.cycleRoom(true);
  }

  cycleGreeting(): void {
    this.store.cycleGreeting();
  }

  enterRooms(): void {
    if (this.authBusy() || !this.pwa.isOnline()) return;
    const target = this.nextTarget();
    if (this.identity.isAuthenticated()) {
      void this.router.navigateByUrl(target);
    } else {
      this.identity.signIn('login', target);
    }
  }

  openStartRoom(): void {
    if (this.authBusy() || !this.pwa.isOnline()) return;
    if (!this.identity.isAuthenticated()) {
      this.identity.signIn('login', '/rooms?action=start');
      return;
    }
    this.store.openStartRoom(this.destroyRef);
  }

  joinRoom(room: VoiceRoomDto): void {
    if (this.authBusy() || !this.pwa.isOnline()) return;
    if (!this.identity.isAuthenticated()) {
      this.identity.signIn('login', `/room/${room.id}`);
      return;
    }
    void this.router.navigate(['/room', room.id]);
  }

  onInstallApp(): void {
    this.pwa.promptInstall();
  }
}
