import { DestroyRef, inject, type ResourceStatus, Service, type Signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import type { DiscoveredUserResponse } from '../../../core/auth/auth.models';
import { IdentityStore } from '../../../core/auth/identity';
import { UsersApi } from '../../../core/auth/users-api';
import { errorMessage } from '../../../core/http/http-error.interceptor';
import { ToastNotifier } from '../../../core/services/toast-notifier';
import { PushNotificationsService } from '../../notifications/data-access/push-notifications.service';
import type { HostProfileDialogData } from '../../../shared/models/profile-preview.model';
import { ProfilePreviewService } from '../../../shared/services/profile-preview';
import { openHostProfileDialog } from '../../../shared/ui/host-profile-dialog/host-profile-dialog';
import { sanitizeUserText } from '../../../shared/utils/form-validators';
import { PeopleStore } from './people.store';

/**
 * People feature facade: coordinates follow/block actions, profile preview loading,
 * query-param sync, and toast feedback on top of {@link PeopleStore}.
 */
@Service({ autoProvided: false })
export class PeopleFacade {
  private readonly store = inject(PeopleStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly usersApi = inject(UsersApi);
  private readonly identity = inject(IdentityStore);
  private readonly profilePreviews = inject(ProfilePreviewService);
  private readonly toast = inject(ToastNotifier, { optional: true });
  private readonly pushNotifications = inject(PushNotificationsService, { optional: true });
  private readonly dialog = inject(MatDialog, { optional: true });
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly router = inject(Router, { optional: true });

  readonly query: Signal<string> = this.store.query;
  readonly searching: Signal<boolean> = this.store.searching;
  readonly status: Signal<ResourceStatus> = this.store.status;
  readonly loading: Signal<boolean> = this.store.loading;
  readonly error: Signal<string | null> = this.store.error;
  readonly needsLearningLanguage: Signal<boolean> = this.store.needsLearningLanguage;
  readonly hasMore: Signal<boolean> = this.store.hasMore;
  readonly busyIds: Signal<ReadonlySet<string>> = this.store.busyIds;
  readonly people: Signal<readonly DiscoveredUserResponse[]> = this.store.people;

  setQuery(raw: string): void {
    const cleaned = sanitizeUserText(raw);
    this.store.setQuery(cleaned);
    if (this.route && this.router) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { q: cleaned.length > 0 ? cleaned : null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  refresh(): void {
    this.store.refresh();
  }

  loadMore(): void {
    this.store.loadMore();
  }

  toggleFollow(person: DiscoveredUserResponse): void {
    if (this.store.busyIds().has(person.id)) return;
    this.store.setPending(person.id, true);
    const followed = !person.followedByMe;
    (followed ? this.usersApi.follow(person.id) : this.usersApi.unfollow(person.id)).subscribe({
      next: () => {
        this.store.setPending(person.id, false);
        this.store.setFollowOverride(person.id, followed);
        this.identity.refreshSocialStats();
        if (followed) {
          this.pushNotifications?.recordHighIntent();
        }
        if (!this.destroyRef.destroyed) {
          this.toast?.show(
            followed ? `Following ${person.displayName}.` : `Unfollowed ${person.displayName}.`,
          );
        }
      },
      error: (err: unknown) => {
        this.store.setPending(person.id, false);
        if (!this.destroyRef.destroyed) {
          this.toast?.show(errorMessage(err, "Couldn't update follow."));
        }
      },
    });
  }

  blockUser(person: DiscoveredUserResponse): void {
    if (this.store.busyIds().has(person.id)) return;
    this.store.setPending(person.id, true);
    this.usersApi.block(person.id).subscribe({
      next: () => {
        this.store.setPending(person.id, false);
        this.store.markBlocked(person.id);
        this.identity.refreshSocialStats();
        if (!this.destroyRef.destroyed) {
          this.toast?.show(`Blocked ${person.displayName}.`);
        }
      },
      error: (err: unknown) => {
        this.store.setPending(person.id, false);
        if (!this.destroyRef.destroyed) {
          this.toast?.show(errorMessage(err, "Couldn't block this user."));
        }
      },
    });
  }

  openPersonProfile(person: DiscoveredUserResponse): void {
    const dialog = this.dialog;
    if (!dialog) return;
    this.loadProfilePreview(person.id, (data) => {
      if (this.destroyRef.destroyed) return;
      openHostProfileDialog(dialog, data, () => {
        if (!this.destroyRef.destroyed) {
          void this.router?.navigate(['/profile']);
        }
      });
    });
  }

  loadProfilePreview(id: string, onReady: (data: HostProfileDialogData) => void): void {
    this.profilePreviews.loadPreview({
      userId: id,
      target: { kind: 'member' },
      currentUserId: this.identity.userId(),
      destroyRef: this.destroyRef,
      onReady,
      onFollowChanged: (profileId, followed) => this.store.setFollowOverride(profileId, followed),
    });
  }
}
