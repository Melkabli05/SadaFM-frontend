import { BreakpointObserver } from '@angular/cdk/layout';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { computed, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Component } from '@angular/core';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { BehaviorSubject, filter, firstValueFrom, from } from 'rxjs';
import { vi } from 'vitest';
import { LiveRoomStore } from '../../features/room/store/live-room-store';
import { VoiceRoomDto } from '../../shared/models/voice-room.model';
import { ToastNotifier } from '../../core/services/toast-notifier';
import { ChatsAvailability } from '../../core/services/chats-availability';
import { NotificationStreamService } from '../../features/notifications/data-access/notification-stream.service';
import type { DmStreamEvent } from '../../features/dm/models/dm.models';
import { DmSseBridgeService } from '../../features/dm/data-access/dm-sse-bridge.service';
import { MainLayout } from './main-layout';
import { IdentityStore } from '../../core/auth/identity';

@Component({ selector: 'app-test-stub', template: '' })
class TestStubPage {}

describe('MainLayout', () => {
  const phoneBreakpoint$ = new BehaviorSubject({
    matches: false,
    breakpoints: {},
  });
  const breakpointStub = {
    observe: () => phoneBreakpoint$.asObservable(),
    isMatched: () => false,
  };
  const dialogSpy = {
    getDialogById: vi.fn(() => undefined),
    open: vi.fn(() => ({ afterClosed: () => from([undefined]) })),
  };
  const toastSpy = { show: vi.fn() };
  const room = signal<VoiceRoomDto | null>(null);
  const roomStore = {
    connectionState: signal({ status: 'idle' } as const),
    room: room.asReadonly(),
    roomId: computed(() => room()?.id ?? null),
    practiseLangLabel: signal('French'),
    stage: {
      isHost: signal(false),
      isCurrentUserOnStage: signal(false),
    },
  };

  beforeEach(async () => {
    room.set(null);
    phoneBreakpoint$.next({ matches: false, breakpoints: {} });
    dialogSpy.open.mockClear();
    toastSpy.show.mockClear();
    await TestBed.configureTestingModule({
      imports: [MainLayout],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'rooms', component: TestStubPage },
          { path: 'chats', component: TestStubPage },
          { path: 'chats/:id', component: TestStubPage },
          { path: 'notifications', component: TestStubPage },
        ]),
        {
          provide: AuthService,
          useValue: {
            isLoading$: from([false]),
            isAuthenticated$: from([true]),
            user$: from([{ 'https://sadafm.app/user_id': 'u-1', name: 'Amina' }]),
            error$: from([null]),
            getAccessTokenSilently: () => from(['tok']),
            loginWithRedirect: vi.fn(),
            logout: () => from([undefined]),
          },
        },
        { provide: BreakpointObserver, useValue: breakpointStub },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: ToastNotifier, useValue: toastSpy },
        { provide: LiveRoomStore, useValue: roomStore },
      ],
    }).compileComponents();
  });

  it('should render sidebar, banner, router outlet, and mobile tabbar', () => {
    const fixture = TestBed.createComponent(MainLayout);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-sidebar')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('app-inroom-banner')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('app-mobile-tabbar')).toBeTruthy();
    expect(fixture.componentInstance.isPhoneViewport()).toBe(false);
  });

  it('keeps an existing account without a stored gender in the normal app', async () => {
    const identity = TestBed.inject(IdentityStore);
    identity.setProfile({
      id: 'u-1',
      displayName: 'Amina',
      username: 'amina',
      nativeLanguage: 'ar',
      nativeLanguages: ['ar'],
      learningLanguages: [],
      createdAt: '2026-01-01T00:00:00Z',
    });
    const router = TestBed.inject(Router);
    router.resetConfig([...router.config, { path: 'profile', component: TestStubPage }]);

    const navigate = vi.spyOn(router, 'navigate');
    const fixture = TestBed.createComponent(MainLayout);
    await router.navigateByUrl('/rooms');
    fixture.detectChanges();
    await Promise.resolve();
    fixture.detectChanges();

    expect(router.url).toBe('/rooms');
    expect(navigate).not.toHaveBeenCalledWith(['/profile']);
    expect(fixture.nativeElement.querySelector('.onboarding-active')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-sidebar')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('app-mobile-tabbar')).toBeTruthy();
  });

  it('places mobile inbox navigation beneath the outlet, retaining only the top player slot in a thread', async () => {
    phoneBreakpoint$.next({ matches: true, breakpoints: {} });
    const fixture = TestBed.createComponent(MainLayout);
    const router = TestBed.inject(Router);
    fixture.detectChanges();

    await router.navigateByUrl('/chats');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('app-mobile-tabbar')).toHaveLength(1);
    expect(host.querySelector('.chat-bottom-stack app-mobile-tabbar')).toBeTruthy();
    expect(host.querySelector('.chat-bottom-stack .mobile-golive-fab')).toBeNull();
    expect(host.querySelector('.chat-bottom-stack app-inroom-banner')).toBeFalsy();

    room.set({
      id: 'room',
      title: 'Practice',
      topic: '',
      hostId: 'host',
      targetLanguage: 'fr',
      nativeLanguage: 'en',
      maxStageSeats: 6,
      speakers: ['host'],
      participantCount: 1,
      handRaiseCount: 0,
    });
    fixture.detectChanges();
    expect(host.querySelectorAll('app-inroom-banner')).toHaveLength(1);
    expect(host.querySelector('.chat-bottom-stack app-inroom-banner')).toBeTruthy();

    await router.navigateByUrl('/chats/thread-1');
    fixture.detectChanges();
    expect(host.querySelector('.chat-bottom-stack')).toBeFalsy();
    expect(host.querySelectorAll('app-inroom-banner')).toHaveLength(1);
    expect(host.querySelector('app-mobile-tabbar')).toBeFalsy();
  });

  it.each([
    { kind: 'TEXT', title: 'New message', label: 'New message. Open chat' },
    { kind: 'ROOM_INVITE', title: 'Room invitation', label: 'Room invitation. View in chat' },
  ] as const)('shows $title without moving focus and only opens the chat on activation', async ({ kind, title, label }) => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    let receiveNotice: (event: DmStreamEvent) => void = () => undefined;
    const accountId = signal<string | null>('u-1');
    const canNavigate = signal(true);
    TestBed.overrideProvider(ChatsAvailability, {
      useValue: { available: computed(() => !!accountId()), accountId, canNavigate },
    });
    TestBed.overrideProvider(NotificationStreamService, {
      useValue: {
        start: () => () => undefined, stop: () => undefined,
        subscribeDm: ({ event }: { event: (account: string, payload: DmStreamEvent) => void }) => {
          receiveNotice = (notice) => event('u-1', notice);
          return () => { receiveNotice = () => undefined; };
        },
      },
    });
    TestBed.overrideProvider(DmSseBridgeService, { useValue: {} });
    const fixture = TestBed.createComponent(MainLayout);
    const router = TestBed.inject(Router);
    const http = TestBed.inject(HttpTestingController);
    await router.navigateByUrl('/rooms');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    http.expectOne({ method: 'GET', url: '/api/v1/dm/unread-count' }).flush({ unreadConversations: 124 });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.componentInstance.attention.badgeCount()).toBe(124);
    });
    const links = [...host.querySelectorAll<HTMLAnchorElement>('a[href="/chats"]')];
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link.getAttribute('aria-label')).toBe(
        'Chats, 124 unread conversations',
      );
      expect(link.querySelector('app-count-badge')?.textContent?.trim()).toBe('99+');
    }
    const conversationId = '0265dcec-2633-4f90-b2d0-41729bdea014';
    const messageId = 'e6965f27-3f6c-466f-ad65-2768ff609495';
    host.querySelector('main')?.focus();
    receiveNotice({
      type: 'DM_MESSAGE_CREATED', actorId: 'peer', conversationId, muted: false, request: false,
      message: {id: messageId, clientMsgId: messageId, conversationId, senderId: 'peer', kind,
        hasVoiceNote: false, deleted: false, reactions: [], createdAt: '2026-01-01T00:00:00Z'},
    });
    fixture.detectChanges();
    const banner = host.querySelector('app-messaging-notice-banner')!;
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(banner.textContent).toContain(title);
      },
      { timeout: 1_500 },
    );
    expect(document.activeElement).toBe(host.querySelector('main'));
    expect(router.url).toBe('/rooms');
    const action = banner.querySelector<HTMLButtonElement>('.open')!;
    expect(action.getAttribute('aria-label')).toBe(label);
    const navigated = firstValueFrom(
      router.events.pipe(filter((event) => event instanceof NavigationEnd)),
    );
    action.click();
    http
      .expectOne({ method: 'GET', url: `/api/v1/dm/conversations/${conversationId}` })
      .flush({ id: conversationId, state: 'ACTIVE' });
    await navigated;
    fixture.detectChanges();
    expect(router.url).toBe(`/chats/${conversationId}`);
    expect(banner.querySelector('.open')).toBeNull();

    receiveNotice({
      type: 'DM_MESSAGE_CREATED', actorId: 'peer', conversationId, muted: false, request: false,
      message: {id: messageId, clientMsgId: messageId, conversationId, senderId: 'peer', kind,
        hasVoiceNote: false, deleted: false, reactions: [], createdAt: '2026-01-01T00:00:00Z'},
    });
    fixture.detectChanges();
    expect(banner.querySelector('.open')).toBeNull();

    await router.navigateByUrl('/rooms');
    accountId.set(null);
    fixture.detectChanges();
    expect(host.querySelectorAll('a[href="/chats"]')).toHaveLength(2);
    canNavigate.set(false);
    fixture.detectChanges();
    expect(host.querySelector('a[href="/chats"]')).toBeNull();
    vi.restoreAllMocks();
  });

  it('moves keyboard focus to main without changing the URL when using the skip link', () => {
    const fixture = TestBed.createComponent(MainLayout);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('.skip-link') as HTMLAnchorElement;
    const main = fixture.nativeElement.querySelector('main') as HTMLElement;
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });

    link.focus();
    link.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(main);
    expect(main.tabIndex).toBe(-1);
  });

  it('should reflect RoomsStore liveCount changes from real SSE events', () => {
    const fixture = TestBed.createComponent(MainLayout);
    fixture.componentInstance.roomsStore.applyFeedEvent({
      type: 'SNAPSHOT',
      rooms: [
        {
          id: 'r-1',
          title: 'Room 1',
          topic: '',
          hostId: 'u-1',
          targetLanguage: 'en',
          nativeLanguage: 'es',
          maxStageSeats: 6,
          speakers: ['u-1'],
          participantCount: 2,
          handRaiseCount: 0,
        },
        {
          id: 'r-2',
          title: 'Room 2',
          topic: '',
          hostId: 'u-2',
          targetLanguage: 'fr',
          nativeLanguage: 'en',
          maxStageSeats: 6,
          speakers: ['u-2'],
          participantCount: 3,
          handRaiseCount: 0,
        },
      ],
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.roomsStore.liveCount()).toBe(2);
    fixture.componentInstance.roomsStore.hideRoom('r-1');
    fixture.detectChanges();

    expect(fixture.componentInstance.roomsStore.liveCount()).toBe(1);
  });

  it('preserves ended room state across feed snapshots and clears it when a room reopens', () => {
    const fixture = TestBed.createComponent(MainLayout);
    const rooms = fixture.componentInstance.roomsStore;
    rooms.applyFeedEvent({ type: 'ROOM_CLOSED', roomId: 'r-closed' });
    rooms.applyFeedEvent({ type: 'SNAPSHOT', rooms: [] });

    expect(rooms.closedRoomIds().has('r-closed')).toBe(true);

    rooms.applyFeedEvent({
      type: 'ROOM_OPENED',
      room: {
        id: 'r-closed',
        title: 'Reopened room',
        topic: '',
        hostId: 'u-1',
        targetLanguage: 'en',
        nativeLanguage: 'es',
        maxStageSeats: 6,
        speakers: ['u-1'],
        participantCount: 1,
        handRaiseCount: 0,
      },
    });

    expect(rooms.closedRoomIds().has('r-closed')).toBe(false);
  });

  it('shows the current room title from the room state', () => {
    const fixture = TestBed.createComponent(MainLayout);
    room.set({
      id: 'room',
      title: 'Practice',
      topic: '',
      hostId: 'host',
      targetLanguage: 'fr',
      nativeLanguage: 'en',
      maxStageSeats: 6,
      speakers: ['host'],
      participantCount: 1,
      handRaiseCount: 0,
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.banner-room-name')?.textContent).toContain(
      'Practice',
    );

    room.update((current) =>
      current ? { ...current, title: 'Renamed room', maxStageSeats: 9 } : null,
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.banner-room-name')?.textContent).toContain(
      'Renamed room',
    );

    room.set(null);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.inroom-banner')?.hasAttribute('hidden')).toBe(
      true,
    );
  });

  it('should open StartRoomDialog when requested by an authenticated user', async () => {
    const fixture = TestBed.createComponent(MainLayout);
    fixture.detectChanges();

    fixture.componentInstance.onOpenStartRoom();
    await vi.waitFor(() => expect(dialogSpy.open).toHaveBeenCalled());
  });

  it('opens and closes the Material notifications drawer on desktop/tablet and redirects /notifications to /rooms', async () => {
    const fixture = TestBed.createComponent(MainLayout);
    const router = TestBed.inject(Router);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('mat-sidenav-container')).toBeTruthy();
    expect(fixture.componentInstance.showNotificationsDrawer()).toBe(false);
    expect(fixture.nativeElement.querySelector('app-notification-inbox')).toBeNull();

    // Clicking sidebar Alerts toggles the Material drawer in place
    const alertsBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      'app-sidebar [data-view="notifications"]',
    );
    alertsBtn?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.showNotificationsDrawer()).toBe(true);
    expect(fixture.nativeElement.querySelector('app-notification-inbox')).toBeTruthy();
    const closeBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      '.notifications-drawer-close-btn',
    );
    expect(closeBtn).toBeTruthy();
    closeBtn?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.showNotificationsDrawer()).toBe(false);
    // Remains mounted until MatSidenav finishes slide-out animation
    expect(fixture.componentInstance.renderNotificationsDrawer()).toBe(true);
    fixture.componentInstance.onNotificationsDrawerClosed();
    fixture.detectChanges();
    expect(fixture.componentInstance.renderNotificationsDrawer()).toBe(false);
    expect(fixture.nativeElement.querySelector('app-notification-inbox')).toBeNull();

    // Direct navigation to /notifications on desktop/tablet opens drawer and redirects to /rooms
    await router.navigateByUrl('/notifications');
    fixture.detectChanges();
    await vi.waitFor(() => {
      expect(fixture.componentInstance.showNotificationsDrawer()).toBe(true);
      expect(router.url).toBe('/rooms');
    });

    // Switching to phone viewport closes the desktop drawer
    phoneBreakpoint$.next({ matches: true, breakpoints: {} });
    fixture.detectChanges();
    expect(fixture.componentInstance.showNotificationsDrawer()).toBe(false);
  });
});
