import { OverlayContainer } from '@angular/cdk/overlay';
import { Location } from '@angular/common';
import { httpErrorInterceptor } from '../../../../core/http/http-error.interceptor';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '@auth0/auth0-angular';
import { EMPTY, from } from 'rxjs';
import { vi } from 'vitest';
import { provideNoopAuthForTests } from '../../../../core/auth/auth.providers';
import { IdentityStore } from '../../../../core/auth/identity';
import { ToastNotifier } from '../../../../core/services/toast-notifier';
import { EngagementGamificationApi } from '../../../../shared/data-access/engagement-gamification-api';
import type { LiveKitListener } from '../../models/livekit.model';
import { LIVEKIT_CONNECTOR } from '../../tokens/livekit-connector.token';
import {
  STAGE_MIC_PERMISSION_REQUESTER,
  type MicPermissionResult,
} from '../../tokens/stage-mic-permission.token';
import { LiveRoomStore } from '../../store/live-room-store';
import { ROOM_ROUTES } from '../../room.routes';
import { RoomPage } from './room-page';

@Component({ template: 'Live rooms' })
class HallwayRoute {}

describe('RoomPage', () => {
  afterEach(() => TestBed.inject(LiveRoomStore).rememberRoom(null));
  const toastSpy = { show: vi.fn() };
  const dialogSpy = {
    open: vi.fn(),
    closeAll: vi.fn(),
  };

  beforeEach(async () => {
    toastSpy.show.mockReset();
    dialogSpy.open.mockClear();
    dialogSpy.closeAll.mockClear();
    await TestBed.configureTestingModule({
      imports: [RoomPage],
      providers: [
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        provideRouter(
          [
            { path: 'room', children: ROOM_ROUTES },
            { path: 'rooms', component: HallwayRoute },
          ],
          withComponentInputBinding(),
        ),
        LiveRoomStore,
        { provide: ToastNotifier, useValue: toastSpy },
        { provide: EngagementGamificationApi, useValue: { getMyProgress: () => EMPTY } },
      ],
    })
      .overrideProvider(MatDialog, { useValue: dialogSpy })
      .compileComponents();
    TestBed.inject(LiveRoomStore).rememberRoom(null);
  });

  it('compacts the focused room for either keyboard viewport without double padding or treating zoom as a keyboard', async () => {
    const viewport = new EventTarget();
    let visualHeight = 740;
    let layoutHeight = 740;
    let scale = 1;
    const previous = Object.getOwnPropertyDescriptor(window, 'visualViewport');
    const previousHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight');
    Object.defineProperty(viewport, 'height', { get: () => visualHeight });
    Object.defineProperty(viewport, 'scale', { get: () => scale });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
    Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => layoutHeight });
    const fixture = TestBed.createComponent(RoomPage);
    fixture.componentRef.setInput('id', 'typing');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const field = document.createElement('textarea');
    root.append(field);
    field.focus();
    const page = fixture.componentInstance;
    const check = async (open: boolean, offset: number) => {
      viewport.dispatchEvent(new Event('resize'));
      await vi.waitFor(() => {
        expect(page.keyboardOpen()).toBe(open);
        expect(page.keyboardOffset()).toBe(offset);
      });
    };

    try {
      layoutHeight = visualHeight = 450; // Chrome: interactive-widget=resizes-content.
      await check(true, 0);
      layoutHeight = 740; // Safari: only the visual viewport shrinks.
      await check(true, 290);
      visualHeight = 740;
      await check(false, 0);
      scale = 2;
      visualHeight = 370;
      await check(false, 0);
    } finally {
      fixture.destroy();
      if (previous) Object.defineProperty(window, 'visualViewport', previous);
      else Reflect.deleteProperty(window, 'visualViewport');
      if (previousHeight) Object.defineProperty(window, 'innerHeight', previousHeight);
    }
  });

  it('hydrates the room from join and fetches audience pages only on demand', async () => {
    const fixture = TestBed.createComponent(RoomPage);
    const store = TestBed.inject(LiveRoomStore);
    const http = TestBed.inject(HttpTestingController);
    vi.spyOn(store.audio, 'connect').mockResolvedValue(true);
    const room = {
      id: 'current',
      hostId: 'host',
      title: 'Practice',
      topic: '',
      targetLanguage: 'ar',
      nativeLanguage: 'en',
      maxStageSeats: 8,
      speakers: ['host'],
      participantCount: 1,
      handRaiseCount: 0,
    };
    const base = '/api/v1/voice-rooms/current';
    fixture.componentRef.setInput('id', room.id);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Joining room');
    expect(fixture.nativeElement.querySelector('app-room-controls')).toBeNull();

    const join = await vi.waitFor(() => http.expectOne(base + '/participants/join'));
    join.flush({
      room,
      role: 'LISTENER',
      canPublishAudio: false,
      isChatMuted: true,
      mediaUrl: 'wss://example.invalid',
      mediaToken: 'token',
      snapshot: {
        speakers: [{ userId: 'host', displayName: 'Cached speaker', nativeLanguage: 'en' }],
        audienceCount: 301,
        audience: {
          audiencePreview: [{ userId: 'listener', displayName: 'First listener' }],
          hasMoreAudience: true,
          nextCursor: 'listener',
        },
        handRaiseQueue: [],
        chat: {
          comments: [
            {
              id: 'comment',
              authorId: 'host',
              type: 'TEXT',
              content: 'Bundled comment',
              createdAt: '2026-01-01T00:00:00Z',
            },
          ],
          muted: true,
          topic: 'Travel',
          mutedUsers: [],
          reactions: [],
        },
      },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const composer = fixture.nativeElement.querySelector('#composerInput') as HTMLTextAreaElement;
    expect(composer.readOnly).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Cached speaker');
    expect(fixture.nativeElement.textContent).toContain('Bundled comment');
    expect(fixture.nativeElement.textContent).toContain('301 listeners');
    http.expectNone((request) => request.method === 'GET' && request.url.startsWith(base));

    for (const selector of [
      'app-room-toolbar',
      'app-room-stage',
      'app-room-audience',
      'app-room-controls',
      'app-room-discussion',
    ]) {
      expect(fixture.nativeElement.querySelector(selector)).toBeTruthy();
    }

    const audience = fixture.nativeElement.querySelector('app-room-audience') as HTMLElement;
    const more = Array.from(audience.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Show more'),
    );
    expect(more).toBeDefined();
    more!.click();
    TestBed.tick();
    http.expectOne(base + '/participants/audience?cursor=listener').flush({
      audiencePreview: [{ userId: 'next', displayName: 'Next listener' }],
      hasMoreAudience: false,
      nextCursor: null,
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(audience.textContent).toContain('Next listener');
    expect(audience.textContent).not.toContain('Show more');
    http.verify();
  });

  async function joinForHeaderAction(role: 'HOST' | 'LISTENER') {
    const fixture = TestBed.createComponent(RoomPage);
    const store = TestBed.inject(LiveRoomStore);
    const http = TestBed.inject(HttpTestingController);
    vi.spyOn(store.audio, 'connect').mockResolvedValue(true);
    fixture.componentRef.setInput('id', 'current');
    fixture.detectChanges();
    const base = '/api/v1/voice-rooms/current';
    const join = await vi.waitFor(() => http.expectOne(base + '/participants/join'));
    join.flush({
      room: {
        id: 'current',
        title: 'Practice',
        hostId: 'host',
        targetLanguage: 'ar',
        nativeLanguage: 'en',
        maxStageSeats: 8,
        speakers: ['host'],
        participantCount: 2,
        handRaiseCount: 0,
      },
      role,
      canPublishAudio: role === 'HOST',
      mediaUrl: 'wss://example.invalid',
      mediaToken: 'local',
      snapshot: {
        speakers: [{ userId: 'host', displayName: 'Host' }],
        audienceCount: 1,
        audience: { audiencePreview: [], nextCursor: null, hasMoreAudience: false },
        handRaiseQueue: [],
        chat: { comments: [], muted: false, mutedUsers: [], reactions: [], topic: null },
      },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const header = fixture.nativeElement.querySelector('app-room-toolbar') as HTMLElement;
    return { fixture, store, http, base, header };
  }

  it('keeps the composer focused and retains a failed draft until the retry is acknowledged', async () => {
    const { fixture, http, base } = await joinForHeaderAction('HOST');
    const root = fixture.nativeElement as HTMLElement;
    const textarea = root.querySelector<HTMLTextAreaElement>('#composerInput')!;
    textarea.focus();
    textarea.value = 'Hello room';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const send = () => {
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
      fixture.detectChanges();
      return http.expectOne({ method: 'POST', url: base + '/comments' });
    };
    send().flush({ detail: 'Temporary failure' }, { status: 500, statusText: 'Server error' });
    fixture.detectChanges();
    expect(textarea.value).toBe('Hello room');
    expect(document.activeElement).toBe(textarea);

    send().flush({
      id: 'comment',
      authorId: 'host',
      type: 'TEXT',
      content: 'Hello room',
      createdAt: '2026-01-01T00:00:00Z',
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(textarea.value).toBe('');
    expect(document.activeElement).toBe(textarea);
  });

  it('closes the host room only after confirmation and keeps it open on backend failure', async () => {
    const { fixture, store, http, base, header } = await joinForHeaderAction('HOST');
    const more = header.querySelector<HTMLButtonElement>('#roomMoreBtn');
    expect(more).not.toBeNull();
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const chooseEndRoom = () => {
      more?.click();
      fixture.detectChanges();
      expect(overlay.querySelector('#editRoomMenuItem')).not.toBeNull();
      overlay.querySelector<HTMLButtonElement>('#roomEndMenuItem')!.click();
      fixture.detectChanges();
    };
    dialogSpy.open.mockReturnValueOnce({ afterClosed: () => from(Promise.resolve(false)) });
    chooseEndRoom();
    await Promise.resolve();
    http.expectNone({ method: 'DELETE', url: base });

    dialogSpy.open.mockReturnValue({ afterClosed: () => from(Promise.resolve(true)) });
    chooseEndRoom();
    const rejected = await vi.waitFor(() => http.expectOne({ method: 'DELETE', url: base }));
    rejected.flush({ detail: 'Host required' }, { status: 403, statusText: 'Forbidden' });
    await vi.waitFor(() => expect(toastSpy.show).toHaveBeenCalledWith('Host required'));
    expect(store.roomId()).toBe('current');
    expect(navigate).not.toHaveBeenCalled();

    chooseEndRoom();
    const accepted = await vi.waitFor(() => http.expectOne({ method: 'DELETE', url: base }));
    accepted.flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith(['/rooms']));
    expect(store.room()).toBeNull();
    http.verify();
  });

  it.each([204, 503])('logs out after the leave endpoint returns %i', async (status) => {
    const { store, http, base, header } = await joinForHeaderAction('LISTENER');
    expect(header.querySelector('#editRoomBtn')).toBeNull();
    expect(header.querySelector('#endRoomBtn')).toBeNull();
    expect(header.querySelector('[aria-label="Log out"]')).toBeNull();
    const logout = vi
      .spyOn(TestBed.inject(AuthService), 'logout')
      .mockReturnValue(from(Promise.resolve()));
    void store.signOut();
    const leave = await vi.waitFor(() =>
      http.expectOne({ method: 'POST', url: base + '/participants/leave' }),
    );
    expect(logout).not.toHaveBeenCalled();
    leave.flush(null, { status, statusText: status === 204 ? 'No Content' : 'Unavailable' });
    await vi.waitFor(() =>
      expect(logout).toHaveBeenCalledWith({ logoutParams: { returnTo: window.location.origin } }),
    );
    expect(store.room()).toBeNull();
    http.verify();
  });

  it('redirects a room shortcut and binds the ID on subsequent navigation', async () => {
    const router = TestBed.inject(Router);
    const store = TestBed.inject(LiveRoomStore);
    const enterRoom = vi.spyOn(store, 'enterRoom').mockImplementation((_id, onDone) => {
      onDone?.(true);
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/room', HallwayRoute);
    expect(router.url).toBe('/rooms');

    store.rememberRoom('saved');
    const restored = await harness.navigateByUrl('/room', RoomPage);
    expect(router.url).toBe('/room/saved');
    expect(restored.id()).toBe('saved');
    expect(enterRoom).toHaveBeenCalledWith('saved');

    await harness.navigateByUrl('/room/second', RoomPage);
    expect(enterRoom.mock.calls).toEqual([['saved'], ['second']]);
  });

  it('should notify user when toggling microphone without stage publish permission', () => {
    vi.spyOn(TestBed.inject(LiveRoomStore), 'enterRoom').mockImplementation((_id, onDone) => {
      onDone?.(true);
    });
    const fixture = TestBed.createComponent(RoomPage);
    fixture.componentRef.setInput('id', 'current');
    fixture.detectChanges();

    fixture.componentInstance.facade.toggleMute('current');
    expect(toastSpy.show).toHaveBeenCalledWith('Join the stage to use your mic.');
  });

  it('redirects to /rooms and shows toast when the room ends over LiveKit', async () => {
    let listener!: LiveKitListener;
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [RoomPage],
      providers: [
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        provideRouter(
          [
            { path: 'room', children: ROOM_ROUTES },
            { path: 'rooms', component: HallwayRoute },
          ],
          withComponentInputBinding(),
        ),
        LiveRoomStore,
        {
          provide: LIVEKIT_CONNECTOR,
          useValue: async (
            _url: string,
            _token: string,
            _options: unknown,
            events: LiveKitListener,
          ) => {
            listener = events;
            return {
              setMicrophone: async () => undefined,
              setNoiseIsolation: async () => 'webrtc-fallback' as const,
              selectAudioInputDevice: async () => undefined,
              listAudioInputDevices: async () => [],
              startAudio: async () => undefined,
              disconnect: async () => undefined,
            };
          },
        },
        { provide: ToastNotifier, useValue: toastSpy },
      ],
    }).compileComponents();

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(RoomPage);
    fixture.componentRef.setInput('id', 'current');
    fixture.detectChanges();

    const join = await vi.waitFor(() =>
      http.expectOne('/api/v1/voice-rooms/current/participants/join'),
    );
    join.flush({
      room: {
        id: 'current',
        title: 'Practice',
        hostId: 'host',
        targetLanguage: 'ar',
        nativeLanguage: 'en',
        maxStageSeats: 8,
        speakers: ['host'],
        participantCount: 1,
        handRaiseCount: 0,
      },
      role: 'LISTENER',
      canPublishAudio: false,
      mediaUrl: 'wss://example.invalid',
      mediaToken: 'token',
      snapshot: {
        speakers: [{ userId: 'host', displayName: 'Host', isReconnecting: false }],
        audienceCount: 0,
        audience: { audiencePreview: [], nextCursor: null, hasMoreAudience: false },
        handRaiseQueue: [],
        chat: { comments: [], muted: false, mutedUsers: [], reactions: [], topic: null },
      },
    });
    await vi.waitFor(() => expect(listener).toBeDefined());
    fixture.detectChanges();

    listener.onDisconnected('This room has ended.');
    fixture.detectChanges();

    expect(toastSpy.show).toHaveBeenCalledWith('This room has ended.');
    expect(navigate).toHaveBeenCalledWith(['/rooms']);
    http.verify();
  });

  it('should report false from reloadMessages when not joined to an active room', () => {
    vi.spyOn(TestBed.inject(LiveRoomStore), 'enterRoom').mockImplementation((_id, onDone) => {
      onDone?.(true);
    });
    const fixture = TestBed.createComponent(RoomPage);
    fixture.componentRef.setInput('id', 'current');
    fixture.detectChanges();

    let reloaded: boolean | undefined;
    fixture.componentInstance.facade.retryChat((ok) => {
      reloaded = ok;
    });
    expect(reloaded).toBe(false);
  });

  it('requires confirmation before removing a speaker from the room', async () => {
    const { fixture, http, base } = await joinForHeaderAction('HOST');
    const targetSpeaker = {
      id: 'guest-1',
      name: 'Sam',
      initial: 'S',
      chipClass: 'avatar-chip-blue',
      role: 'speaker' as const,
      muted: false,
      speaking: false,
    };

    dialogSpy.open.mockReturnValueOnce({ afterClosed: () => from(Promise.resolve(false)) });
    fixture.componentInstance.onSpeakerAction({ action: 'remove', speaker: targetSpeaker });
    await Promise.resolve();
    http.expectNone({ method: 'DELETE', url: base + '/participants/guest-1' });

    dialogSpy.open.mockReturnValueOnce({ afterClosed: () => from(Promise.resolve(true)) });
    fixture.componentInstance.onSpeakerAction({ action: 'remove', speaker: targetSpeaker });
    const kick = await vi.waitFor(() =>
      http.expectOne({ method: 'DELETE', url: base + '/participants/guest-1' }),
    );
    kick.flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() =>
      expect(fixture.componentInstance.facade.speakers().some((s) => s.id === 'guest-1')).toBe(
        false,
      ),
    );
    expect(toastSpy.show).not.toHaveBeenCalled();
    http.verify();
  });

  it.each([
    [{ roomInviteConversationId: 'conversation-1' }, ['/chats', 'conversation-1'], 'Back to chat'],
    [{ roomInviteFromAlerts: true }, ['/notifications'], 'Back to alerts'],
  ] as const)(
    'returns to the invitation origin after a failed join',
    async (state, target, label) => {
      const fixture = TestBed.createComponent(RoomPage);
      const http = TestBed.inject(HttpTestingController);
      vi.spyOn(TestBed.inject(Location), 'getState').mockReturnValue(state);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      fixture.componentRef.setInput('id', 'broken-room');
      fixture.detectChanges();

      const join = await vi.waitFor(() =>
        http.expectOne({
          method: 'POST',
          url: '/api/v1/voice-rooms/broken-room/participants/join',
        }),
      );
      join.flush({}, { status: 503, statusText: 'Unavailable' });
      await fixture.whenStable();
      fixture.detectChanges();

      const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'));
      const back = buttons.find((button) => button.textContent?.includes(label));
      expect(back).toBeTruthy();
      back?.click();
      expect(navigate).toHaveBeenCalledWith(target, { replaceUrl: true });
      http.verify();
    },
  );

  it('returns to chat when a confirmed invitation ends before admission', async () => {
    const fixture = TestBed.createComponent(RoomPage);
    const http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(Location), 'getState').mockReturnValue({
      roomInviteConversationId: 'conversation-1',
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentRef.setInput('id', 'expired-room');
    fixture.detectChanges();

    const join = await vi.waitFor(() =>
      http.expectOne({
        method: 'POST',
        url: '/api/v1/voice-rooms/expired-room/participants/join',
      }),
    );
    join.flush({}, { status: 404, statusText: 'Not Found' });
    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(['/chats', 'conversation-1'], {
        replaceUrl: true,
      }),
    );
    expect(toastSpy.show).toHaveBeenCalled();
    http.verify();
  });

  it('offers a Try again button when joining a room fails', async () => {
    const fixture = TestBed.createComponent(RoomPage);
    const http = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('id', 'broken-room');
    fixture.detectChanges();

    const firstAttempt = await vi.waitFor(() =>
      http.expectOne('/api/v1/voice-rooms/broken-room/participants/join'),
    );
    firstAttempt.flush({ detail: 'Temporary error' }, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    fixture.detectChanges();

    const retryBtn = fixture.nativeElement.querySelector(
      '#retryJoinRoomBtn',
    ) as HTMLButtonElement | null;
    expect(retryBtn).toBeTruthy();
    retryBtn?.click();
    fixture.detectChanges();

    const secondAttempt = await vi.waitFor(() =>
      http.expectOne('/api/v1/voice-rooms/broken-room/participants/join'),
    );
    secondAttempt.flush({ detail: 'Still down' }, { status: 503, statusText: 'Unavailable' });
    http.verify();
  });

  it('opens a Material dialog on stage invite, enforces mic permission, joins muted on accept, and never opens duplicates', async () => {
    let micResult: MicPermissionResult = {
      granted: false,
      message: 'Microphone access is blocked. Allow microphone permission and try again.',
    };
    let micInFlight: Promise<MicPermissionResult> | undefined;
    const micRequester = vi.fn(async () => micInFlight ?? micResult);

    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [RoomPage],
      providers: [
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        provideRouter(
          [
            { path: 'room', children: ROOM_ROUTES },
            { path: 'rooms', component: HallwayRoute },
          ],
          withComponentInputBinding(),
        ),
        LiveRoomStore,
        { provide: ToastNotifier, useValue: toastSpy },
        { provide: STAGE_MIC_PERMISSION_REQUESTER, useValue: micRequester },
        { provide: EngagementGamificationApi, useValue: { getMyProgress: () => EMPTY } },
      ],
    }).compileComponents();

    TestBed.inject(IdentityStore).setProfile({
      id: 'listener-1',
      username: 'amina',
      displayName: 'Amina',
      bio: null,
      avatarUrl: null,
      countryCode: null,
      nativeLanguage: 'en',
      nativeLanguages: ['en'],
      learningLanguages: [],
      createdAt: '2026-01-01T00:00:00Z',
    });

    const fixture = TestBed.createComponent(RoomPage);
    const store = TestBed.inject(LiveRoomStore);
    const dialog = TestBed.inject(MatDialog);
    const http = TestBed.inject(HttpTestingController);
    vi.spyOn(store.audio, 'connect').mockResolvedValue(true);

    fixture.componentRef.setInput('id', 'current');
    fixture.detectChanges();
    const base = '/api/v1/voice-rooms/current';
    const join = await vi.waitFor(() => http.expectOne(base + '/participants/join'));
    join.flush({
      room: {
        id: 'current',
        title: 'Practice',
        hostId: 'host',
        targetLanguage: 'ar',
        nativeLanguage: 'en',
        maxStageSeats: 8,
        speakers: ['host'],
        participantCount: 2,
        handRaiseCount: 0,
      },
      role: 'LISTENER',
      canPublishAudio: false,
      mediaUrl: 'wss://example.invalid',
      mediaToken: 'local',
      snapshot: {
        speakers: [{ userId: 'host', displayName: 'Host', isReconnecting: false }],
        audienceCount: 1,
        audience: {
          audiencePreview: [{ userId: 'listener-1', displayName: 'Amina', isReconnecting: false }],
          nextCursor: null,
          hasMoreAudience: false,
        },
        handRaiseQueue: [],
        pendingInvites: ['listener-1'],
        chat: { comments: [], muted: false, mutedUsers: [], reactions: [], topic: null },
      },
    });
    await fixture.whenStable();
    fixture.detectChanges();

    // Opens exactly one Material dialog (no legacy inline banner), centered like other modals
    expect(fixture.nativeElement.querySelector('#stageInvitePrompt')).toBeNull();
    expect(dialog.openDialogs.length).toBe(1);
    const inviteDialogRef = dialog.openDialogs[0];
    expect(inviteDialogRef?._containerInstance._config.width).toBe('440px');
    expect(inviteDialogRef?._containerInstance._config.maxWidth).toBe('calc(100vw - 24px)');
    expect(inviteDialogRef?._containerInstance._config.position).toBeUndefined();
    expect(document.querySelector('#stageInviteTitle')?.textContent).toContain('Stage invitation');

    // Closing the overlay is not a response. A pending invite can be reviewed again.
    inviteDialogRef?.close();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(dialog.openDialogs).toHaveLength(0);
      expect(fixture.componentInstance.showStageInviteShortcut()).toBe(true);
    });
    expect(fixture.componentInstance.facade.hasPendingStageInvite()).toBe(true);
    const reviewInvite = (fixture.nativeElement as HTMLElement).querySelector(
      '#reviewStageInviteBtn',
    ) as HTMLButtonElement;
    expect(reviewInvite.textContent?.trim()).toContain('Stage invite');
    reviewInvite.click();
    await vi.waitFor(() => {
      expect(dialog.openDialogs).toHaveLength(1);
      expect(document.querySelector('#acceptStageInviteBtn')).not.toBeNull();
    });

    // A late permission result from a dismissed dialog must not join the stage.
    let resolveMic!: (result: MicPermissionResult) => void;
    micInFlight = new Promise((resolve) => {
      resolveMic = resolve;
    });
    (document.querySelector('#acceptStageInviteBtn') as HTMLButtonElement).click();
    expect(micRequester).toHaveBeenCalledOnce();
    dialog.openDialogs[0]?.close();
    await vi.waitFor(() => expect(dialog.openDialogs).toHaveLength(0));
    reviewInvite.click();
    await vi.waitFor(() => {
      expect(dialog.openDialogs).toHaveLength(1);
      expect(document.querySelector('#acceptStageInviteBtn')).not.toBeNull();
    });
    resolveMic({ granted: true });
    micInFlight = undefined;
    await fixture.whenStable();
    http.expectNone({ method: 'POST', url: base + '/stage/invite/accept' });

    // 1. Mic permission denied -> keeps dialog open with alert, does NOT hit accept endpoint
    const acceptBtn = document.querySelector('#acceptStageInviteBtn') as HTMLButtonElement;
    acceptBtn.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(document.querySelector('.stage-invite-error')?.textContent).toContain(
        'Microphone access is blocked',
      );
    });
    expect(dialog.openDialogs.length).toBe(1);
    http.expectNone({ method: 'POST', url: base + '/stage/invite/accept' });

    // 2. Grant mic permission and click Accept again -> calls accept, joins muted, closes dialog
    micResult = { granted: true };
    acceptBtn.click();

    const acceptReq = await vi.waitFor(() =>
      http.expectOne({ method: 'POST', url: base + '/stage/invite/accept' }),
    );
    acceptReq.flush({
      room: {
        id: 'current',
        title: 'Practice',
        hostId: 'host',
        targetLanguage: 'ar',
        nativeLanguage: 'en',
        maxStageSeats: 8,
        speakers: ['host', 'listener-1'],
        participantCount: 2,
        handRaiseCount: 0,
      },
      role: 'SPEAKER',
      canPublishAudio: true,
      isSelfMuted: true,
      mediaUrl: 'wss://example.invalid',
      mediaToken: 'speaker-token',
    });
    const selfMuteReq = await vi.waitFor(() =>
      http.expectOne({ method: 'PUT', url: base + '/stage/self-mute' }),
    );
    expect(selfMuteReq.request.body).toEqual({ muted: true });
    selfMuteReq.flush(null);

    await vi.waitFor(() => expect(dialog.openDialogs.length).toBe(0));
    expect(store.muted()).toBe(true);
    http.verify();
  });

  it('keeps an incoming stage invite out of a focused composer and declines only on request', async () => {
    let listener!: LiveKitListener;
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [RoomPage],
      providers: [
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        provideRouter(
          [
            { path: 'room', children: ROOM_ROUTES },
            { path: 'rooms', component: HallwayRoute },
          ],
          withComponentInputBinding(),
        ),
        LiveRoomStore,
        { provide: ToastNotifier, useValue: toastSpy },
        { provide: EngagementGamificationApi, useValue: { getMyProgress: () => EMPTY } },
        {
          provide: LIVEKIT_CONNECTOR,
          useValue: async (
            _url: string,
            _token: string,
            _options: unknown,
            events: LiveKitListener,
          ) => {
            listener = events;
            return {
              setMicrophone: async () => undefined,
              setNoiseIsolation: async () => 'webrtc-fallback' as const,
              selectAudioInputDevice: async () => undefined,
              listAudioInputDevices: async () => [],
              startAudio: async () => undefined,
              disconnect: async () => undefined,
            };
          },
        },
      ],
    }).compileComponents();

    TestBed.inject(IdentityStore).setProfile({
      id: 'listener-1',
      username: 'amina',
      displayName: 'Amina',
      bio: null,
      avatarUrl: null,
      countryCode: null,
      nativeLanguage: 'en',
      nativeLanguages: ['en'],
      learningLanguages: [],
      createdAt: '2026-01-01T00:00:00Z',
    });

    const fixture = TestBed.createComponent(RoomPage);
    const dialog = TestBed.inject(MatDialog);
    const http = TestBed.inject(HttpTestingController);

    fixture.componentRef.setInput('id', 'current');
    fixture.detectChanges();
    const base = '/api/v1/voice-rooms/current';
    const join = await vi.waitFor(() => http.expectOne(base + '/participants/join'));
    join.flush({
      room: {
        id: 'current',
        title: 'Practice',
        hostId: 'host',
        targetLanguage: 'ar',
        nativeLanguage: 'en',
        maxStageSeats: 8,
        speakers: ['host'],
        participantCount: 2,
        handRaiseCount: 1,
      },
      role: 'LISTENER',
      canPublishAudio: false,
      mediaUrl: 'wss://example.invalid',
      mediaToken: 'local',
      snapshot: {
        speakers: [{ userId: 'host', displayName: 'Host', isReconnecting: false }],
        audienceCount: 1,
        audience: {
          audiencePreview: [{ userId: 'listener-1', displayName: 'Amina', isReconnecting: false }],
          nextCursor: null,
          hasMoreAudience: false,
        },
        handRaiseQueue: ['listener-1'],
        pendingInvites: ['listener-1'],
        chat: { comments: [], muted: false, mutedUsers: [], reactions: [], topic: null },
      },
    });
    await vi.waitFor(() => expect(listener).toBeDefined());
    fixture.detectChanges();
    expect(dialog.openDialogs.length).toBe(1);

    // Host accepts listener-1's raised hand -> STAGE_UPDATED seats listener-1 and clears invite
    listener.onRoomEvent({
      type: 'STAGE_UPDATED',
      stage: { speakers: ['host', 'listener-1'], handRaiseQueue: [], pendingInvites: [] },
      timestamp: '2026-01-01T00:00:05Z',
    });
    fixture.detectChanges();

    await vi.waitFor(() => expect(dialog.openDialogs.length).toBe(0));
    http.expectNone({ method: 'POST', url: base + '/stage/invite/decline' });
    expect(toastSpy.show).toHaveBeenCalledWith("Hand accepted — you're on stage.");

    // Move back to audience and receive a fresh invite.
    listener.onRoomEvent({
      type: 'STAGE_UPDATED',
      stage: { speakers: ['host'], handRaiseQueue: [], pendingInvites: [] },
      timestamp: '2026-01-01T00:00:10Z',
    });
    fixture.detectChanges();
    const composer = (fixture.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>(
      '#composerInput',
    )!;
    composer.focus();
    composer.value = 'Keep this draft';
    composer.dispatchEvent(new Event('input', { bubbles: true }));
    listener.onRoomEvent({
      type: 'STAGE_INVITED',
      targetUserId: 'listener-1',
      stage: { speakers: ['host'], handRaiseQueue: [], pendingInvites: ['listener-1'] },
      timestamp: '2026-01-01T00:00:15Z',
    });
    fixture.detectChanges();
    expect(dialog.openDialogs.length).toBe(0);
    expect(document.activeElement).toBe(composer);
    expect(composer.value).toBe('Keep this draft');

    const shortcut = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '#reviewStageInviteBtn',
    )!;
    expect(shortcut).not.toBeNull();
    shortcut.click();
    await vi.waitFor(() => expect(dialog.openDialogs.length).toBe(1));

    // Escape / backdrop dismissal leaves the invitation pending.
    dialog.openDialogs[0]?.close(undefined);
    await vi.waitFor(() => expect(dialog.openDialogs.length).toBe(0));
    http.expectNone({ method: 'POST', url: base + '/stage/invite/decline' });
    expect(fixture.componentInstance.facade.hasPendingStageInvite()).toBe(true);
    fixture.componentInstance.reviewStageInvite();
    const declineButton = await vi.waitFor(() => {
      const button = document.querySelector<HTMLButtonElement>('#declineStageInviteBtn');
      expect(button).not.toBeNull();
      return button!;
    });
    declineButton.click();
    const declineReq = await vi.waitFor(() =>
      http.expectOne({ method: 'POST', url: base + '/stage/invite/decline' }),
    );
    declineReq.flush(null);
    await vi.waitFor(() => expect(dialog.openDialogs.length).toBe(0));
    http.verify();
  });

  it('renders audio recovery banner and offline banner inside the room layout on mobile-safe slot', async () => {
    let listener!: LiveKitListener;
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [RoomPage],
      providers: [
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        provideRouter(
          [
            { path: 'room', children: ROOM_ROUTES },
            { path: 'rooms', component: HallwayRoute },
          ],
          withComponentInputBinding(),
        ),
        LiveRoomStore,
        {
          provide: LIVEKIT_CONNECTOR,
          useValue: async (
            _url: string,
            _token: string,
            _options: unknown,
            events: LiveKitListener,
          ) => {
            listener = events;
            return {
              setMicrophone: async () => undefined,
              setNoiseIsolation: async () => 'webrtc-fallback' as const,
              selectAudioInputDevice: async () => undefined,
              listAudioInputDevices: async () => [],
              selectAudioOutputDevice: async () => undefined,
              listAudioOutputDevices: async () => [],
              startAudio: async () => undefined,
              disconnect: async () => undefined,
            };
          },
        },
        { provide: ToastNotifier, useValue: toastSpy },
      ],
    }).compileComponents();

    const { PwaService } = await import('../../../../core/services/pwa');
    TestBed.inject(PwaService).init();

    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(RoomPage);
    fixture.componentRef.setInput('id', 'current');
    fixture.detectChanges();

    const join = await vi.waitFor(() =>
      http.expectOne('/api/v1/voice-rooms/current/participants/join'),
    );
    join.flush({
      room: {
        id: 'current',
        title: 'Practice',
        hostId: 'host',
        targetLanguage: 'ar',
        nativeLanguage: 'en',
        maxStageSeats: 8,
        speakers: ['host'],
        participantCount: 1,
        handRaiseCount: 0,
      },
      role: 'LISTENER',
      canPublishAudio: false,
      mediaUrl: 'wss://example.invalid',
      mediaToken: 'token',
      snapshot: {
        speakers: [{ userId: 'host', displayName: 'Host', isReconnecting: false }],
        audienceCount: 0,
        audience: { audiencePreview: [], nextCursor: null, hasMoreAudience: false },
        handRaiseQueue: [],
        chat: { comments: [], muted: false, mutedUsers: [], reactions: [], topic: null },
      },
    });
    await vi.waitFor(() => expect(listener).toBeDefined());

    listener.onLinkStatus('connected');
    listener.onSoundBlocked(true);
    window.dispatchEvent(new Event('offline'));
    fixture.detectChanges();

    const bannerHost = fixture.nativeElement.querySelector('.room-layout .room-banner-col');
    expect(bannerHost).not.toBeNull();
    expect(bannerHost?.querySelector('.room-inline-offline-banner')?.textContent).toContain(
      "You're offline",
    );
    expect(bannerHost?.querySelector('.room-inline-offline-banner')?.textContent).toContain(
      "We'll reconnect when you're back online.",
    );
    expect(bannerHost?.querySelector('app-audio-recovery-banner')).toBeNull();

    window.dispatchEvent(new Event('online'));
    fixture.detectChanges();
    expect(bannerHost?.querySelector('.room-inline-offline-banner')).toBeNull();
    const banner = bannerHost?.querySelector('app-audio-recovery-banner');
    expect(banner).not.toBeNull();
    expect(banner?.textContent).toContain('Resume audio');
    http.verify();
  });
});
