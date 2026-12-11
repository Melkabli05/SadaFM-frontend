import { Component, computed, DestroyRef, effect, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { IdentityStore } from '../../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../../core/auth/social-relationship.store';
import type { HostProfileDialogData } from '../../../../shared/models/profile-preview.model';
import type { VoiceRoomDto } from '../../../../shared/models/voice-room.model';
import { ProfilePreviewService } from '../../../../shared/services/profile-preview';
import { MatchReasons } from '../../../../shared/ui/match-reasons/match-reasons';
import { RoomsApi } from '../../../rooms/data-access/rooms-api';
import { ProfileDetailsView } from '../../../profile/ui/profile-details-view/profile-details-view';
import { ProfileHeader } from '../../../profile/ui/profile-header/profile-header';
import { ProfileLanguagesSection } from '../../../profile/ui/profile-languages-section/profile-languages-section';
import {
  buildOrderedLanguageRows,
  formatJoinedMonth,
} from '../../../profile/utils/profile-format.utils';

type ProfileLoadState = 'loading' | 'ready' | 'error';

@Component({
  selector: 'app-public-profile-page',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    RouterLink,
    MatchReasons,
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
  private readonly destroyRef = inject(DestroyRef);
  private readonly identity = inject(IdentityStore);
  private readonly relationships = inject(SocialRelationshipStore);
  private readonly previews = inject(ProfilePreviewService);
  private readonly roomsApi = inject(RoomsApi);
  private readonly routeParams = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  private readonly retryVersion = signal(0);

  readonly loadState = signal<ProfileLoadState>('loading');
  readonly profileData = signal<HostProfileDialogData | null>(null);
  readonly languageRows = computed(() => {
    const profile = this.profileData()?.profile;
    return profile ? buildOrderedLanguageRows(profile) : [];
  });
  readonly bio = computed(() => this.profileData()?.profile.bio?.trim() ?? '');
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
  readonly followBusy = computed(() => {
    const userId = this.profileData()?.profile.id;
    return userId ? this.relationships.busyIds().has(userId) : false;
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

  async toggleFollow(): Promise<void> {
    const data = this.profileData();
    if (!data?.onToggleFollow || this.followBusy()) return;
    await data.onToggleFollow(!this.following());
  }

  joinRoom(room: VoiceRoomDto): void {
    void this.router.navigate(['/room', room.id]);
  }
}
