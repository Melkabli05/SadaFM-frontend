import type { UserSummaryResponse } from '../../../core/auth/auth.models';
import type { ParticipantPreview, VoiceRoomDto } from '../../../shared/models/voice-room.model';
import type { LiveKitParticipantPresence } from '../models/livekit.model';

type SessionRoomProfiles = Pick<VoiceRoomDto, 'host' | 'speakerProfiles' | 'participantProfiles'>;

export interface RoomParticipantNameSources {
  readonly userId: string;
  readonly fallback: string;
  readonly liveKitParticipant?: LiveKitParticipantPresence;
  readonly directoryUser?: UserSummaryResponse;
  readonly currentUserId: string | null;
  readonly currentUserDisplayName?: string | null;
}

export interface RoomParticipantAvatarSources {
  readonly userId: string;
  readonly liveKitParticipant?: LiveKitParticipantPresence;
  readonly directoryUser?: UserSummaryResponse;
  readonly currentUserId: string | null;
  readonly currentUserAvatarUrl?: string | null;
}

export function resolveRoomParticipantName({
  userId,
  fallback,
  liveKitParticipant,
  directoryUser,
  currentUserId,
  currentUserDisplayName,
}: RoomParticipantNameSources): string {
  const liveKitDisplayName = liveKitParticipant?.displayName?.trim();
  if (liveKitDisplayName) return liveKitDisplayName;

  const directoryDisplayName = directoryUser?.displayName?.trim();
  if (directoryDisplayName) return directoryDisplayName;

  const liveKitName = liveKitParticipant?.name?.trim();
  if (liveKitName) return liveKitName;

  const selfDisplayName = userId === currentUserId ? currentUserDisplayName?.trim() : undefined;
  if (selfDisplayName) return selfDisplayName;

  return liveKitParticipant ? 'Guest' : fallback;
}

export function resolveRoomParticipantAvatar({
  userId,
  liveKitParticipant,
  directoryUser,
  currentUserId,
  currentUserAvatarUrl,
}: RoomParticipantAvatarSources): string | null {
  const liveKitAvatar = liveKitParticipant?.avatarUrl?.trim();
  if (liveKitAvatar) return liveKitAvatar;

  return (
    directoryUser?.avatarUrl ?? (userId === currentUserId ? (currentUserAvatarUrl ?? null) : null)
  );
}

export function sessionRoomUserSummaries(
  room: SessionRoomProfiles,
  directory: ReadonlyMap<string, UserSummaryResponse>,
): readonly UserSummaryResponse[] {
  const profiles = [
    ...(room.host ? [room.host] : []),
    ...(room.speakerProfiles ?? []),
    ...(room.participantProfiles ?? []),
  ];

  return profiles
    .filter((profile) => Boolean(profile.displayName || profile.username))
    .map((profile) => {
      const existing = directory.get(profile.id);
      return {
        id: profile.id,
        username: profile.username ?? existing?.username ?? '',
        displayName: profile.displayName ?? existing?.displayName ?? profile.username ?? 'Speaker',
        avatarUrl: profile.avatarUrl ?? existing?.avatarUrl ?? null,
        countryCode: profile.countryCode ?? existing?.countryCode ?? null,
        nativeLanguage: profile.nativeLanguage ?? existing?.nativeLanguage ?? 'en',
      };
    });
}

export function previewUserSummaries(
  previews: readonly ParticipantPreview[],
  directory: ReadonlyMap<string, UserSummaryResponse>,
): readonly UserSummaryResponse[] {
  return previews
    .filter((preview): preview is ParticipantPreview & { readonly displayName: string } =>
      Boolean(preview.displayName),
    )
    .map((preview) => {
      const existing = directory.get(preview.userId);
      return {
        id: preview.userId,
        username: existing?.username ?? '',
        displayName: preview.displayName,
        avatarUrl: preview.avatarUrl ?? existing?.avatarUrl ?? null,
        countryCode: existing?.countryCode ?? null,
        nativeLanguage: preview.nativeLanguage ?? existing?.nativeLanguage ?? 'en',
      };
    });
}

export function liveKitUserSummaries(
  participants: readonly LiveKitParticipantPresence[],
  directory: ReadonlyMap<string, UserSummaryResponse>,
): readonly UserSummaryResponse[] {
  return participants
    .filter(
      (participant) =>
        Boolean(participant.identity) &&
        Boolean(participant.displayName?.trim() || participant.avatarUrl?.trim()),
    )
    .flatMap((participant) => {
      const existing = directory.get(participant.identity);
      const displayName =
        participant.displayName?.trim() || existing?.displayName || participant.name?.trim() || '';
      if (!displayName) return [];
      return [
        {
          id: participant.identity,
          username: existing?.username ?? '',
          displayName,
          avatarUrl: participant.avatarUrl?.trim() || existing?.avatarUrl || null,
          countryCode: existing?.countryCode ?? null,
          nativeLanguage: existing?.nativeLanguage ?? 'en',
        },
      ];
    });
}
