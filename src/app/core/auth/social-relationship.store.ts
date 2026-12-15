import { effect, inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { IdentityStore } from './identity';
import { UsersApi } from './users-api';
import { errorMessage } from '../http/http-error.interceptor';
import { ToastNotifier } from '../services/toast-notifier';
import { GoogleAnalyticsService } from '../services/google-analytics';
import { PushNotificationsService } from '../../features/notifications/data-access/push-notifications.service';

/**
 * Where a follow/unfollow was tapped, for the GA4 follow/unfollow `source`
 * param. Bounded enum only — never a user id or name. Callers that do not
 * pass one (e.g. the profile-preview dialog, not in this staged slice)
 * report 'unknown' until they are wired.
 */
export type FollowSource =
  | 'people_list'
  | 'people_search'
  | 'profile_connections'
  | 'notification_follow_back'
  | 'notification_unfollow'
  | 'profile_preview'
  | 'unknown';

@Service()
export class SocialRelationshipStore {
  private readonly usersApi = inject(UsersApi);
  private readonly identity = inject(IdentityStore);
  private readonly toast = inject(ToastNotifier, { optional: true });
  private readonly pushNotifications = inject(PushNotificationsService, {
    optional: true,
  });
  private readonly analytics = inject(GoogleAnalyticsService);

  private readonly followedOverrides = signal<ReadonlyMap<string, boolean>>(new Map());
  /** Server-known relationships: the single source of truth every surface reads. */
  private readonly knownRelationships = signal<
    ReadonlyMap<string, { following: boolean; followsMe?: boolean }>
  >(new Map());
  private readonly busyIdsState = signal<ReadonlySet<string>>(new Set());
  // Tokens are scoped to the actor so a request for A isn't discarded by an event for B.
  private readonly revisions = new Map<string, object>();
  private readonly blockedIds = signal<ReadonlySet<string>>(new Set());
  private activeAccountId: string | null;
  private sessionVersion = 0;
  readonly busyIds = this.busyIdsState.asReadonly();

  constructor() {
    this.activeAccountId = this.currentAccountId();
    effect(() => {
      const accountId = this.currentAccountId();
      if (this.activeAccountId === accountId) return;
      this.activeAccountId = accountId;
      this.sessionVersion += 1;
      this.revisions.clear();
      this.blockedIds.set(new Set());
      this.followedOverrides.set(new Map());
      this.knownRelationships.set(new Map());
      this.busyIdsState.set(new Set());
    });
  }

  relationshipRevision(userId: string): object | undefined {
    return this.revisions.get(userId);
  }

  isBlocked(userId: string): boolean {
    return this.blockedIds().has(userId);
  }

  clearAfterUnblock(userId: string): void {
    if (!this.isBlocked(userId)) return;
    this.revisions.set(userId, {});
    this.blockedIds.update((ids) => {
      const next = new Set(ids);
      next.delete(userId);
      return next;
    });
  }

  followedByMe(userId: string, serverValue: boolean): boolean {
    return (
      this.followedOverrides().get(userId) ??
      this.knownRelationships().get(userId)?.following ??
      serverValue
    );
  }

  relationship(userId: string): { following: boolean; followsMe?: boolean } | undefined {
    const known = this.knownRelationships().get(userId);
    const override = this.followedOverrides().get(userId);
    if (!known && override === undefined) return undefined;
    return {
      following: override ?? known?.following ?? false,
      followsMe: known?.followsMe,
    };
  }

  /** Seed/refresh server truth (hydration, stats fetch). Optimistic overrides still win. */
  remember(userId: string, state: { following: boolean; followsMe?: boolean }): void {
    this.knownRelationships.update((current) => {
      const prev = current.get(userId);
      const next = {
        following: state.following,
        followsMe: state.followsMe ?? prev?.followsMe,
      };
      return prev?.following === next.following && prev?.followsMe === next.followsMe
        ? current
        : new Map(current).set(userId, next);
    });
  }

  /** Reconcile a fresh server lookup once no local mutation is in flight. */
  confirmRelationship(userId: string, state: { following: boolean; followsMe: boolean }): void {
    if (this.isBlocked(userId) || this.busyIdsState().has(userId)) return;
    this.remember(userId, state);
    this.dropOverride(userId);
  }

  /** Realtime event from another session/device: server truth, drop stale override. */
  applyRemote(userId: string, state: { following: boolean; followsMe?: boolean }): void {
    this.revisions.set(userId, {});
    if (this.isBlocked(userId)) return;
    this.remember(userId, state);
    this.dropOverride(userId);
    this.identity.refreshSocialStats?.();
  }

  async setFollowing(
    userId: string,
    current: boolean,
    next: boolean,
    source: FollowSource = 'unknown',
  ): Promise<boolean> {
    if (current === next) return true;
    const accountId = this.currentAccountId();
    const sessionVersion = this.sessionVersion;
    if (!accountId || this.isBlocked(userId)) return false;
    if (this.busyIdsState().has(userId)) return false;

    this.setBusy(userId, true);
    const version = {};
    this.revisions.set(userId, version);
    this.setOverride(userId, next);
    try {
      await firstValueFrom(next ? this.usersApi.follow(userId) : this.usersApi.unfollow(userId));
      if (!this.isCurrentSession(accountId, sessionVersion)) return false;
      if (version === this.relationshipRevision(userId)) {
        this.remember(userId, { following: next });
        this.revisions.set(userId, {});
      }
      this.analytics.sendEvent(next ? 'follow' : 'unfollow', { source });
      this.identity.adjustFollowingCount?.(next ? 1 : -1);
      this.identity.refreshSocialStats?.();
      if (next) this.pushNotifications?.recordHighIntent();
      return true;
    } catch (error: unknown) {
      if (!this.isCurrentSession(accountId, sessionVersion)) return false;
      if (version === this.relationshipRevision(userId)) {
        this.setOverride(userId, current);
        this.revisions.set(userId, {});
      }
      this.toast?.show(errorMessage(error, "Couldn't update follow."));
      return false;
    } finally {
      if (this.isCurrentSession(accountId, sessionVersion)) this.setBusy(userId, false);
    }
  }

  clearAfterBlock(userId: string, wasFollowing: boolean): void {
    this.revisions.set(userId, {});
    this.blockedIds.update((ids) => new Set(ids).add(userId));
    this.followedOverrides.update((current) => {
      if (!current.has(userId)) return current;
      const next = new Map(current);
      next.delete(userId);
      return next;
    });
    this.knownRelationships.update((current) => {
      if (!current.has(userId)) return current;
      const next = new Map(current);
      next.delete(userId);
      return next;
    });
    if (wasFollowing) this.identity.adjustFollowingCount?.(-1);
    this.identity.refreshSocialStats?.();
  }

  private dropOverride(userId: string): void {
    if (!this.followedOverrides().has(userId)) return;
    this.followedOverrides.update((current) => {
      const next = new Map(current);
      next.delete(userId);
      return next;
    });
  }

  private setOverride(userId: string, followed: boolean): void {
    this.followedOverrides.update((current) => new Map(current).set(userId, followed));
  }

  private setBusy(userId: string, busy: boolean): void {
    this.busyIdsState.update((current) => {
      const next = new Set(current);
      if (busy) next.add(userId);
      else next.delete(userId);
      return next;
    });
  }

  private currentAccountId(): string | null {
    return this.identity.isAuthenticated() ? this.identity.userId() : null;
  }

  private isCurrentSession(accountId: string, sessionVersion: number): boolean {
    return sessionVersion === this.sessionVersion && this.currentAccountId() === accountId;
  }
}
