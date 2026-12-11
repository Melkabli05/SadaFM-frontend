import { HttpErrorResponse } from '@angular/common/http';
import { type DestroyRef, inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SocialRelationshipStore } from '../../core/auth/social-relationship.store';
import { UsersApi } from '../../core/auth/users-api';
import { errorMessage } from '../../core/http/http-error.interceptor';
import { ToastNotifier } from '../../core/services/toast-notifier';
import { GoogleAnalyticsService } from '../../core/services/google-analytics';
import type { HostProfileDialogData, ProfilePreviewTarget } from '../models/profile-preview.model';

export interface LoadProfilePreviewOptions {
  readonly userId: string;
  readonly target: ProfilePreviewTarget;
  readonly currentUserId: string | null | undefined;
  readonly destroyRef: DestroyRef;
  readonly onReady: (data: HostProfileDialogData) => void;
  readonly onError?: (error: unknown) => void;
  readonly notFoundMessage?: string;
  readonly fallbackErrorMessage?: string;
  readonly showErrorToast?: boolean;
}

@Service()
export class ProfilePreviewService {
  private readonly usersApi = inject(UsersApi);
  private readonly relationships = inject(SocialRelationshipStore);
  private readonly toast = inject(ToastNotifier, { optional: true });
  private readonly analytics = inject(GoogleAnalyticsService);

  private readonly requestSequences = new WeakMap<DestroyRef, number>();

  loadPreview(options: LoadProfilePreviewOptions): void {
    const seq = (this.requestSequences.get(options.destroyRef) ?? 0) + 1;
    this.requestSequences.set(options.destroyRef, seq);
    this.usersApi.getUser(options.userId, 'socialStats').subscribe({
      next: (profile) => {
        if (options.destroyRef.destroyed || seq !== this.requestSequences.get(options.destroyRef))
          return;
        const isYou = options.userId === options.currentUserId;
        // Single choke point for every other-profile view (rooms, people,
        // connections, notifications): the dialog only opens from onReady.
        this.analytics.sendEvent('profile_viewed', {
          profile_type: isYou ? 'own' : 'other',
        });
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
                this.relationships.setFollowing(
                  profile.id,
                  this.relationships.followedByMe(profile.id, stats.followedByMe),
                  follow,
                ),
        });
      },
      error: (err: unknown) => {
        if (options.destroyRef.destroyed || seq !== this.requestSequences.get(options.destroyRef))
          return;
        options.onError?.(err);
        const notFoundMessage = options.notFoundMessage;
        const isUnavailable =
          notFoundMessage !== undefined &&
          err instanceof HttpErrorResponse &&
          (err.status === 404 || err.status === 410);
        if (options.showErrorToast !== false) {
          this.toast?.show(
            isUnavailable
              ? notFoundMessage
              : errorMessage(err, options.fallbackErrorMessage ?? "Couldn't load profile."),
          );
        }
      },
    });
  }
}
