import { Component, computed, DestroyRef, effect, inject, resource, signal } from '@angular/core';
import { ClipboardModule } from '@angular/cdk/clipboard';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { LoadingIndicator } from '../../../../shared/ui/loading-indicator/loading-indicator';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { ChatsAvailability } from '../../../../core/services/chats-availability';
import { IdentityStore } from '../../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../../core/auth/social-relationship.store';
import type { HostProfileDialogData } from '../../../../shared/models/profile-preview.model';
import type { VoiceRoomDto } from '../../../../shared/models/voice-room.model';
import { ProfilePreviewService } from '../../../../shared/services/profile-preview';
import { RoomsApi } from '../../../rooms/data-access/rooms-api';
import { PeopleFacade } from '../../store/people.facade';
import { ProfileDetailsView } from '../../../profile/ui/profile-details-view/profile-details-view';
import { ProfileHeader } from '../../../profile/ui/profile-header/profile-header';
import { ProfileLanguagesSection } from '../../../profile/ui/profile-languages-section/profile-languages-section';
import {
  buildOrderedLanguageRows,
  displayLanguageName,
  formatJoinedMonth,
} from '../../../profile/utils/profile-format.utils';
import { profileLanguageExchange } from '../../../../shared/utils/profile-preview.utils';
import { FollowButton } from '../../../../shared/ui/follow-button/follow-button';
import { PageHeader } from '../../../../shared/ui/page-header/page-header';
import { matchReasonTexts } from '../../../../shared/ui/match-reasons/match-reason-text';

type ProfileLoadState = 'loading' | 'ready' | 'error';

