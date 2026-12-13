import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import type {
  NewFollowerNotice,
  SocialStatsResponse,
  UserProfileResponse,
} from '../../../../core/auth/auth.models';
import {
  PROFILE_AVATAR_ACCEPTED_TYPES,
  PROFILE_AVATAR_MAX_BYTES,
} from '../../constants/profile.constants';
import type { ProfileConnectionList } from '../../models/profile.model';
import { validateAvatarFileSignature } from '../../utils/avatar-file.utils';
import {
  displayCountryName,
  displayLanguageName,
  formatFollowerLabel,
  formatFollowingLabel,
  profileInitials,
} from '../../utils/profile-format.utils';

@Component({
  selector: 'app-profile-header',
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule, RouterLink],
  templateUrl: './profile-header.html',
  styleUrl: './profile-header.scss',
})
export class ProfileHeader {
  private readonly destroyRef = inject(DestroyRef);
  private readonly fileInputRef = viewChild<ElementRef<HTMLInputElement>>('avatarFileInput');

  readonly profile = input<UserProfileResponse | null>(null);
  readonly stats = input<SocialStatsResponse | null>(null);
  readonly isOwner = input(true);
  readonly interactiveConnections = input(true);
  readonly compactEditor = input(false);
  readonly compactPublic = input(false);
  readonly canChangeAvatar = input(true);
  readonly isLive = input(false);
  readonly newFollowersCount = input(0);
  readonly recentFollowers = input<readonly NewFollowerNotice[]>([]);
  readonly pendingAvatarPreviewUrl = input<string | null>(null);
  readonly avatarUploading = input(false);
  readonly avatarError = input<string | null>(null);
  readonly avatarSavedMessage = input<string | null>(null);

  readonly avatarFileSelected = output<File>();
  readonly avatarValidationError = output<string>();
  readonly avatarSaved = output<void>();
  readonly avatarCancelled = output<void>();
  readonly previewProfile = output<void>();
  readonly openConnections = output<Extract<ProfileConnectionList, 'followers' | 'following'>>();

  private readonly imageFailedUrl = signal<string | null>(null);
  private readonly failedMiniAvatarUrls = signal<ReadonlySet<string>>(new Set());
  readonly failedMiniAvatars = this.failedMiniAvatarUrls.asReadonly();

  readonly followerMotion = signal<'up' | 'down' | null>(null);
  readonly followingMotion = signal<'up' | 'down' | null>(null);

  private trackedProfileId: string | null = null;
  private prevFollowerCount: number | null = null;
  private prevFollowingCount: number | null = null;
  private followerMotionTimer: ReturnType<typeof setTimeout> | null = null;
  private followingMotionTimer: ReturnType<typeof setTimeout> | null = null;

  readonly name = computed(() => this.profile()?.displayName?.trim() || 'Speaker');
  readonly initials = computed(() => profileInitials(this.name()));
  readonly username = computed(() => this.profile()?.username?.trim() ?? '');
  readonly country = computed(() => {
    const code = this.profile()?.countryCode?.toUpperCase() ?? '';
    return code ? { name: displayCountryName(code) } : null;
  });

  readonly avatarSrc = computed(() => {
    const pending = this.pendingAvatarPreviewUrl();
    const raw = pending ?? this.profile()?.avatarUrl ?? null;
    if (!raw || raw === this.imageFailedUrl()) return null;
    return raw;
  });

  readonly primaryNative = computed(() => {
    const code = this.profile()?.nativeLanguage;
    return code ? displayLanguageName(code) : null;
  });

  readonly primaryLearning = computed(() => {
    const code = this.profile()?.learningLanguages[0]?.languageCode;
    return code ? displayLanguageName(code) : null;
  });

  readonly extraLanguageCount = computed(() => {
    const p = this.profile();
    if (!p) return 0;
    const total =
      (p.nativeLanguages.length > 0 ? p.nativeLanguages.length : p.nativeLanguage ? 1 : 0) +
      p.learningLanguages.length;
    const shown = (this.primaryNative() ? 1 : 0) + (this.primaryLearning() ? 1 : 0);
    return Math.max(0, total - shown);
  });

  readonly followers = computed(() => formatFollowerLabel(this.stats()?.followerCount ?? 0));
  readonly following = computed(() => formatFollowingLabel(this.stats()?.followingCount ?? 0));

  readonly showNewFollowers = computed(
    () => this.isOwner() && Math.max(0, this.newFollowersCount()) > 0,
  );

  readonly recentFollowerStack = computed(() =>
    this.showNewFollowers() ? this.recentFollowers().slice(0, 2) : [],
  );

  readonly newFollowersLabel = computed(() => {
    const count = Math.max(0, this.newFollowersCount());
    if (count === 0) return '';
    if (count === 1) {
      const firstName = this.recentFollowerStack()[0]?.displayName?.trim();
      if (firstName && firstName.toLowerCase() !== 'someone') {
        return `+1 · ${firstName}`;
      }
    }
    return `+${count} new`;
  });

