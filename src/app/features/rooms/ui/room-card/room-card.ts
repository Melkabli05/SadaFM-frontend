import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { languageLabelFor, languageNameFor } from '../../../../core/utils/language-codes';
import type { RoomSpeakerSummary, VoiceRoomDto } from '../../../../shared/models/voice-room.model';
import { avatarChipClassFor } from '../../../../shared/utils/avatar-chip.utils';
import { ROOM_CARD_AVATAR_LIMIT, ROOM_DOT_BY_LANG } from '../../constants/rooms.constants';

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
  readonly pinned = input(false);
  readonly recommendation = input<RoomRecommendation | null>(null);
  readonly join = output<VoiceRoomDto>();
  readonly pin = output<VoiceRoomDto>();
  readonly notInterested = output<VoiceRoomDto>();
  readonly openProfile = output<string>();

  readonly isCurrentRoom = computed(() => this.room().id === this.currentRoomId());
  readonly joinActionLabel = computed(() =>
    this.isCurrentRoom() ? 'Return to room' : 'Join room',
  );

  readonly langKey = computed(() => {
    const code = (this.room().targetLanguage.split('-')[0] ?? '').toLowerCase();
    return code in ROOM_DOT_BY_LANG ? code : 'other';
  });
  readonly langLabel = computed(() => languageLabelFor(this.room().targetLanguage));
  readonly dotClass = computed(() => ROOM_DOT_BY_LANG[this.langKey()] ?? 'dot-brand-blue');
  readonly description = computed(() => {
    const r = this.room();
    return (
      r.topic ||
      `Practice ${languageNameFor(r.targetLanguage)} · ${languageNameFor(r.nativeLanguage)} speakers welcome`
    );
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

  readonly meta = computed(() => {
    const r = this.room();
    const seatsOpen = Math.max(0, r.maxStageSeats - r.speakers.length);
    const participants = `${r.participantCount} ${r.participantCount === 1 ? 'person' : 'people'} here`;
    return seatsOpen > 0
      ? `${participants} · ${seatsOpen} speaker ${seatsOpen === 1 ? 'seat' : 'seats'} open`
      : `${participants} · Stage full`;
  });

  onAvatarClick(event: Event, userId: string): void {
    event.stopPropagation();
    if (!userId) return;
    this.openProfile.emit(userId);
  }

  onCardClick(event: MouseEvent): void {
    const target = event.target;
    if (target instanceof Element && target.closest('button, a, input, [role="button"]')) return;
    this.join.emit(this.room());
  }

  onCardKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const target = event.target;
    if (target instanceof Element && target.closest('button, a, input, [role="button"]')) return;
    event.preventDefault();
    this.join.emit(this.room());
  }
}
