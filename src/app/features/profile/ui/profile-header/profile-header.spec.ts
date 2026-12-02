import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import type { SocialStatsResponse, UserProfileResponse } from '../../../../core/auth/auth.models';
import { ProfileHeader } from './profile-header';

describe('ProfileHeader', () => {
  const sampleProfile: UserProfileResponse = {
    id: 'u-1',
    displayName: 'Jilali',
    username: 'jilali_dev',
    bio: 'Practising daily.',
    avatarUrl: null,
    nativeLanguage: 'ar',
    nativeLanguages: ['ar'],
    learningLanguages: [{ languageCode: 'en', proficiencyLevel: 'BEGINNER' }],
    countryCode: 'MA',
    createdAt: '2024-05-01T00:00:00Z',
  };

  const sampleStats: SocialStatsResponse = {
    followerCount: 1,
    followingCount: 9,
    followedByMe: false,
    followsMe: false,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfileHeader],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    }).compileComponents();
  });

  it('renders identity, focal language pair, pluralized counts, Settings link, and tappable avatar', () => {
    const fixture = TestBed.createComponent(ProfileHeader);
    fixture.componentRef.setInput('profile', sampleProfile);
    fixture.componentRef.setInput('stats', sampleStats);
    const connSpy = vi.fn();
    fixture.componentInstance.openConnections.subscribe(connSpy);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#profileName')?.textContent).toContain('Jilali');
    expect(host.querySelector('#profileHandle')?.textContent).toContain('@jilali_dev');
    expect(host.querySelector('.phead-pair')?.textContent).toContain('Arabic');
    expect(host.querySelector('.phead-pair')?.textContent).toContain('English');
    expect(host.querySelector('#followersCountBtn')?.textContent).toContain('1 follower');
    expect(host.querySelector('#profileSettingsLink')?.getAttribute('href')).toBe('/profile/account');
    expect(host.querySelector('#headerEditProfileBtn')).toBeNull();
    expect(host.querySelector('#profileHeaderAvatar')?.tagName).toBe('BUTTON');
    expect(host.querySelector('.phead-camera-badge')).toBeTruthy();

    (host.querySelector('#followersCountBtn') as HTMLButtonElement).click();
    expect(connSpy).toHaveBeenCalledWith('followers');
  });

  it('shows pending avatar Save/Cancel bar and emits avatarSaved/avatarCancelled', () => {
    const fixture = TestBed.createComponent(ProfileHeader);
    fixture.componentRef.setInput('profile', sampleProfile);
    fixture.componentRef.setInput('pendingAvatarPreviewUrl', 'blob:preview-1');
    const saveSpy = vi.fn();
    const cancelSpy = vi.fn();
    fixture.componentInstance.avatarSaved.subscribe(saveSpy);
    fixture.componentInstance.avatarCancelled.subscribe(cancelSpy);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#avatarPendingBar')).toBeTruthy();
    (host.querySelector('#avatarSaveBtn') as HTMLButtonElement).click();
    expect(saveSpy).toHaveBeenCalledTimes(1);

    (host.querySelector('#avatarCancelBtn') as HTMLButtonElement).click();
    expect(cancelSpy).toHaveBeenCalledTimes(1);
  });

  it('renders live ring indicator only when isLive is true and omits camera badge for non-owners', () => {
    const fixture = TestBed.createComponent(ProfileHeader);
    fixture.componentRef.setInput('profile', sampleProfile);
    fixture.componentRef.setInput('isOwner', false);
    fixture.componentRef.setInput('isLive', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.phead-avatar-live')).toBeTruthy();
    expect(host.querySelector('.phead-live-dot')?.getAttribute('aria-label')).toContain('live room');
    expect(host.querySelector('#profileSettingsLink')).toBeNull();
    expect(host.querySelector('.phead-camera-badge')).toBeNull();
    expect(host.querySelector('#profileHeaderAvatar')?.tagName).toBe('DIV');
  });

  it('does not fabricate Speaks English when profile is null', () => {
    const fixture = TestBed.createComponent(ProfileHeader);
    fixture.componentRef.setInput('profile', null);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#profileSpeakChip')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Speaks English');
  });

  it('renders creative new-follower callout with mini avatar, name, and live count bump animations', () => {
    const fixture = TestBed.createComponent(ProfileHeader);
    fixture.componentRef.setInput('profile', sampleProfile);
    fixture.componentRef.setInput('stats', sampleStats);
    fixture.componentRef.setInput('newFollowersCount', 1);
    fixture.componentRef.setInput('recentFollowers', [
      { id: 'u-2', displayName: 'Amira', avatarUrl: null },
    ]);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const btn = host.querySelector('#followersCountBtn') as HTMLButtonElement;
    expect(btn.classList.contains('has-new-followers')).toBe(true);
    expect(btn.getAttribute('aria-label')).toContain('1 follower, 1 new: Amira');
    expect(host.querySelector('#newFollowersCallout')?.textContent).toContain('+1 · Amira');
    expect(host.querySelectorAll('.phead-new-avatar')).toHaveLength(1);
    expect(host.querySelector('.phead-new-avatar')?.textContent?.trim()).toBe('A');

    // Live increment triggers upward bump class and multi-follower summary
    fixture.componentRef.setInput('stats', { ...sampleStats, followerCount: 3 });
    fixture.componentRef.setInput('newFollowersCount', 2);
    fixture.componentRef.setInput('recentFollowers', [
      { id: 'u-2', displayName: 'Amira', avatarUrl: null },
      { id: 'u-3', displayName: 'Tariq', avatarUrl: null },
    ]);
    fixture.detectChanges();

    expect(btn.classList.contains('is-bumping-up')).toBe(true);
    expect(host.querySelector('#newFollowersCallout')?.textContent).toContain('+2 new');
    expect(host.querySelectorAll('.phead-new-avatar')).toHaveLength(2);
    expect(btn.getAttribute('aria-label')).toContain('3 followers, 2 new: Amira, Tariq');

    // Non-owner views omit personal new-follower badges
    fixture.componentRef.setInput('isOwner', false);
    fixture.detectChanges();
    expect(host.querySelector('#newFollowersCallout')).toBeNull();
  });
});