  readonly newFollowersTooltip = computed<string | null>(() => {
    if (!this.showNewFollowers()) return null;
    const count = this.newFollowersCount();
    const names = this.recentFollowers()
      .map((f) => f.displayName.trim())
      .filter((n) => n.length > 0 && n.toLowerCase() !== 'someone');
    if (names.length === 0) {
      return count === 1 ? '1 new follower' : `${count} new followers`;
    }
    const visible = names.slice(0, 2).join(', ');
    const remaining = count - Math.min(count, 2);
    return remaining > 0 ? `New followers: ${visible} +${remaining} more` : `New: ${visible}`;
  });

  readonly followersAriaLabel = computed(() => {
    const base = this.followers().fullText;
    if (!this.showNewFollowers()) return base;
    const count = this.newFollowersCount();
    const names = this.recentFollowers()
      .map((f) => f.displayName.trim())
      .filter((n) => n.length > 0 && n.toLowerCase() !== 'someone');
    if (names.length > 0) {
      return `${base}, ${count} new: ${names.slice(0, 2).join(', ')}`;
    }
    return `${base}, ${count} new`;
  });

  readonly avatarAriaLabel = computed(() =>
    this.isOwner() && this.canChangeAvatar()
      ? `Change ${this.name()}'s profile photo`
      : `${this.name()}'s profile picture`,
  );

  constructor() {
    effect(() => {
      const profileId = this.profile()?.id ?? null;
      const followerCount = this.stats()?.followerCount ?? null;
      const followingCount = this.stats()?.followingCount ?? null;
      untracked(() => {
        if (profileId !== this.trackedProfileId) {
          this.trackedProfileId = profileId;
          this.prevFollowerCount = followerCount;
          this.prevFollowingCount = followingCount;
          this.clearMotionTimers();
          this.followerMotion.set(null);
          this.followingMotion.set(null);
          return;
        }
        if (followerCount !== null) {
          if (this.prevFollowerCount !== null && followerCount !== this.prevFollowerCount) {
            this.triggerMotion('follower', followerCount > this.prevFollowerCount ? 'up' : 'down');
          }
          this.prevFollowerCount = followerCount;
        }
        if (followingCount !== null) {
          if (this.prevFollowingCount !== null && followingCount !== this.prevFollowingCount) {
            this.triggerMotion(
              'following',
              followingCount > this.prevFollowingCount ? 'up' : 'down',
            );
          }
          this.prevFollowingCount = followingCount;
        }
      });
    });

    this.destroyRef.onDestroy(() => this.clearMotionTimers());
  }

  initialFor(displayName: string): string {
    return profileInitials(displayName).slice(0, 1) || '?';
  }

  onMiniAvatarError(url: string): void {
    this.failedMiniAvatarUrls.update((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }

  onAvatarTap(): void {
    if (!this.isOwner() || this.avatarUploading()) return;
    this.fileInputRef()?.nativeElement.click();
  }

  onFileInputChange(event: Event): void {
    const inputEl = event.target instanceof HTMLInputElement ? event.target : null;
    const file = inputEl?.files?.[0];
    if (inputEl) inputEl.value = '';
    if (!file) return;

    if (!PROFILE_AVATAR_ACCEPTED_TYPES.has(file.type)) {
      this.avatarValidationError.emit('Please pick a JPEG or PNG.');
      return;
    }
    if (file.size === 0 || file.size > PROFILE_AVATAR_MAX_BYTES) {
      this.avatarValidationError.emit('Photo must be 5 MB or less.');
      return;
    }

    validateAvatarFileSignature(file, {
      onValid: () => {
        this.imageFailedUrl.set(null);
        this.avatarFileSelected.emit(file);
      },
      onError: (msg) => this.avatarValidationError.emit(msg),
    });
  }

  onImageError(url: string): void {
    this.imageFailedUrl.set(url);
  }

  private triggerMotion(target: 'follower' | 'following', dir: 'up' | 'down'): void {
    const duration = dir === 'up' ? 650 : 350;
    if (target === 'follower') {
      if (this.followerMotionTimer !== null) clearTimeout(this.followerMotionTimer);
      this.followerMotion.set(dir);
      this.followerMotionTimer = setTimeout(() => {
        this.followerMotionTimer = null;
        if (!this.destroyRef.destroyed) this.followerMotion.set(null);
      }, duration);
    } else {
      if (this.followingMotionTimer !== null) clearTimeout(this.followingMotionTimer);
      this.followingMotion.set(dir);
      this.followingMotionTimer = setTimeout(() => {
        this.followingMotionTimer = null;
        if (!this.destroyRef.destroyed) this.followingMotion.set(null);
      }, duration);
    }
  }

  private clearMotionTimers(): void {
    if (this.followerMotionTimer !== null) {
      clearTimeout(this.followerMotionTimer);
      this.followerMotionTimer = null;
    }
    if (this.followingMotionTimer !== null) {
      clearTimeout(this.followingMotionTimer);
      this.followingMotionTimer = null;
    }
  }
}
