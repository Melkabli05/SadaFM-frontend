import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { languageLabelFor } from '../../../../core/utils/language-codes';
import type { RoomSpeakerSummary, VoiceRoomDto } from '../../../../shared/models/voice-room.model';
import { avatarChipClassFor } from '../../../../shared/utils/avatar-chip.utils';
import { ROOM_CARD_AVATAR_LIMIT } from '../../constants/rooms.constants';

interface AvatarBadge {
  readonly userId: string;
  readonly displayName: string;
  readonly initial: string;
  readonly avatarUrl: string | null;
  readonly chipClass: string;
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
    initial: (displayName[0] ?? 'J').toUpperCase(),
    avatarUrl: profile?.avatarUrl ?? null,
    chipClass: avatarChipClassFor(userId),
  };
}

@Component({
  selector: 'app-room-card',
  imports: [MatCardModule, MatButtonModule, MatIconModule, MatMenuModule, MatTooltipModule],
  templateUrl: './room-card.html',
  styleUrl: './room-card.scss',
})
export class RoomCard {
  readonly room = input.required<VoiceRoomDto>();
  readonly currentRoomId = input<string | null>(null);
  readonly availabilityUnknown = input(false);
  readonly joining = input(false);
  readonly pinned = input(false);
  readonly join = output<VoiceRoomDto>();
  readonly pin = output<VoiceRoomDto>();
  readonly notInterested = output<VoiceRoomDto>();
  readonly openProfile = output<string>();
  readonly retry = output<VoiceRoomDto>();

  readonly isCurrentRoom = computed(() => this.room().id === this.currentRoomId());
  readonly roomState = computed(() => {
    if (this.joining()) return 'joining';
    if (this.isCurrentRoom()) return 'current';
    if (this.availabilityUnknown()) return 'unknown';
    return 'join';
  });
  readonly actionLabel = computed(() => {
    switch (this.roomState()) {
      case 'joining':
        return 'Joining…';
      case 'current':
        return 'Return';
      case 'unknown':
        return 'Retry';
      default:
        return 'Join';
    }
  });
  readonly actionIcon = computed(() => {
    if (this.roomState() === 'current') return 'arrow_forward';
    if (this.roomState() === 'unknown') return 'refresh';
    return 'headphones';
  });

  readonly langLabel = computed(() => languageLabelFor(this.room().targetLanguage));
  readonly participantsLabel = computed(() => {
    const count = this.room().participantCount;
    return `${count} ${count === 1 ? 'participant' : 'participants'}`;
  });

  private readonly speakerProfileById = computed<ReadonlyMap<string, RoomSpeakerSummary>>(
    () => new Map((this.room().speakerProfiles ?? []).map((profile) => [profile.id, profile])),
  );

  readonly avatars = computed(() => {
    const r = this.room();
    const profiles = this.speakerProfileById();
    const seen = new Set<string>(r.hostId ? [r.hostId] : []);
    const badges: AvatarBadge[] = [];
    for (const id of r.speakers) {
      if (seen.has(id)) continue;
      seen.add(id);
      badges.push(toAvatarBadge(id, profiles.get(id), 'Speaker'));
      if (badges.length >= ROOM_CARD_AVATAR_LIMIT) return badges;
    }
    for (const participant of r.participantProfiles ?? []) {
      if (seen.has(participant.id)) continue;
      seen.add(participant.id);
      badges.push(toAvatarBadge(participant.id, participant, 'Participant'));
      if (badges.length >= ROOM_CARD_AVATAR_LIMIT) return badges;
    }
    return badges;
  });

  readonly hostAvatar = computed(() => {
    const r = this.room();
    if (!r.hostId) return null;
    const hostProfile = r.host ?? this.speakerProfileById().get(r.hostId);
    return toAvatarBadge(r.hostId, hostProfile, 'Host');
  });

  readonly moreCount = computed(() => {
    const r = this.room();
    const overflow = Math.max(
      0,
      r.participantCount - (this.avatars().length + (this.hostAvatar() ? 1 : 0)),
    );
    return overflow > 0 ? `+${overflow}` : '';
  });

  onAvatarClick(event: Event, userId: string): void {
    event.stopPropagation();
    if (!userId) return;
    this.openProfile.emit(userId);
  }

  onCardClick(event: MouseEvent): void {
    if (this.roomState() === 'unknown' || this.roomState() === 'joining') return;
    const target = event.target;
    if (target instanceof Element && target.closest('button, a, input, [role="button"]')) return;
    this.join.emit(this.room());
  }

  onCardKeydown(event: KeyboardEvent): void {
    if (this.roomState() === 'unknown' || this.roomState() === 'joining') return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const target = event.target;
    if (target instanceof Element && target.closest('button, a, input, [role="button"]')) return;
    event.preventDefault();
    this.join.emit(this.room());
  }

  onPrimaryAction(): void {
    if (this.roomState() === 'unknown') {
      this.retry.emit(this.room());
      return;
    }
    if (this.roomState() !== 'joining') this.join.emit(this.room());
  }
}
