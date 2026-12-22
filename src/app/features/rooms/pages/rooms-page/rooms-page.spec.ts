import { BreakpointObserver } from '@angular/cdk/layout';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { provideNoopAuthForTests } from '../../../../core/auth/auth.providers';
import type { DailyDiscoveryCard } from '../../../../core/auth/auth.models';
import { IdentityStore } from '../../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../../core/auth/social-relationship.store';
import { ToastNotifier } from '../../../../core/services/toast-notifier';
import type { VoiceRoomDto } from '../../../../shared/models/voice-room.model';
import { RoomsFacade } from '../../store/rooms.facade';
import { RoomsPage } from './rooms-page';

describe('RoomsPage', () => {
  const toastSpy = { show: vi.fn() };

  beforeEach(async () => {
    toastSpy.show.mockReset();
    await TestBed.configureTestingModule({
      imports: [RoomsPage],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        provideRouter([{ path: 'rooms', component: RoomsPage }]),
        RoomsFacade,
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: ToastNotifier, useValue: toastSpy },
      ],
    }).compileComponents();
  });

  it('should render language filter chips, and room list container', () => {
    const fixture = TestBed.createComponent(RoomsPage);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-rooms-hero')).toBeFalsy();
    expect(fixture.nativeElement.querySelector('app-language-chips')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#live-h')?.textContent).toContain('Happening now');
    expect(fixture.nativeElement.querySelector('.rooms-recap-banner')).toBeNull();
    expect(fixture.nativeElement.querySelector('.profile-welcome')).toBeNull();
  });

  it('shows the one-time profile welcome and focuses the directory from its action', async () => {
    const harness = await RouterTestingHarness.create();
    await TestBed.inject(Router).navigateByUrl('/rooms', { info: 'profile-created' });
    harness.detectChanges();

    const root = harness.routeNativeElement!;
    const welcome = root.querySelector<HTMLElement>('.profile-welcome')!;
    expect(welcome.textContent).toContain('Ready to practise');
    const directory = root.querySelector<HTMLElement>('.rooms-directory')!;
    const focus = vi.spyOn(directory, 'focus');

    welcome.querySelector<HTMLButtonElement>('button')!.click();
    harness.detectChanges();
    expect(root.querySelector('.profile-welcome')).toBeNull();
    expect(focus).toHaveBeenCalledOnce();
  });

  it('hydrates language filter from URL query param and delegates filtering to RoomsStore', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/rooms?lang=ja', RoomsPage);
    const router = TestBed.inject(Router);
    const store = page.facade;

    expect(page.selectedFilter()).toBe('ja');
    expect(store.targetLanguage()).toBe('ja');

    store.applyFeedEvent({
      type: 'SNAPSHOT',
      rooms: [
        {
          id: 'room-1',
          title: 'Tokyo Night Chat',
          topic: 'Daily idioms',
          hostId: 'u-1',
          targetLanguage: 'ja',
          nativeLanguage: 'en',
          maxStageSeats: 6,
          speakers: ['u-1'],
          participantCount: 3,
          handRaiseCount: 0,
          host: { id: 'u-1', displayName: 'Yuki', username: 'yuki', avatarUrl: null },
        },
      ],
    });
    harness.detectChanges();

    const cards = harness.routeNativeElement?.querySelectorAll('app-room-card');
    expect(cards).toHaveLength(1);
    expect(cards?.[0]?.textContent).toContain('Tokyo Night Chat');

    page.onFilterChange('fr');
    await vi.waitFor(() => expect(router.url).toBe('/rooms?lang=fr'));
    expect(store.targetLanguage()).toBe('fr');

    page.onFilterChange('all');
    await vi.waitFor(() => expect(router.url).toBe('/rooms'));
    expect(store.targetLanguage()).toBe('all');
  });

  it.each([true, false])(
    'opens language browsing on the correct surface (mobile: %s) and applies a selection',
    async (mobile) => {
      vi.spyOn(TestBed.inject(BreakpointObserver), 'isMatched').mockReturnValue(mobile);
      const harness = await RouterTestingHarness.create();
      const page = await harness.navigateByUrl('/rooms?lang=ja', RoomsPage);
      harness.detectChanges();

      const trigger = harness.routeNativeElement?.querySelector<HTMLButtonElement>(
        'button[aria-label="Languages: browse languages"]',
      );
      expect(trigger).toBeTruthy();
      trigger?.focus();
      trigger?.click();
      TestBed.tick();

      expect(document.querySelector(
        mobile ? '.sada-picker-dialog' : '.sada-searchable-picker-sheet',
      )).toBeNull();
      const surface = document.querySelector(
        mobile ? '.sada-searchable-picker-sheet' : '.sada-picker-dialog',
      );
      expect(surface?.querySelector('#pickerDialogTitle')?.textContent).toContain('Browse languages');
      expect(surface?.querySelector('[data-picker-value="ja"]')?.getAttribute('aria-selected'))
        .toBe('true');
      const french = surface?.querySelector<HTMLButtonElement>('[data-picker-value="fr"]');
      expect(french).toBeTruthy();
      french?.click();

      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/rooms?lang=fr'));
      expect(page.facade.targetLanguage()).toBe('fr');
      expect(document.activeElement).toBe(trigger);
    },
  );

  it('surfaces factual room recommendations from learning languages and followed hosts', async () => {
    const identity = TestBed.inject(IdentityStore);
    identity.setProfile({
      id: 'me-1',
      username: 'yuki',
      displayName: 'Yuki',
      gender: 'FEMALE',
      nativeLanguage: 'ja',
      nativeLanguages: ['ja'],
      learningLanguages: [{ languageCode: 'fr', proficiencyLevel: 'BEGINNER' }],
      createdAt: '2026-01-01T00:00:00Z',
    });
    TestBed.inject(SocialRelationshipStore).remember('followed-host', { following: true });

    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/rooms', RoomsPage);
    page.facade.applyFeedEvent({
      type: 'SNAPSHOT',
      rooms: [
        {
          id: 'followed-room',
          title: 'Coffee with Camille',
          hostId: 'followed-host',
          host: { id: 'followed-host', displayName: ' Camille ' },
          targetLanguage: 'en',
          nativeLanguage: 'fr',
          maxStageSeats: 6,
          speakers: ['followed-host'],
          participantCount: 3,
          handRaiseCount: 0,
        },
        {
          id: 'learning-room',
          title: 'French practice',
          hostId: 'other-host',
          targetLanguage: 'fr',
          nativeLanguage: 'en',
          maxStageSeats: 6,
          speakers: ['other-host'],
          participantCount: 2,
          handRaiseCount: 0,
        },
        {
          id: 'other-room',
          title: 'English chat',
          hostId: 'third-host',
          targetLanguage: 'en',
          nativeLanguage: 'fr',
          maxStageSeats: 6,
          speakers: ['third-host'],
          participantCount: 2,
          handRaiseCount: 0,
        },
      ],
    });
    harness.detectChanges();

    expect(page.filterChips()).toContainEqual({ value: 'fr', label: 'French' });
    expect(page.displayedRooms().map((room) => room.id)).toEqual([
      'followed-room',
      'learning-room',
      'other-room',
    ]);
    const cards = harness.routeNativeElement?.querySelectorAll('app-room-card');
    expect(cards).toHaveLength(2);
    expect(cards?.[0]?.textContent).toContain('Your learning language');
    expect(cards?.[1]?.querySelector('.room-reason')).toBeNull();
    expect(harness.routeNativeElement?.querySelector('.rooms-live-count')?.textContent).toContain('3 live');
    const banner = harness.routeNativeElement?.querySelector('app-discovery-banner');
    expect(banner?.textContent).toContain('From your connections');
    expect(banner?.querySelector('h2')?.textContent).toBe('Coffee with Camille');
    expect(banner?.querySelector('.banner-meta')?.textContent).toContain('Camille · English');
    expect(banner?.querySelector('.banner-cta')?.getAttribute('aria-label')).toBe('Join room: Coffee with Camille');

    const menu = banner?.querySelector<HTMLButtonElement>('button[aria-label^="Room options"]');
    expect(menu).toBeTruthy();
    menu?.click();
    await vi.waitFor(() => expect(document.querySelector('[role="menu"]')).toBeTruthy());
    expect(document.querySelector('[role="menu"]')?.textContent).toContain('Pin room');
    expect(document.querySelector('[role="menu"]')?.textContent).toContain('View host');
    expect(document.querySelector('[role="menu"]')?.textContent).toContain('Not interested');
    const selected = page.banner()?.state;
    expect(selected?.variant).toBe('social');
    const oldRooms = page.facade.rooms();
    page.facade.applyFeedEvent({
      type: 'SNAPSHOT',
      rooms: [...oldRooms]
        .reverse()
        .map((room) => ({ ...room, participantCount: room.participantCount + 4 })),
    });
    expect(page.banner()?.state).toEqual({ ...selected, liveParticipantCount: (selected?.liveParticipantCount ?? 0) + 4 });
    expect(page.displayedRooms().map(({ id }) => id)).toEqual([
      'followed-room',
      'learning-room',
      'other-room',
    ]);
    TestBed.inject(SocialRelationshipStore).applyRemote('third-host', { following: true });
    expect(page.recommendationByRoomId().get('other-room')?.kind).toBe('followed-host');
    expect(page.displayedRooms().map(({ id }) => id)).toEqual([
      'followed-room',
      'learning-room',
      'other-room',
    ]);
  });

  it('leaves an unverifiable followed room in the filtered directory and shows a daily idea', async () => {
    TestBed.inject(SocialRelationshipStore).remember('host', { following: true });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/rooms?lang=fr', RoomsPage);
    page.facade.applyFeedEvent({ type: 'SNAPSHOT', rooms: [{
      id: 'room', hostId: 'host', title: 'Café', targetLanguage: 'fr', nativeLanguage: 'en',
      host: { id: 'other-person', displayName: 'Not the host' },
      maxStageSeats: 6, speakers: ['host'], participantCount: 1, handRaiseCount: 0,
    }] });
    harness.detectChanges();

    const root = harness.routeNativeElement!;
    expect(page.shownBanner()?.room).toBeNull();
    expect(root.querySelector('.banner-cta')?.textContent).toContain('Start a room');
    expect(root.querySelector('app-room-card')?.textContent).toContain('Café');
    expect(root.querySelector('.rooms-live-count')?.textContent).toContain('1 live');
  });

  it('reacts to room openings, closings and follow changes without replacing an eligible live card', async () => {
    TestBed.inject(IdentityStore).setProfile({
      id: 'me', username: 'mina', displayName: 'Mina', nativeLanguage: 'ar',
      nativeLanguages: ['ar'], learningLanguages: [{ languageCode: 'fr' }],
      createdAt: '2026-01-01T00:00:00Z',
    });
    const relationships = TestBed.inject(SocialRelationshipStore);
    relationships.remember('host-a', { following: true });
    relationships.remember('host-z', { following: true });
    const room = (id: string, hostId: string): VoiceRoomDto => ({
      id, hostId, title: id, host: { id: hostId, displayName: hostId }, targetLanguage: 'fr', nativeLanguage: 'en',
      maxStageSeats: 6, speakers: [hostId], participantCount: 1, handRaiseCount: 0,
    });

    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/rooms', RoomsPage);
    const feed = page.facade;
    feed.applyFeedEvent({ type: 'SNAPSHOT', rooms: [] });
    const starter = page.banner()?.state;
    expect(starter?.variant).toBe('starter');

    feed.applyFeedEvent({ type: 'ROOM_OPENED', room: room('french', 'another-host') });
    expect(page.banner()?.state.variant).toBe('for-you');
    feed.applyFeedEvent({ type: 'ROOM_OPENED', room: room('z', 'host-z') });
    expect(page.banner()?.room?.id).toBe('z');

    const followed = page.banner()?.state;
    feed.applyFeedEvent({
      type: 'ROOM_STATS', roomId: 'z', live: { speakers: ['host-z'], participantCount: 5, handRaiseCount: 0 },
    });
    feed.applyFeedEvent({ type: 'ROOM_OPENED', room: room('a', 'host-a') });
    expect(page.banner()?.state).toEqual({ ...followed, liveParticipantCount: 5 });
    expect(page.banner()?.room?.id).toBe('z');

    feed.applyFeedEvent({ type: 'ROOM_CLOSED', roomId: 'z' });
    expect(page.banner()?.room?.id).toBe('a');
    relationships.remember('host-a', { following: false });
    expect(page.banner()?.state.variant).toBe('for-you');
    feed.applyFeedEvent({ type: 'ROOM_CLOSED', roomId: 'a' });
    feed.applyFeedEvent({ type: 'ROOM_CLOSED', roomId: 'french' });
    expect(page.banner()?.state).toEqual(starter);
  });

  it('keeps the daily starter in place while focused and starts only prefilled setup', async () => {
    TestBed.inject(IdentityStore).setProfile({
      id: 'me', username: 'mina', displayName: 'Mina', nativeLanguage: 'ar',
      nativeLanguages: ['ar'], learningLanguages: [{ languageCode: 'fr' }],
      createdAt: '2026-01-01T00:00:00Z',
    });
    const relationships = TestBed.inject(SocialRelationshipStore);
    relationships.remember('host', { following: true });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/rooms', RoomsPage);
    const setup = vi.spyOn(page.facade, 'startRoomWithTopic').mockImplementation(() => undefined);
    const join = vi.spyOn(page.facade, 'joinRoom').mockResolvedValue(true);
    page.facade.applyFeedEvent({ type: 'SNAPSHOT', rooms: [] });
    harness.detectChanges();

    const daily = page.shownBanner()?.state;
    const root = harness.routeNativeElement!;
    expect(daily?.eyebrow).toBe('Today · French');
    expect(daily?.meta).toBe('');
    expect(root.querySelector('#roomsEmptyHint')?.textContent).toContain('No rooms live right now');
    expect(root.querySelector('#roomsEmptyHint button')).toBeNull();

    const button = root.querySelector<HTMLButtonElement>('.banner-cta')!;
    button.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    page.facade.applyFeedEvent({
      type: 'ROOM_OPENED',
      room: { id: 'r1', hostId: 'host', title: 'French practice', host: { id: 'host', displayName: 'Mina' }, targetLanguage: 'fr', nativeLanguage: 'ar',
        maxStageSeats: 6, speakers: ['host'], participantCount: 1, handRaiseCount: 0 },
    });
    harness.detectChanges();
    expect(page.banner()?.state.variant).toBe('social');
    expect(page.shownBanner()?.state).toEqual(daily);
    expect(root.querySelectorAll('app-room-card')).toHaveLength(1);

    button.click();
    expect(setup).toHaveBeenCalledExactlyOnceWith(daily?.topic, 'fr', expect.anything());
    expect(join).not.toHaveBeenCalled();
    button.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    harness.detectChanges();
    expect(page.shownBanner()?.state.variant).toBe('social');
    expect(root.querySelectorAll('app-room-card')).toHaveLength(0);
    expect(root.querySelector('#roomsEmptyHint')).toBeNull();
    expect(root.querySelector('.rooms-live-count')?.textContent).toContain('1 live');
  });

  it('keeps the banner mounted and updates its starter while a new language feed loads', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/rooms?lang=fr', RoomsPage);
    const root = harness.routeNativeElement!;
    const banner = root.querySelector('app-discovery-banner');
    expect(banner).not.toBeNull();
    expect(page.shownBanner()?.state.language).toBe('fr');

    page.facade.applyFeedEvent({ type: 'SNAPSHOT', rooms: [] });
    harness.detectChanges();
    page.bannerFocused.set(true);
    page.onFilterChange('en');
    harness.detectChanges();

    expect(page.roomAvailabilityUnknown()).toBe(true);
    expect(root.querySelector('app-discovery-banner')).toBe(banner);
    expect(page.shownBanner()?.state.language).toBe('en');
    expect(page.shownBanner()?.state.ctaLabel).toBe('Start a room');

    page.facade.applyFeedEvent({ type: 'SNAPSHOT', rooms: [] });
    harness.detectChanges();
    expect(root.querySelector('app-discovery-banner')).toBe(banner);
    expect(root.querySelector('#roomsEmptyHint')?.textContent).toContain('No English rooms');
  });

  it('refreshes the daily idea in place while the banner has focus', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/rooms?lang=en', RoomsPage);
    page.facade.applyFeedEvent({ type: 'SNAPSHOT', rooms: [] });
    harness.detectChanges();

    const topic = page.shownBanner()?.state.topic;
    const refresh = Array.from(harness.routeNativeElement!.querySelectorAll('button'))
      .find((button) => button.getAttribute('aria-label') === 'Another idea: show another room idea')!;
    refresh.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    refresh.click();
    harness.detectChanges();

    expect(page.shownBanner()?.state.topic).not.toBe(topic);
    expect(page.shownBanner()?.state.language).toBe('en');
    expect(refresh.isConnected).toBe(true);
  });

  it('uses curated content from the existing own-profile response when the date matches', async () => {
    const identity = TestBed.inject(IdentityStore);
    const now = new Date();
    const localDate = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
      .toISOString().slice(0, 10);
    const curated: DailyDiscoveryCard = {
      id: 'culture-fr-5', type: 'CULTURAL_DISCOVERY', category: 'culture', language: 'fr',
      title: 'Quelle tradition aimes-tu ?', visualKey: 'culture',
      action: { type: 'CREATE_ROOM', payload: { language: 'fr', title: 'Quelle tradition aimes-tu ?' } },
    };
    const profile = {
      id: 'me', username: 'mina', displayName: 'Mina', nativeLanguage: 'ar',
      nativeLanguages: ['ar'], learningLanguages: [{ languageCode: 'fr' }],
      createdAt: '2026-01-01T00:00:00Z',
      dailyDiscovery: { localDate, dailyKind: 'starter' as const, primaryLanguage: 'fr',
        byLanguage: { fr: { conversation: curated, activity: curated } } },
    };
    identity.setProfile(profile);
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/rooms', RoomsPage);
    page.facade.applyFeedEvent({ type: 'SNAPSHOT', rooms: [] });
    harness.detectChanges();
    expect(page.banner()?.state.eyebrow).toBe('Cultural discovery · French');
    expect(page.banner()?.state.headline).toBe(curated.title);

    identity.setProfile({ ...profile, dailyDiscovery: { ...profile.dailyDiscovery, localDate: '2000-01-01' } });
    expect(page.banner()?.state.headline).not.toBe(curated.title);
    expect(page.banner()?.state.language).toBe('fr');
  });

  it('uses the chosen room language even when the curated topic needs a fallback', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/rooms?lang=ja', RoomsPage);
    const prefill = vi.spyOn(page.facade, 'startRoomWithTopic').mockImplementation(() => undefined);
    page.facade.applyFeedEvent({ type: 'SNAPSHOT', rooms: [] });
    harness.detectChanges();

    const state = page.banner()?.state;
    expect(state?.language).toBe('ja');
    expect(harness.routeNativeElement?.querySelector('app-discovery-banner')
      ?.getAttribute('data-color-context')).toBe('language-filter');
    expect(state?.headlineLanguage).toBe('en');
    expect(state?.meta).toBe('Topic in English');
    harness.routeNativeElement?.querySelector<HTMLButtonElement>('.banner-cta')?.click();
    expect(prefill).toHaveBeenCalledOnce();
    expect(prefill).toHaveBeenCalledWith(state?.headline, 'ja', expect.anything());
  });

  it('does not compete with the active-room controller', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/rooms', RoomsPage);
    vi.spyOn(page.facade, 'activeRoomId').mockReturnValue('current-room');
    page.facade.applyFeedEvent({ type: 'SNAPSHOT', rooms: [] });
    harness.detectChanges();

    expect(page.banner()).toBeNull();
    expect(harness.routeNativeElement?.querySelector('app-discovery-banner')).toBeNull();
  });

  it('opens the Start Room flow once when arriving with ?action=start and clears the query param', async () => {
    const facade = TestBed.inject(RoomsFacade);
    const startSpy = vi.spyOn(facade, 'startRoom').mockImplementation(() => undefined);
    const router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/rooms?action=start', RoomsPage);
    await vi.waitFor(() => expect(router.url).toBe('/rooms'));
    expect(startSpy).toHaveBeenCalledTimes(1);
  });

  it('browses the directory without joining from the minimal banner', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/rooms', RoomsPage);
    page.bannerPreference.set('minimal');
    page.facade.applyFeedEvent({
      type: 'SNAPSHOT',
      rooms: [
        {
          id: 'open-room',
          title: 'French conversation',
          hostId: 'host',
          targetLanguage: 'fr',
          nativeLanguage: 'ar',
          maxStageSeats: 6,
          speakers: ['host'],
          participantCount: 4,
          handRaiseCount: 0,
        },
      ],
    });
    const join = vi.spyOn(page.facade, 'joinRoom');
    harness.detectChanges();
    expect(page.banner()?.state.ctaLabel).toBe('Browse rooms');
    page.onBannerAction();
    expect(join).not.toHaveBeenCalled();
    expect(document.activeElement?.classList.contains('rooms-directory')).toBe(true);
  });

  it('updates the activity chip in place from the live directory, then hides it when activity ends', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/rooms', RoomsPage);
    page.facade.applyFeedEvent({
      type: 'SNAPSHOT',
      rooms: [{
        id: 'quiz-room', title: 'Guess together', hostId: 'host',
        targetLanguage: 'fr', nativeLanguage: 'en', maxStageSeats: 6,
        speakers: ['host'], participantCount: 3, handRaiseCount: 0,
      }],
    });
    harness.detectChanges();
    const card = harness.routeNativeElement?.querySelector('app-room-card');
    expect(card?.querySelector('.room-activity')).toBeNull();
    page.facade.applyFeedEvent({
      type: 'ROOM_ENGAGEMENT', roomId: 'quiz-room',
      engagement: { revision: 1, activity: 'QUIZ_ROUND', pollOpen: true },
    });
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('app-room-card')).toBe(card);
    expect(card?.querySelector('.room-activity')?.textContent).toContain('Quick quiz');

    page.facade.applyFeedEvent({
      type: 'ROOM_ENGAGEMENT', roomId: 'quiz-room', engagement: { revision: 2, pollOpen: true },
    });
    harness.detectChanges();
    expect(card?.querySelector('.room-activity')?.textContent).toContain('Poll');
    page.facade.applyFeedEvent({
      type: 'ROOM_ENGAGEMENT', roomId: 'quiz-room', engagement: { revision: 3, pollOpen: false },
    });
    harness.detectChanges();
    expect(card?.querySelector('.room-activity')).toBeNull();
  });

});
