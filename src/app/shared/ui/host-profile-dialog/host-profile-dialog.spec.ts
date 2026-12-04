import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { provideNoopAuthForTests } from '../../../core/auth/auth.providers';
import { IdentityStore } from '../../../core/auth/identity';
import type { HostProfileDialogData } from '../../models/profile-preview.model';
import { EngagementAchievementsService } from '../../services/engagement-achievements.service';
import { HostProfileDialog } from './host-profile-dialog';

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
      learningLanguages: [],
      countryCode: 'MA',
      bio: null,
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
        provideNoopAuthForTests(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    window.localStorage.clear();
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
    const achievements = TestBed.inject(EngagementAchievementsService);
    achievements.recordWordSolve({ activityId: 'wc-hpd-1', rank: 2, points: 75, elapsedSec: 5 });

    const fixture = TestBed.createComponent(HostProfileDialog);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#hostProfileName')?.textContent).toContain(
      'Jilali',
    );
    expect(fixture.nativeElement.querySelector('#hostProfileStatus')?.textContent).toContain(
      'Host · On mic · You',
    );
    expect(fixture.nativeElement.querySelector('#hostProfileBadgeStat')?.textContent).toContain(
      '1Badge',
    );
  });

  it('toggles follow state and updates follower count for another participant', async () => {
    const onToggleFollow = vi.fn().mockResolvedValue(true);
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
    expect(fixture.nativeElement.querySelector('[aria-label="Mute live alerts"]')).toBeNull();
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
    const alerts = fixture.nativeElement.querySelector(
      '[aria-label="Mute live alerts"]',
    ) as HTMLButtonElement;
    expect(alerts).toBeTruthy();
    await fixture.componentInstance.onToggleLiveAlerts();
    fixture.detectChanges();
    expect(alerts.getAttribute('aria-label')).toBe('Mute live alerts');
    await fixture.componentInstance.onToggleLiveAlerts();
    fixture.detectChanges();
    expect(alerts.getAttribute('aria-label')).toBe('Unmute live alerts');

    await fixture.componentInstance.onToggleFollow();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[aria-label="Unmute live alerts"]')).toBeNull();
  });
});
