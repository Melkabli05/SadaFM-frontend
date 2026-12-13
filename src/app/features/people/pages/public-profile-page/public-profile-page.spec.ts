import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialogModule } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { provideNoopAuthForTests } from '../../../../core/auth/auth.providers';
import { SocialRelationshipStore } from '../../../../core/auth/social-relationship.store';
import type { HostProfileDialogData } from '../../../../shared/models/profile-preview.model';
import type { VoiceRoomDto } from '../../../../shared/models/voice-room.model';
import { ProfilePreviewService } from '../../../../shared/services/profile-preview';
import { RoomsApi, type UserLivePresenceDto } from '../../../rooms/data-access/rooms-api';
import { PublicProfilePage } from './public-profile-page';

describe('PublicProfilePage', () => {
  const activeRoom: VoiceRoomDto = {
    id: 'room-1',
    title: 'English practice',
    hostId: 'member-1',
    targetLanguage: 'en',
    nativeLanguage: 'ar',
    maxStageSeats: 8,
    speakers: [],
    participantCount: 3,
    handRaiseCount: 0,
  };
  const toggleFollow = vi.fn(async () => true);
  const profileData: HostProfileDialogData = {
    target: { kind: 'member' },
    isYou: false,
    profile: {
      id: 'member-1',
      username: 'amira',
      displayName: 'Amira',
      avatarUrl: null,
      countryCode: 'MA',
      nativeLanguage: 'ar',
      nativeLanguages: ['ar'],
      learningLanguages: [{ languageCode: 'en', proficiencyLevel: 'INTERMEDIATE' }],
      createdAt: '2024-05-01T00:00:00Z',
      bio: 'Practising English and meeting new people.',
      interests: ['TRAVEL'],
      learningObjectives: [],
      availability: [{ dayOfWeek: 1, slot: 'EVENING' }],
    },
    stats: { followerCount: 4, followingCount: 2, followedByMe: false, followsMe: true },
    onToggleFollow: toggleFollow,
  };
  const previewService = {
    loadPreview: vi.fn((options: { onReady: (data: HostProfileDialogData) => void }) =>
      options.onReady(profileData),
    ),
  };
  const roomApi = {
    getUserPresence: vi.fn((): ReturnType<RoomsApi['getUserPresence']> =>
      of({ userId: 'member-1', live: true, roomId: 'room-1' } satisfies UserLivePresenceDto),
    ),
    listRooms: vi.fn(() => of([activeRoom])),
  };
  const relationships = {
    followedByMe: vi.fn(() => false),
    busyIds: signal<ReadonlySet<string>>(new Set()),
  };

  beforeEach(async () => {
    previewService.loadPreview.mockClear();
    toggleFollow.mockClear();
    roomApi.getUserPresence.mockClear();
    roomApi.listRooms.mockClear();
    await TestBed.configureTestingModule({
      imports: [PublicProfilePage, MatDialogModule],
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAuthForTests(),
        provideRouter([{ path: 'people/:id', component: PublicProfilePage }]),
        { provide: ProfilePreviewService, useValue: previewService },
        { provide: RoomsApi, useValue: roomApi },
        { provide: SocialRelationshipStore, useValue: relationships },
      ],
    }).compileComponents();
  });

  it('shows public identity, languages, conversation details, follow and verified live room', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/people/member-1', PublicProfilePage);
    await vi.waitFor(() => expect(page.loadState()).toBe('ready'));
    await vi.waitFor(() =>
      expect(harness.routeNativeElement?.textContent).toContain('English practice'),
    );

    const content = harness.routeNativeElement?.textContent ?? '';
    expect(content).toContain('Amira');
    expect(content).toContain('Languages');
    expect(content).toContain('Travel');
    expect(content).toContain('Usually free in the evenings');
    expect(content).toContain('Follow back');
    expect(content).toContain('Join room');
    expect(harness.routeNativeElement?.querySelector('#hostProfileFollowBtn')).toBeNull();
    const followButton = harness.routeNativeElement?.querySelector(
      '#publicProfileFollowBtn',
    ) as HTMLButtonElement;
    expect(followButton).toBeTruthy();
    followButton.click();
    expect(toggleFollow).toHaveBeenCalledWith(true);
    expect(previewService.loadPreview).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'member-1', target: { kind: 'member' } }),
    );
    expect(roomApi.getUserPresence).toHaveBeenCalledWith('member-1');
  });

  it('hides empty optional profile sections', async () => {
    const emptyData: HostProfileDialogData = {
      ...profileData,
      profile: {
        ...profileData.profile,
        bio: '',
        interests: [],
        learningObjectives: [],
        availability: [],
        learningLanguages: [],
        nativeLanguages: [],
        nativeLanguage: '',
      },
    };
    previewService.loadPreview.mockImplementationOnce((options) => options.onReady(emptyData));
    roomApi.getUserPresence.mockReturnValueOnce(
      of({ userId: 'member-1', live: false, roomId: null } satisfies UserLivePresenceDto),
    );

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/people/member-1', PublicProfilePage);
    await vi.waitFor(() => expect(harness.routeNativeElement?.textContent).toContain('Amira'));
    expect(harness.routeNativeElement?.textContent).not.toContain('About');
    expect(harness.routeNativeElement?.textContent).not.toContain('Conversation');
    expect(harness.routeNativeElement?.textContent).not.toContain('Join room');
  });

  it('shows conversation details in the profile content when they are the only optional details', async () => {
    const noBioData: HostProfileDialogData = {
      ...profileData,
      profile: {
        ...profileData.profile,
        bio: '',
        availability: [{ dayOfWeek: 1, slot: 'EVENING' }],
        matchExplanation: null,
      },
    };
    previewService.loadPreview.mockImplementationOnce((options) => options.onReady(noBioData));

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/people/member-1');
    await vi.waitFor(() => expect(harness.routeNativeElement?.textContent).toContain('Amira'));

    const details = harness.routeNativeElement?.querySelector('.public-profile-conversation');
    expect(details?.parentElement?.classList.contains('public-profile-content')).toBe(true);
  });
});
