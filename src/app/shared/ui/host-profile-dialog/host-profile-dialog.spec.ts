import { OverlayContainer } from '@angular/cdk/overlay';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { provideNoopAuthForTests } from '../../../core/auth/auth.providers';
import { IdentityStore } from '../../../core/auth/identity';
import type { HostProfileDialogData } from '../../models/profile-preview.model';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { HostProfileDialog, openHostProfileDialog } from './host-profile-dialog';

describe('HostProfileDialog', () => {
  const data: HostProfileDialogData = {
    target: { kind: 'host' },
    profile: {
      id: 'u1',
      displayName: 'Jilali',
      username: 'jilali_dev',
      createdAt: '2024-05-01T00:00:00Z',
      nativeLanguage: 'ar',
      nativeLanguages: ['ar'],
      learningLanguages: [{ languageCode: 'en', proficiencyLevel: 'INTERMEDIATE' }],
      countryCode: 'MA',
      bio: 'Looking forward to practising together.',
      avatarUrl: null,
    },
    stats: { followerCount: 15, followingCount: 10, followedByMe: false, followsMe: false },
    isYou: true,
  };

  beforeEach(async () => {
    window.localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [HostProfileDialog],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    window.localStorage.clear();
  });

  it('uses a centered dialog on desktop and a bottom sheet on compact screens', () => {
    const dialogOpen = vi.fn(() => ({ afterClosed: () => of(undefined) }));
    const bottomSheetOpen = vi.fn(() => ({ afterDismissed: () => of(undefined) }));
    const dialog = { open: dialogOpen } as unknown as MatDialog;
    const bottomSheet = { open: bottomSheetOpen } as unknown as MatBottomSheet;
    const mediaQuery = vi.fn().mockReturnValue({ matches: false });
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: mediaQuery });

    try {
      openHostProfileDialog(
        dialog,
        { ...data, target: { kind: 'speaker', muted: true } },
        vi.fn(),
        bottomSheet,
      );

      expect(dialogOpen).toHaveBeenCalledWith(
        HostProfileDialog,
        expect.objectContaining({
          width: 'min(760px, calc(100vw - 48px))',
          maxHeight: 'calc(100dvh - 48px)',
          panelClass: ['SadaFM-dialog', 'host-profile-dialog-panel'],
        }),
      );
      expect(bottomSheetOpen).not.toHaveBeenCalled();

      mediaQuery.mockReturnValue({ matches: true });
      openHostProfileDialog(
        dialog,
        { ...data, target: { kind: 'speaker', muted: true } },
        vi.fn(),
        bottomSheet,
      );
      expect(bottomSheetOpen).toHaveBeenCalledOnce();
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: originalMatchMedia,
      });
    }
  });

  it('uses a mobile bottom sheet for a public member profile preview', () => {
    const dialogOpen = vi.fn(() => ({ afterClosed: () => of(undefined) }));
    const bottomSheetOpen = vi.fn(() => ({ afterDismissed: () => of(undefined) }));
    const dialog = { open: dialogOpen } as unknown as MatDialog;
    const bottomSheet = { open: bottomSheetOpen } as unknown as MatBottomSheet;
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    });

    try {
      openHostProfileDialog(
        dialog,
        { ...data, target: { kind: 'member' }, isYou: false },
        vi.fn(),
        bottomSheet,
      );

      expect(bottomSheetOpen).toHaveBeenCalledWith(
        HostProfileDialog,
        expect.objectContaining({ panelClass: 'host-profile-bottom-sheet' }),
      );
      expect(dialogOpen).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: originalMatchMedia,
      });
    }
  });

  it('passes the public profile id when the full-profile action is selected', () => {
    const onViewProfile = vi.fn();
    const dialog = {
      open: vi.fn(() => ({ afterClosed: () => of('view-profile') })),
    } as unknown as MatDialog;
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    });

    try {
      openHostProfileDialog(
        dialog,
        { ...data, target: { kind: 'member' }, isYou: false },
        onViewProfile,
      );

      expect(onViewProfile).toHaveBeenCalledWith('u1');
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: originalMatchMedia,
      });
    }
  });

  it('lets a profile scroll with its menu open and closes the menu without a backdrop', async () => {
    TestBed.overrideProvider(MAT_DIALOG_DATA, { useValue: { ...data, isYou: false } });
    const fixture = TestBed.createComponent(HostProfileDialog);
    fixture.detectChanges();
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '#hostProfileMoreBtn',
    )!;
    button.click();
    await fixture.whenStable();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(overlay.querySelector('.cdk-overlay-backdrop')).toBeNull();
    expect(overlay.querySelector('[role="menuitem"]')?.textContent).toContain('Copy profile link');
    expect(overlay.querySelectorAll('[role="menuitem"]')).toHaveLength(1);

    fixture.nativeElement.querySelector('.host-profile-dialog')!.dispatchEvent(new Event('scroll'));
    await fixture.whenStable();
    expect(button.getAttribute('aria-expanded')).not.toBe('true');
  });

  it('blocks only after confirmation and closes the profile after success', async () => {
    const onBlock = vi.fn().mockResolvedValue(true);
    TestBed.overrideProvider(MAT_DIALOG_DATA, { useValue: { ...data, isYou: false, onBlock } });
    const fixture = TestBed.createComponent(HostProfileDialog);
    fixture.detectChanges();
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const more = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '#hostProfileMoreBtn',
    )!;
    const openBlock = async () => {
      more.click();
      await fixture.whenStable();
      const block = overlay.querySelector<HTMLButtonElement>('.menu-item-danger')!;
      expect(block.textContent).toContain('Block');
      block.click();
      await fixture.whenStable();
      expect(overlay.querySelector('[role="dialog"] h2')?.textContent).toContain('Block Jilali?');
    };
    await openBlock();
    expect(onBlock).not.toHaveBeenCalled();
    overlay.querySelector<HTMLButtonElement>('mat-dialog-actions button')!.click();
    await vi.waitFor(() => expect(overlay.querySelector('[role="dialog"]')).toBeNull());
    expect(onBlock).not.toHaveBeenCalled();

    await openBlock();
    overlay.querySelector<HTMLButtonElement>('mat-dialog-actions .btn-danger-filled')!.click();
    await vi.waitFor(() => expect(TestBed.inject(MatDialogRef).close).toHaveBeenCalledOnce());
    expect(onBlock).toHaveBeenCalledOnce();
  });

  it('should render host profile preview details', () => {
    TestBed.inject(IdentityStore).setProfile({
      id: 'u1',
      displayName: 'Jilali',
      username: 'jilali_dev',
      avatarUrl: null,
      nativeLanguage: 'ar',
      nativeLanguages: ['ar'],
      learningLanguages: [],
      countryCode: 'MA',
      bio: null,
      createdAt: '2024-05-01T00:00:00Z',
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(HostProfileDialog);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#hostProfileName')?.textContent).toContain(
      'Jilali',
    );
    expect(fixture.nativeElement.querySelector('#hostProfileStatus')?.textContent).toContain(
      'Host · You',
    );
    expect(fixture.nativeElement.querySelector('#hostProfileMeta')?.textContent).toContain(
      'Morocco',
    );
    expect(fixture.nativeElement.querySelector('#hostProfileBio')?.textContent).toContain(
      'practising together',
    );
    expect(fixture.nativeElement.querySelector('.hp-languages')?.textContent).toContain('Arabic');
    expect(fixture.nativeElement.querySelector('.hp-languages')?.textContent).toContain('Native');
    expect(fixture.nativeElement.querySelector('.hp-languages')?.textContent).toContain('English');
    expect(fixture.nativeElement.querySelector('.hp-languages')?.textContent).toMatch(
      /I'm learning\s*English\s+Intermediate/u,
    );
    expect(fixture.nativeElement.querySelector('.hp-languages')?.textContent).not.toMatch(/🇸🇦|🇬🇧/u);
    expect(fixture.nativeElement.querySelector('#hostProfileBadgeStat')).toBeNull();
    http.expectNone('/api/v1/engagement-gamification/me');
  });

  it('presents reciprocal language goals as the primary compatibility information', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [HostProfileDialog],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            ...data,
            isYou: false,
            profile: {
              ...data.profile,
              nativeLanguages: ['en', 'fr'],
              learningLanguages: [
                { languageCode: 'ar', proficiencyLevel: 'BEGINNER' },
                { languageCode: 'es', proficiencyLevel: 'INTERMEDIATE' },
              ],
              matchExplanation: {
                score: 55,
                reasons: [
                  { code: 'NATIVE_TARGET_MATCH', values: ['en', 'fr'] },
                  { code: 'TARGET_NATIVE_MATCH', values: ['ar'] },
                  { code: 'SIMILAR_LEVEL', values: [] },
                  { code: 'SHARED_INTERESTS', values: ['MUSIC'] },
                ],
              },
            },
          },
        },
        {
          provide: SocialRelationshipStore,
          useValue: {
            followedByMe: vi.fn(() => false),
            busyIds: signal<ReadonlySet<string>>(new Set()).asReadonly(),
          },
        },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostProfileDialog);
    fixture.detectChanges();
    const exchange = fixture.nativeElement.querySelector('.hp-exchange');

    expect(exchange?.textContent).toContain('Reciprocal language exchange');
    expect(exchange?.textContent).toContain('They can help you with');
    expect(exchange?.textContent).toContain('English');
    expect(exchange?.textContent).toContain('French');
    expect(exchange?.textContent).toContain('Native speaker');
    expect(exchange?.textContent).toContain('You can help them with');
    expect(exchange?.textContent).toContain('Arabic');
    expect(exchange?.textContent).toContain('Beginner');
    expect(fixture.nativeElement.querySelector('.hp-match-note')?.textContent).toContain(
      'You have complementary language goals.',
    );
    expect(fixture.nativeElement.textContent).not.toContain('You follow them');
    expect(fixture.nativeElement.querySelector('.hp-exchange-arrow')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.match-score')).toBeNull();
    expect(fixture.nativeElement.querySelector('#hostProfileMoreBtn')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.hp-footer')?.textContent).toContain(
      'View full profile',
    );
  });

  it('shows a one-direction language match without implying reciprocity', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [HostProfileDialog],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            ...data,
            isYou: false,
            profile: {
              ...data.profile,
              nativeLanguage: 'en',
              nativeLanguages: ['en'],
              learningLanguages: [],
              matchExplanation: {
                score: 20,
                reasons: [{ code: 'NATIVE_TARGET_MATCH', values: ['en'] }],
              },
            },
          },
        },
        {
          provide: SocialRelationshipStore,
          useValue: {
            followedByMe: vi.fn(() => false),
            busyIds: signal<ReadonlySet<string>>(new Set()).asReadonly(),
          },
        },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostProfileDialog);
    fixture.detectChanges();
    const exchange = fixture.nativeElement.querySelector('.hp-exchange');

    expect(exchange?.textContent).toContain('One-way language match');
    expect(exchange?.textContent).toContain('They can help you with');
    expect(exchange?.textContent).not.toContain('You can help them with');
    expect(fixture.nativeElement.querySelector('.hp-match-note')).toBeNull();
    expect(exchange?.querySelector('.hp-exchange-arrow')).toBeNull();
  });

  it('omits empty social counts from a public profile preview', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [HostProfileDialog],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            ...data,
            isYou: false,
            stats: { followerCount: 0, followingCount: 0, followedByMe: false, followsMe: false },
          },
        },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostProfileDialog);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#hostProfileStats')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('0 Followers');
    expect(fixture.nativeElement.textContent).not.toContain('0 Following');
  });

  it('offers a join action only for a live room present in the public room list', async () => {
    TestBed.resetTestingModule();
    const close = vi.fn();
    const navigate = vi.fn().mockResolvedValue(true);
    await TestBed.configureTestingModule({
      imports: [HostProfileDialog],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        {
          provide: MAT_DIALOG_DATA,
          useValue: { ...data, target: { kind: 'member' }, isYou: false },
        },
        { provide: MatDialogRef, useValue: { close } },
        { provide: Router, useValue: { navigate } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostProfileDialog);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/voice-rooms/presence/u1').flush({
      userId: 'u1',
      live: true,
      roomId: 'room-1',
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    http
      .expectOne(
        (request) => request.urlWithParams === '/api/v1/voice-rooms?size=100&expand=speakers',
      )
      .flush({
        content: [
          {
            id: 'room-1',
            title: 'English practice',
            targetLanguage: 'en',
            participantCount: 7,
          },
        ],
      });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#hostProfileLiveRoomTitle')?.textContent).toContain(
      'English practice',
    );
    (fixture.nativeElement.querySelector('#hostProfileJoinRoomBtn') as HTMLButtonElement).click();
    expect(close).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith(['/room', 'room-1']);
    http.verify();
  });

  it('toggles follow state and updates follower count for another participant', async () => {
    const isFollowing = signal(false);
    const onToggleFollow = vi.fn(async (follow: boolean) => {
      isFollowing.set(follow);
      return true;
    });
    const loadLiveAlertsMuted = vi.fn().mockResolvedValue(false);
    const onLiveAlertsMutedChange = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [HostProfileDialog],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAuthForTests(),
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            ...data,
            isYou: false,
            onToggleFollow,
            loadLiveAlertsMuted,
            onLiveAlertsMutedChange,
          },
        },
        {
          provide: SocialRelationshipStore,
          useValue: {
            followedByMe: vi.fn((_id: string, fallback: boolean) => isFollowing() || fallback),
            busyIds: signal<ReadonlySet<string>>(new Set()).asReadonly(),
          },
        },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostProfileDialog);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#hostProfileBadgeStat')).toBeNull();

    const followBtn = fixture.nativeElement.querySelector(
      '#hostProfileFollowBtn',
    ) as HTMLButtonElement;
    expect(followBtn).toBeTruthy();
    expect(followBtn.textContent).toContain('Follow');
    const profile = fixture.nativeElement as HTMLElement;
    const more = profile.querySelector<HTMLButtonElement>('#hostProfileMoreBtn')!;
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const openActions = async () => {
      more.click();
      await fixture.whenStable();
      return Array.from(overlay.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
    };
    expect((await openActions()).some((item) => item.textContent?.includes('live alerts'))).toBe(
      false,
    );
    profile.querySelector('.host-profile-dialog')?.dispatchEvent(new Event('scroll'));
    await fixture.whenStable();
    expect(loadLiveAlertsMuted).not.toHaveBeenCalled();

    await fixture.componentInstance.onToggleFollow();
    fixture.detectChanges();
    expect(onToggleFollow).toHaveBeenCalledWith(true);
    expect(followBtn.textContent).toContain('Following');
    expect(fixture.nativeElement.querySelector('#hostProfileFollowerCount')?.textContent).toBe(
      '16',
    );

    await fixture.whenStable();
    fixture.detectChanges();
    expect(profile.querySelector('#hostProfileAlertsBtn')).toBeNull();
    const liveAlertsItem = (items: HTMLButtonElement[]) =>
      items.find((item) => item.textContent?.includes('live alerts'));
    const alerts = liveAlertsItem(await openActions())!;
    expect(alerts.textContent).toContain('Turn off live alerts');
    alerts.click();
    await fixture.whenStable();
    expect(onLiveAlertsMutedChange).toHaveBeenCalledWith(true);
    expect(liveAlertsItem(await openActions())?.textContent).toContain('Turn off live alerts');

    await fixture.componentInstance.onToggleLiveAlerts();
    fixture.detectChanges();
    expect(
      liveAlertsItem(Array.from(overlay.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')))
        ?.textContent,
    ).toContain('Turn on live alerts');

    await fixture.componentInstance.onToggleFollow();
    fixture.detectChanges();
    expect(overlay.textContent).not.toContain('Turn on live alerts');
  });
});
