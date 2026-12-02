import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ProfilePreferences } from './profile-preferences';

describe('ProfilePreferences', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfilePreferences],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('emits a partial notification change and disables synced controls offline', () => {
    const fixture = TestBed.createComponent(ProfilePreferences);
    fixture.componentRef.setInput('preferences', {
      theme: 'SYSTEM',
      uiLanguage: 'en',
      roomLanguages: ['fr'],
      notifications: {
        hostWentLive: true,
        roomDirectInvite: true,
        commentMentions: true,
        newFollower: true,
      },
      privacy: { allowRoomInvites: 'EVERYONE', showOnlineStatus: true },
    });
    const changes = vi.fn();
    fixture.componentInstance.preferencesChange.subscribe(changes);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const toggle = host.querySelector<HTMLButtonElement>(
      '[role="switch"][aria-labelledby="newFollower-label"]',
    )!;
    toggle.click();
    expect(changes).toHaveBeenCalledWith({ notifications: { newFollower: false } });

    fixture.componentRef.setInput('preferencesOnline', false);
    fixture.detectChanges();
    expect(toggle.disabled).toBe(true);
    expect(host.textContent).toContain('Reconnect to change account preferences.');
  });
});
