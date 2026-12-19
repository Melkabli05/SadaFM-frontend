import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '@auth0/auth0-angular';
import { from } from 'rxjs';
import { vi } from 'vitest';
import {
  LAST_ROOM_PREFS_STORAGE_KEY,
  LAST_ROOM_TITLE_STORAGE_PREFIX,
} from '../../shared/constants/storage-keys.constants';
import { CreateVoiceRoomPayload } from '../../shared/models/voice-room.model';
import { IdentityStore } from '../auth/identity';
import { LiveRoomStore } from '../../features/room/store/live-room-store';
import { ROOM_ROUTES } from '../../features/room/room.routes';
import { RoomLauncher } from './room-launcher';
import { ToastNotifier } from './toast-notifier';
import type { StartRoomDialogData } from '../../layout/ui/start-room-dialog/start-room-dialog';

describe('RoomLauncher', () => {
  const toastSpy = { show: vi.fn() };
  let returnedConfig: CreateVoiceRoomPayload | undefined;
  const dialogSpy = {
    openDialogs: [],
    getDialogById: vi.fn(() => undefined),
    closeAll: vi.fn(),
    open: vi.fn<
      (
        component: unknown,
        config?: { data?: StartRoomDialogData },
      ) => { afterClosed: () => ReturnType<typeof from<readonly (CreateVoiceRoomPayload | undefined)[]>> }
    >(() => ({
      afterClosed: () => from([returnedConfig]),
    })),
  };

  // Keep cold evaluation of the lazy UI chunk out of the per-test timing window.
  beforeAll(async () => {
    await import('../../layout/ui/start-room-dialog/start-room-dialog');
  }, 15_000);

  beforeEach(() => {
    returnedConfig = undefined;
    toastSpy.show.mockReset();
    dialogSpy.open.mockClear();
    window.localStorage.removeItem(LAST_ROOM_PREFS_STORAGE_KEY);
    window.localStorage.removeItem(`${LAST_ROOM_TITLE_STORAGE_PREFIX}u-host`);
    window.localStorage.removeItem(`${LAST_ROOM_TITLE_STORAGE_PREFIX}u-other`);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'room', children: ROOM_ROUTES }], withComponentInputBinding()),
        {
          provide: AuthService,
          useValue: {
            isLoading$: from([false]),
            isAuthenticated$: from([true]),
            user$: from([{ 'https://sadafm.app/user_id': 'u-host', name: 'Amina' }]),
            error$: from([null]),
            getAccessTokenSilently: () => from(['tok']),
            loginWithRedirect: vi.fn(),
            logout: () => from([undefined]),
          },
        },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: ToastNotifier, useValue: toastSpy },
      ],
    });
  });

  afterEach(() => TestBed.inject(LiveRoomStore).rememberRoom(null));

  it('should not open room or navigate when dialog is dismissed', async () => {
    const launcher = TestBed.inject(RoomLauncher);
    const roomStore = TestBed.inject(LiveRoomStore);
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    launcher.openStartRoom();
    expect(launcher.startRoomOpening()).toBe(true);

    await vi.waitFor(() => expect(dialogSpy.open).toHaveBeenCalledTimes(1));
    expect(launcher.startRoomOpening()).toBe(false);
    expect(roomStore.resumeRoomId()).toBeNull();
    expect(navSpy).not.toHaveBeenCalled();
    expect(toastSpy.show).not.toHaveBeenCalled();
  });

  it('creates a room and registers the host as present before requesting chat', async () => {
    returnedConfig = {
      title: 'Morning Coffee',
      topic: 'Pronunciation',
      targetLanguage: 'fr',
      nativeLanguage: 'en',
      maxStageSeats: 6,
    };

    const launcher = TestBed.inject(RoomLauncher);
    const router = TestBed.inject(Router);
    const httpMock = TestBed.inject(HttpTestingController);
    const roomStore = TestBed.inject(LiveRoomStore);
    const connect = vi.spyOn(roomStore.audio, 'connect').mockResolvedValue(true);
    const harness = await RouterTestingHarness.create();

    launcher.openStartRoom();

    const req = await vi.waitFor(() => httpMock.expectOne('/api/v1/voice-rooms'));
    launcher.openStartRoom();
    expect(dialogSpy.open).toHaveBeenCalledOnce();
    httpMock.expectNone('/api/v1/voice-rooms');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      title: 'Morning Coffee',
      topic: 'Pronunciation',
      targetLanguage: 'fr',
      nativeLanguage: 'en',
      maxStageSeats: 6,
    });

    const created = {
      room: {
        id: 'room-abc-123',
        title: 'Morning Coffee',
        topic: 'Pronunciation',
        hostId: 'u-host',
        targetLanguage: 'fr',
        nativeLanguage: 'en',
        maxStageSeats: 6,
        speakers: ['u-host'],
        participantCount: 0,
        handRaiseCount: 0,
      },
      mediaUrl: 'wss://example.invalid',
      mediaToken: 'create-token',
      role: 'HOST',
      canPublishAudio: true,
    };
    req.flush(created);

    const base = '/api/v1/voice-rooms/room-abc-123';
    const join = await vi.waitFor(
      () => {
        harness.detectChanges();
        return httpMock.expectOne({ url: `${base}/participants/join`, method: 'POST' });
      },
      { timeout: 3000 },
    );
    httpMock.expectNone(`${base}/participants/snapshot`);
    expect(connect).not.toHaveBeenCalled();
    const joinedRoom = { ...created.room, participantCount: 1 };
    join.flush({ ...created, room: joinedRoom, mediaToken: 'join-token' });

    const snap = await vi.waitFor(() => {
      harness.detectChanges();
      return httpMock.expectOne(`${base}/participants/snapshot`);
    });
    snap.flush({
      room: joinedRoom,
      role: 'HOST',
      snapshot: {
        speakers: [{ userId: 'u-host', displayName: 'Amina', isReconnecting: false }],
        audienceCount: 0,
        audience: { audiencePreview: [], nextCursor: null, hasMoreAudience: false },
        handRaiseQueue: [],
        chat: { comments: [], topic: null, muted: false, mutedUsers: [], reactions: [] },
      },
    });
    expect(connect).toHaveBeenCalledWith(expect.objectContaining({ mediaToken: 'join-token' }));
    expect(roomStore.resumeRoomId()).toBe(joinedRoom.id);
    expect(router.url).toBe('/room/room-abc-123');
    expect(toastSpy.show).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(`${LAST_ROOM_TITLE_STORAGE_PREFIX}u-host`)).toBe(
      'Morning Coffee',
    );
  });

  it('prefills the banner topic and language without creating a room on dismiss', async () => {
    const launcher = TestBed.inject(RoomLauncher);
    const http = TestBed.inject(HttpTestingController);
    window.localStorage.setItem(`${LAST_ROOM_TITLE_STORAGE_PREFIX}u-host`, 'Old title');
    launcher.openStartRoom(undefined, 'fr', 'Quel lieu veux-tu visiter ?');

    await vi.waitFor(() => expect(dialogSpy.open).toHaveBeenCalledTimes(1));
    expect(dialogSpy.open.mock.calls[0]?.[1]?.data?.defaults).toMatchObject({
      title: 'Quel lieu veux-tu visiter ?',
      topic: 'Quel lieu veux-tu visiter ?',
      targetLanguage: 'fr',
    });
    http.expectNone((request) => request.method === 'POST' && request.url.includes('/voice-rooms'));
  });

  it('prefills the last room title only for the signed-in user', async () => {
    const launcher = TestBed.inject(RoomLauncher);

    launcher.openStartRoom();
    window.localStorage.setItem(`${LAST_ROOM_TITLE_STORAGE_PREFIX}u-host`, 'Coffee & travel');
    window.localStorage.setItem(`${LAST_ROOM_TITLE_STORAGE_PREFIX}u-other`, 'Other title');

    await vi.waitFor(() => expect(dialogSpy.open).toHaveBeenCalledTimes(1));
    const dialogConfig = dialogSpy.open.mock.calls[0]?.[1];
    expect(dialogConfig?.data?.defaults?.title).toBe('Coffee & travel');
  });

  it('prefills defaults from user profile and notifies when backend returns an already-open room', async () => {
    window.localStorage.removeItem('SadaFM:last-room-prefs');
    const launcher = TestBed.inject(RoomLauncher);
    const identity = TestBed.inject(IdentityStore);
    const httpMock = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    identity.setProfile({
      id: 'u-host',
      username: 'amina',
      displayName: 'Amina',
      gender: 'FEMALE',
      nativeLanguage: 'ar-MA',
      nativeLanguages: ['ar-MA'],
      learningLanguages: [{ languageCode: 'ja' }],
      createdAt: '2026-01-01T00:00:00Z',
    });

    launcher.openStartRoom();
    await vi.waitFor(() => expect(dialogSpy.open).toHaveBeenCalledTimes(1));
    const dialogConfig = dialogSpy.open.mock.calls[0]?.[1];
    expect(dialogConfig?.data?.defaults).toEqual({
      targetLanguage: 'ja',
      nativeLanguage: 'ar',
      maxStageSeats: 8,
    });

    const submit = dialogConfig?.data?.submit;
    expect(submit).toBeDefined();
    const submitPromise = submit!({
      title: 'Brand New Room',
      topic: 'Just chatting',
      targetLanguage: 'ja',
      nativeLanguage: 'ar',
      maxStageSeats: 8,
    });
    const req = httpMock.expectOne('/api/v1/voice-rooms');
    req.flush({
      room: {
        id: 'existing-room-1',
        title: 'Earlier Open Room',
        topic: 'Still live',
        hostId: 'u-host',
        targetLanguage: 'ja',
        nativeLanguage: 'ar',
        maxStageSeats: 8,
        speakers: ['u-host'],
        participantCount: 1,
        handRaiseCount: 0,
      },
      mediaUrl: 'wss://example.invalid',
      mediaToken: 'tok',
      role: 'HOST',
      canPublishAudio: true,
    });

    expect(await submitPromise).toBeNull();
    expect(toastSpy.show).toHaveBeenCalledWith(
      'You already have a room open — taking you there.',
    );
    expect(window.localStorage.getItem(`${LAST_ROOM_TITLE_STORAGE_PREFIX}u-host`)).toBe(
      'Earlier Open Room',
    );

    launcher.openStartRoom();
    await vi.waitFor(() => expect(dialogSpy.open).toHaveBeenCalledTimes(2));
    expect(dialogSpy.open.mock.calls[1]?.[1]?.data?.defaults?.title).toBe('Earlier Open Room');
  });

  it('uses preferredTargetLanguage filter and avoids native/target collision', async () => {
    window.localStorage.removeItem('SadaFM:last-room-prefs');
    const launcher = TestBed.inject(RoomLauncher);
    const identity = TestBed.inject(IdentityStore);
    identity.setProfile({
      id: 'u-host',
      username: 'amina',
      displayName: 'Amina',
      gender: 'FEMALE',
      nativeLanguage: 'fr',
      nativeLanguages: ['fr'],
      learningLanguages: [{ languageCode: 'ja' }],
      createdAt: '2026-01-01T00:00:00Z',
    });

    launcher.openStartRoom(undefined, 'fr');
    await vi.waitFor(() => expect(dialogSpy.open).toHaveBeenCalledTimes(1));
    const dialogConfig = dialogSpy.open.mock.calls[0]?.[1];
    expect(dialogConfig?.data?.defaults).toEqual({
      targetLanguage: 'fr',
      nativeLanguage: 'en',
      maxStageSeats: 8,
    });
  });
});
