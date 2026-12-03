import { HttpErrorResponse } from '@angular/common/http';
import { type DestroyRef, inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { UserProfileResponse } from '../../core/auth/auth.models';
import { IdentityStore } from '../../core/auth/identity';
import { UsersApi } from '../../core/auth/users-api';
import { errorMessage } from '../../core/http/http-error.interceptor';
import { ToastNotifier } from '../../core/services/toast-notifier';
import type { HostProfileDialogData, ProfilePreviewTarget } from '../models/profile-preview.model';

export interface LoadProfilePreviewOptions {
  readonly userId: string;
  readonly target: ProfilePreviewTarget;
  readonly currentUserId: string | null | undefined;
  readonly destroyRef: DestroyRef;
  readonly onReady: (data: HostProfileDialogData) => void;
  readonly onFollowChanged?: (profileId: string, followed: boolean) => void;
  readonly notFoundMessage?: string;
  readonly fallbackErrorMessage?: string;
}

@Service()
export class ProfilePreviewService {
  private readonly usersApi = inject(UsersApi);
  private readonly identity = inject(IdentityStore, { optional: true });
  private readonly toast = inject(ToastNotifier, { optional: true });

  private requestSeq = 0;

  loadPreview(options: LoadProfilePreviewOptions): void {
    const seq = ++this.requestSeq;
    this.usersApi.getUser(options.userId, 'socialStats').subscribe({
      next: (profile) => {
        if (options.destroyRef.destroyed || seq !== this.requestSeq) return;
        const isYou = options.userId === options.currentUserId;
        const stats = profile.socialStats ?? {
          followerCount: 0,
          followingCount: 0,
          followedByMe: false,
          followsMe: false,
        };
        options.onReady({
          profile,
          stats,
          target: options.target,
          isYou,
          loadLiveAlertsMuted: isYou
            ? undefined
            : async () =>
                (await firstValueFrom(this.usersApi.getFollowLiveNotifications(profile.id))).muted,
          onLiveAlertsMutedChange: isYou
            ? undefined
            : async (muted) => {
                try {
                  await firstValueFrom(
                    this.usersApi.updateFollowLiveNotifications(profile.id, muted),
                  );
                  return true;
                } catch (err: unknown) {
                  if (!options.destroyRef.destroyed) {
                    this.toast?.show(errorMessage(err, "Couldn't update live alerts."));
                  }
                  return false;
                }
              },
          onToggleFollow: isYou
            ? undefined
            : (follow) =>
                this.toggleFollowUser(profile, follow, options.destroyRef, options.onFollowChanged),
        });
      },
      error: (err: unknown) => {
        if (options.destroyRef.destroyed || seq !== this.requestSeq) return;
        const notFoundMessage = options.notFoundMessage;
        const isUnavailable =
          notFoundMessage !== undefined &&
          err instanceof HttpErrorResponse &&
          (err.status === 404 || err.status === 410);
        this.toast?.show(
          isUnavailable
            ? notFoundMessage
            : errorMessage(err, options.fallbackErrorMessage ?? "Couldn't load profile."),
        );
      },
    });
  }

  private async toggleFollowUser(
    profile: UserProfileResponse,
    follow: boolean,
    destroyRef: DestroyRef,
    onFollowChanged?: (profileId: string, followed: boolean) => void,
  ): Promise<boolean> {
    try {
      await firstValueFrom(
        follow ? this.usersApi.follow(profile.id) : this.usersApi.unfollow(profile.id),
      );
      onFollowChanged?.(profile.id, follow);
      this.identity?.adjustFollowingCount?.(follow ? 1 : -1);
      this.identity?.refreshSocialStats();
      return true;
    } catch (err: unknown) {
      if (!destroyRef.destroyed) {
        this.toast?.show(errorMessage(err, "Couldn't update follow."));
      }
      return false;
    }
  }
}
