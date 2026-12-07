import type { UserSummaryResponse } from '../../../core/auth/auth.models';
import type { LiveKitParticipantPresence } from '../models/livekit.model';
import {
  liveKitUserSummaries,
  previewUserSummaries,
  resolveRoomParticipantAvatar,
  resolveRoomParticipantName,
  sessionRoomUserSummaries,
} from './room-stage-participant.utils';

describe('room-stage-participant.utils', () => {
  const directoryUser: UserSummaryResponse = {
    id: 'user-1',
    username: 'sana',
    displayName: 'Sana Directory',
    avatarUrl: 'https://cdn.example/avatar.png',
    countryCode: 'MA',
    nativeLanguage: 'ar',
  };

  it('resolves names in live, directory, local profile, and fallback order', () => {
    expect(
      resolveRoomParticipantName({
        userId: 'user-1',
        fallback: 'Listener',
        liveKitParticipant: {
          identity: 'user-1',
          name: 'Sana LK name',
          displayName: '  Sana live  ',
          attributes: {},
          isLocal: false,
        },
        directoryUser,
        currentUserId: 'user-1',
        currentUserDisplayName: 'Sana profile',
      }),
    ).toBe('Sana live');

    expect(
      resolveRoomParticipantName({
        userId: 'user-1',
        fallback: 'Listener',
        liveKitParticipant: {
          identity: 'user-1',
          name: 'Sana LK name',
          attributes: {},
          isLocal: false,
        },
        directoryUser,
        currentUserId: 'user-1',
        currentUserDisplayName: 'Sana profile',
      }),
    ).toBe('Sana Directory');

    expect(
      resolveRoomParticipantName({
        userId: 'user-1',
        fallback: 'Listener',
        currentUserId: 'user-1',
        currentUserDisplayName: 'Sana profile',
      }),
    ).toBe('Sana profile');

    expect(
      resolveRoomParticipantName({
        userId: 'user-2',
        fallback: 'Listener',
        liveKitParticipant: {
          identity: 'user-2',
          name: '',
          attributes: {},
          isLocal: false,
        },
        currentUserId: 'user-1',
      }),
    ).toBe('Guest');
  });

  it('resolves avatars from LiveKit, the directory, then the current profile', () => {
    expect(
      resolveRoomParticipantAvatar({
        userId: 'user-1',
        liveKitParticipant: {
          identity: 'user-1',
          name: 'Sana',
          avatarUrl: '  https://cdn.example/live.png  ',
          attributes: {},
          isLocal: false,
        },
        directoryUser,
        currentUserId: 'user-1',
        currentUserAvatarUrl: 'https://cdn.example/self.png',
      }),
    ).toBe('https://cdn.example/live.png');

    expect(
      resolveRoomParticipantAvatar({
        userId: 'user-1',
        directoryUser,
        currentUserId: 'user-1',
        currentUserAvatarUrl: 'https://cdn.example/self.png',
      }),
    ).toBe(directoryUser.avatarUrl);

    expect(
      resolveRoomParticipantAvatar({
        userId: 'user-1',
        currentUserId: 'user-1',
        currentUserAvatarUrl: 'https://cdn.example/self.png',
      }),
    ).toBe('https://cdn.example/self.png');
  });

  it('fills missing session profile fields from the user directory', () => {
    const room = {
      host: { id: 'host-1', username: 'host' },
      speakerProfiles: [{ id: 'user-1', displayName: 'Sana' }],
      participantProfiles: [{ id: 'empty' }],
    } satisfies Parameters<typeof sessionRoomUserSummaries>[0];

    expect(sessionRoomUserSummaries(room, new Map([['user-1', directoryUser]]))).toEqual([
      {
        id: 'host-1',
        username: 'host',
        displayName: 'host',
        avatarUrl: null,
        countryCode: null,
        nativeLanguage: 'en',
      },
      {
        id: 'user-1',
        username: 'sana',
        displayName: 'Sana',
        avatarUrl: 'https://cdn.example/avatar.png',
        countryCode: 'MA',
        nativeLanguage: 'ar',
      },
    ]);
  });

  it('preserves directory data while overlaying profile previews', () => {
    expect(
      previewUserSummaries(
        [
          {
            userId: 'user-1',
            displayName: 'Sana Updated',
            nativeLanguage: 'fr',
            isReconnecting: false,
          },
          { userId: 'unknown', isReconnecting: false },
        ],
        new Map([['user-1', directoryUser]]),
      ),
    ).toEqual([
      {
        id: 'user-1',
        username: 'sana',
        displayName: 'Sana Updated',
        avatarUrl: 'https://cdn.example/avatar.png',
        countryCode: 'MA',
        nativeLanguage: 'fr',
      },
    ]);
  });

  it('filters incomplete LiveKit profiles and preserves known metadata', () => {
    const participant: LiveKitParticipantPresence = {
      identity: 'user-1',
      name: 'Fallback name',
      displayName: '  Sana Updated  ',
      avatarUrl: '  https://cdn.example/new.png  ',
      attributes: {},
      isLocal: false,
    };

    expect(
      liveKitUserSummaries(
        [
          participant,
          { identity: 'unknown', name: '', attributes: {}, isLocal: false },
          {
            identity: 'avatar-only',
            name: '',
            avatarUrl: 'https://cdn.example/avatar-only.png',
            attributes: {},
            isLocal: false,
          },
        ],
        new Map([['user-1', directoryUser]]),
      ),
    ).toEqual([
      {
        id: 'user-1',
        username: 'sana',
        displayName: 'Sana Updated',
        avatarUrl: 'https://cdn.example/new.png',
        countryCode: 'MA',
        nativeLanguage: 'ar',
      },
    ]);
  });
});
