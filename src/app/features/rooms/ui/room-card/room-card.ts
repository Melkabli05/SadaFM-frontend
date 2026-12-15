import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import type { RoomSpeakerSummary, VoiceRoomDto } from '../../../../shared/models/voice-room.model';
import { CountBadge } from '../../../../shared/ui/count-badge/count-badge';
import { AppButton, type AppButtonVariant } from '../../../../shared/ui/app-button/app-button';
import { LanguageChip } from '../../../../shared/ui/language-chip/language-chip';
import { UserAvatar } from '../../../../shared/ui/user-avatar/user-avatar';
import { avatarChipClassFor } from '../../../../shared/utils/avatar-chip.utils';
import { ROOM_CARD_AVATAR_LIMIT } from '../../constants/rooms.constants';

interface AvatarBadge {
  readonly userId: string;
  readonly displayName: string;
  readonly initial: string;
  readonly avatarUrl: string | null;
  readonly chipClass: string;
}

type RoomCardState = 'join' | 'joining' | 'current' | 'unknown';

export type RoomCardActivityColorClass =
  | 'activity-hot-seat'
  | 'activity-quiz'
  | 'activity-word-clue'
  | 'activity-two-truths'
  | 'activity-story-chain'
  | 'activity-poll'
  | 'activity-micro-mic';

export interface RoomCardActivity {
  readonly label: string;
  readonly icon: string;
  readonly colorClass: RoomCardActivityColorClass;
}

export interface RoomRecommendation {
  readonly kind: 'learning-language' | 'followed-host';
  readonly label: string;
}

function toAvatarBadge(
  userId: string,
  profile: RoomSpeakerSummary | undefined,
  fallbackName: string,
): AvatarBadge {
  const displayName = profile?.displayName?.trim() || profile?.username?.trim() || fallbackName;

  return {
    userId,
    displayName,
    initial: (Array.from(displayName)[0] ?? '?').toUpperCase(),
    avatarUrl: profile?.avatarUrl ?? null,
    chipClass: avatarChipClassFor(userId),
  };
}

@Component({
  selector: 'app-room-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatCardModule,
    AppButton,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    LanguageChip,
    CountBadge,
    UserAvatar,
  ],
  templateUrl: './room-card.html',
  styleUrl: './room-card.scss',
})
export class RoomCard {
  readonly room = input.required<VoiceRoomDto>();
  readonly currentRoomId = input<string | null>(null);
  readonly recommendation = input<RoomRecommendation | null>(null);
  readonly canRetry = input(true);
  readonly currentActivity = input<RoomCardActivity | null>(null);
  readonly availabilityUnknown = input(false);
  readonly joining = input(false);
  readonly pinned = input(false);

  readonly join = output<VoiceRoomDto>();
  readonly pin = output<VoiceRoomDto>();
  readonly notInterested = output<VoiceRoomDto>();
  readonly openProfile = output<string>();
  readonly retry = output<VoiceRoomDto>();

  readonly isCurrentRoom = computed(() => this.room().id === this.currentRoomId());
  readonly hasUnknownAvailability = computed(
    () => this.availabilityUnknown() && !this.isCurrentRoom(),
  );
  readonly roomState = computed<RoomCardState>(() => {
    if (this.joining()) return 'joining';
    if (this.isCurrentRoom()) return 'current';
    if (this.hasUnknownAvailability()) return 'unknown';
    return 'join';
  });

  readonly statusLabel = computed(() => {
    if (this.isCurrentRoom()) return 'In this room';
    if (this.hasUnknownAvailability()) return 'Live status unknown';
    return null;
  });

  readonly statusIcon = computed(() => {
    if (this.isCurrentRoom()) return 'headphones';
    if (this.hasUnknownAvailability()) return 'wifi_off';
    return 'graphic_eq';
  });

  readonly actionLabel = computed(() => {
    switch (this.roomState()) {
      case 'joining':
        return 'Joining…';
      case 'current':
        return 'Return';
      case 'unknown':
        return this.canRetry() ? 'Try again' : 'Unavailable';
      case 'join':
        return 'Join';
    }
  });

  readonly actionIcon = computed(() => {
    switch (this.roomState()) {
      case 'current':
        return 'arrow_forward';
      case 'unknown':
        return 'refresh';
      default:
        return 'headphones';
    }
  });

  readonly actionVariant = computed<AppButtonVariant>(() => {
    switch (this.roomState()) {
      case 'unknown':
        return 'outlined';
      case 'join':
        return 'primary';
      default:
        return 'tonal';
    }
  });

  readonly participantsLabel = computed(() => {
    const count = this.room().participantCount;
    return count === 1 ? '1 person' : `${count} people`;
  });

  private readonly profileById = computed<ReadonlyMap<string, RoomSpeakerSummary>>(() => {
    const room = this.room();
    return new Map(
      [...(room.participantProfiles ?? []), ...(room.speakerProfiles ?? [])].map((profile) => [
        profile.id,
        profile,
      ]),
    );
  });

  readonly hostAvatar = computed(() => {
    const room = this.room();
    if (!room.hostId) return null;
    return toAvatarBadge(room.hostId, room.host ?? this.profileById().get(room.hostId), 'Host');
  });

  readonly avatars = computed(() => {
    const room = this.room();
    const profiles = this.profileById();
    const seen = new Set<string>(room.hostId ? [room.hostId] : []);
    const badges: AvatarBadge[] = [];

    for (const id of room.speakers) {
      if (badges.length >= ROOM_CARD_AVATAR_LIMIT) break;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      badges.push(toAvatarBadge(id, profiles.get(id), 'Speaker'));
    }

    for (const participant of room.participantProfiles ?? []) {
      if (badges.length >= ROOM_CARD_AVATAR_LIMIT) break;
      if (!participant.id || seen.has(participant.id)) continue;
      seen.add(participant.id);
      badges.push(toAvatarBadge(participant.id, participant, 'Participant'));
    }

    return badges;
  });

  readonly moreCount = computed(() =>
    Math.max(0, this.room().participantCount - this.avatars().length - Number(!!this.hostAvatar())),
  );

  onPrimaryAction(): void {
    switch (this.roomState()) {
      case 'joining':
        return;
      case 'unknown':
        if (this.canRetry()) this.retry.emit(this.room());
        return;
      case 'current':
      case 'join':
        this.join.emit(this.room());
    }
  }
}
