import { Component, computed, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import type { SocialStatsResponse, UserProfileResponse } from '../../../../core/auth/auth.models';
import {
  PROFILE_AVATAR_ACCEPTED_TYPES,
  PROFILE_AVATAR_MAX_BYTES,
} from '../../constants/profile.constants';
import type { ProfileConnectionList } from '../../models/profile.model';
import { validateAvatarFileSignature } from '../../utils/avatar-file.utils';
import {
  displayLanguageName,
  formatFollowerLabel,
  formatFollowingLabel,
  formatJoinedMonth,
  profileInitials,
} from '../../utils/profile-format.utils';

@Component({
  selector: 'app-profile-header',
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule, RouterLink],
  templateUrl: './profile-header.html',
  styleUrl: './profile-header.scss',
})
export class ProfileHeader {
  private readonly fileInputRef = viewChild<ElementRef<HTMLInputElement>>('avatarFileInput');

  readonly profile = input<UserProfileResponse | null>(null);
  readonly stats = input<SocialStatsResponse | null>(null);
  readonly isOwner = input(true);
  readonly isLive = input(false);
  readonly pendingAvatarPreviewUrl = input<string | null>(null);
  readonly avatarUploading = input(false);
  readonly avatarError = input<string | null>(null);
  readonly avatarSavedMessage = input<string | null>(null);

  readonly avatarFileSelected = output<File>();
  readonly avatarValidationError = output<string>();
  readonly avatarSaved = output<void>();
  readonly avatarCancelled = output<void>();
  readonly openConnections = output<Extract<ProfileConnectionList, 'followers' | 'following'>>();

  private readonly imageFailedUrl = signal<string | null>(null);

  readonly name = computed(() => this.profile()?.displayName?.trim() || 'Speaker');
  readonly initials = computed(() => profileInitials(this.name()));
  readonly username = computed(() => this.profile()?.username?.trim() ?? '');
  readonly joined = computed(() => formatJoinedMonth(this.profile()?.createdAt));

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

  readonly avatarAriaLabel = computed(() =>
    this.isOwner()
      ? `Change ${this.name()}'s profile photo`
      : `${this.name()}'s profile picture`,
  );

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
}