@Component({
  selector: 'app-public-profile-page',
  imports: [
    ClipboardModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    LoadingIndicator,
    MatTooltipModule,
    FollowButton,
    PageHeader,
    ProfileDetailsView,
    ProfileHeader,
    ProfileLanguagesSection,
  ],
  templateUrl: './public-profile-page.html',
  styleUrl: './public-profile-page.scss',
})
export class PublicProfilePage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly chats = inject(ChatsAvailability);
  private readonly destroyRef = inject(DestroyRef);
  private readonly identity = inject(IdentityStore);
  private readonly relationships = inject(SocialRelationshipStore);
  private readonly previews = inject(ProfilePreviewService);
  private readonly roomsApi = inject(RoomsApi);
  private readonly peopleFacade = inject(PeopleFacade, { optional: true });
  private readonly routeParams = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  private readonly retryVersion = signal(0);

  readonly loadState = signal<ProfileLoadState>('loading');
  readonly profileData = signal<HostProfileDialogData | null>(null);
  readonly copyStatus = signal('');
  readonly alertsBusy = signal(false);
  readonly canBlockProfile = computed(() => !!this.profileData() && !!this.peopleFacade);
  readonly languageRows = computed(() => {
    const profile = this.profileData()?.profile;
    return profile ? buildOrderedLanguageRows(profile) : [];
  });
  readonly bio = computed(() => this.profileData()?.profile.bio?.trim() ?? '');
  readonly exchange = computed(() => {
    const profile = this.profileData()?.profile;
    return profile ? profileLanguageExchange(profile) : null;
  });
  readonly hasLanguageExchange = computed(() => {
    const match = this.exchange();
    return !!(match?.theyCanHelpWith.length || match?.youCanHelpWith.length);
  });
  readonly isReciprocalMatch = computed(() => {
    const match = this.exchange();
    return !!(match?.theyCanHelpWith.length && match.youCanHelpWith.length);
  });
  readonly hasCompatibility = computed(() => !!this.profileData()?.profile.matchExplanation);
  readonly compatibilityHeadline = computed(() => {
    const data = this.profileData();
    const match = this.exchange();
    if (!data || !match) return null;
    if (match.theyCanHelpWith.length && match.youCanHelpWith.length) {
      return 'Complementary language goals';
    }
    return (
      matchReasonTexts(data.profile.matchExplanation).find(
        (reason) =>
          !reason.startsWith('Speaks ') &&
          !reason.startsWith('Learning ') &&
          reason !== 'Similar learning levels',
      ) ?? null
    );
  });
  readonly hasConversationDetails = computed(() => {
    const profile = this.profileData()?.profile;
    return !!(
      profile?.interests?.length ||
      profile?.learningObjectives?.length ||
      profile?.availability?.length
    );
  });
  readonly memberSince = computed(() => {
    const joined = this.profileData()?.profile.createdAt;
    return joined ? formatJoinedMonth(joined) : null;
  });
  readonly following = computed(() => {
    const data = this.profileData();
    return data ? this.relationships.followedByMe(data.profile.id, data.stats.followedByMe) : false;
  });
  readonly displayStats = computed(() => {
    const data = this.profileData();
    if (!data) return null;
    const following = this.following();
    return {
      ...data.stats,
      followedByMe: following,
      followerCount: Math.max(
        0,
        data.stats.followerCount + Number(following) - Number(data.stats.followedByMe),
      ),
    };
  });
  readonly followBusy = computed(() => {
    const userId = this.profileData()?.profile.id;
    return userId ? this.relationships.busyIds().has(userId) : false;
  });
  readonly liveAlertsMuted = resource({
    params: () => {
      const data = this.profileData();
      return this.following() ? data?.loadLiveAlertsMuted : undefined;
    },
    loader: ({ params }) => params(),
  });
  readonly profileLink = computed(() => {
    const profile = this.profileData()?.profile;
    if (!profile) return '';
    const path = this.router.serializeUrl(this.router.createUrlTree(['/people', profile.id]));
    return typeof window === 'undefined' ? path : new URL(path, window.location.origin).toString();
  });
  readonly activeRoom = resource<VoiceRoomDto | null, string | undefined>({
    params: () => this.profileData()?.profile.id,
    loader: async ({ params }) => {
      if (!params) return null;
      try {
        const presence = await firstValueFrom(this.roomsApi.getUserPresence(params));
        if (!presence.live || !presence.roomId) return null;
        const rooms = await firstValueFrom(this.roomsApi.listRooms());
        return rooms.find((room) => room.id === presence.roomId) ?? null;
      } catch {
        return null;
      }
    },
  });

  constructor() {
    effect(() => {
      const userId = this.routeParams().get('id')?.trim() ?? '';
      this.retryVersion();
      const currentUserId = this.identity.userId();
      this.profileData.set(null);
      this.loadState.set('loading');

      if (!userId) {
        this.loadState.set('error');
        return;
      }
      if (userId === currentUserId) {
        void this.router.navigateByUrl('/profile', { replaceUrl: true });
        return;
      }

      this.previews.loadPreview({
        userId,
        target: { kind: 'member' },
        currentUserId,
        destroyRef: this.destroyRef,
        showErrorToast: false,
        onReady: (data) => {
          if (this.destroyRef.destroyed) return;
          if (data.isYou) {
            void this.router.navigateByUrl('/profile', { replaceUrl: true });
            return;
          }
          this.profileData.set(data);
          this.loadState.set('ready');
        },
        onError: () => {
          if (!this.destroyRef.destroyed) this.loadState.set('error');
        },
      });
    });
  }

  retry(): void {
    this.retryVersion.update((version) => version + 1);
  }

  openChat(recipientId: string): void {
    if (!this.chats.available() || !recipientId || recipientId === this.identity.userId()) return;
    const profile = this.profileData()?.profile;
    void this.router.navigate(['/chats'], {
      queryParams: { recipientId },
      info:
        profile?.id === recipientId
          ? {
              chatRecipient: {
                id: profile.id,
                displayName: profile.displayName,
                avatarUrl: profile.avatarUrl,
                nativeLanguage: profile.nativeLanguage,
              },
            }
          : undefined,
    });
  }

  async toggleFollow(): Promise<void> {
    const data = this.profileData();
    if (!data?.onToggleFollow || this.followBusy()) return;
    await data.onToggleFollow(!this.following());
  }

  async toggleLiveAlerts(): Promise<void> {
    const data = this.profileData();
    const update = data?.onLiveAlertsMutedChange;
    if (
      !update ||
      !this.following() ||
      this.followBusy() ||
      this.alertsBusy() ||
      !this.liveAlertsMuted.hasValue()
    ) {
      return;
    }

    const previous = this.liveAlertsMuted.value();
    this.alertsBusy.set(true);
    this.liveAlertsMuted.set(!previous);
    try {
      if (!(await update(!previous))) this.liveAlertsMuted.set(previous);
    } catch {
      this.liveAlertsMuted.set(previous);
    } finally {
      this.alertsBusy.set(false);
    }
  }

  onProfileLinkCopied(copied: boolean): void {
    this.copyStatus.set(copied ? 'Profile link copied.' : 'Could not copy profile link.');
  }

  async shareProfile(): Promise<void> {
    const data = this.profileData();
    const url = this.profileLink();
    if (!data || !url) return;

    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: data.profile.displayName, url });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        this.onProfileLinkCopied(true);
        return;
      }
      this.copyStatus.set('Sharing is not available in this browser.');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      this.copyStatus.set('Could not share this profile.');
    }
  }

  roomLanguage(code: string): string {
    return displayLanguageName(code);
  }

  blockProfile(): void {
    const data = this.profileData();
    if (!data || !this.peopleFacade) return;
    this.peopleFacade.blockUser({
      id: data.profile.id,
      username: data.profile.username,
      displayName: data.profile.displayName,
      avatarUrl: data.profile.avatarUrl,
      countryCode: data.profile.countryCode,
      nativeLanguage: data.profile.nativeLanguage,
      followedByMe: this.following(),
      matchExplanation: data.profile.matchExplanation,
    });
    void this.router.navigate(['/people'], { queryParamsHandling: 'preserve' });
  }

  backToPeople(): void {
    void this.router.navigate(['/people'], { queryParamsHandling: 'preserve' });
  }

  joinRoom(room: VoiceRoomDto): void {
    void this.router.navigate(['/room', room.id]);
  }
}
