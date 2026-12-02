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

  it('renders notification and privacy controls', async () => {
    const fixture = TestBed.createComponent(ProfilePreferences);
    fixture.componentRef.setInput('preferences', {
      theme: 'SYSTEM',
      uiLanguage: 'en',
      notifications: {
        hostWentLive: true,
        roomDirectInvite: true,
        commentMentions: true,
        newFollower: true,
      },
      privacy: { allowRoomInvites: 'EVERYONE', showOnlineStatus: true },
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(
      Array.from(host.querySelectorAll('[role="combobox"]'), (select) =>
        select.textContent?.trim(),
      ),
    ).toEqual(['Everyone']);
    expect(host.querySelectorAll('[role="switch"][aria-checked="true"]')).toHaveLength(5);
  });

  it('offers an overnight quiet-hours schedule and blocks matching times', async () => {
    const fixture = TestBed.createComponent(ProfilePreferences);
    fixture.componentRef.setInput('preferences', {
      theme: 'SYSTEM',
      uiLanguage: 'en',
      roomLanguages: [],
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
    host.querySelector<HTMLElement>('mat-expansion-panel-header')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const turnOn = Array.from(host.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Turn on',
    )!;
    expect(host.textContent).toContain('Ends the next day.');
    turnOn.click();
    expect(changes).toHaveBeenCalledWith({
      notifications: {
        quietHours: {
          start: '22:00',
          end: '07:00',
          timezone: fixture.componentInstance.deviceTimezone,
        },
      },
    });

    fixture.componentInstance.endTime.set(fixture.componentInstance.startTime());
    fixture.detectChanges();
    expect(turnOn.disabled).toBe(true);
    expect(host.textContent).toContain('Choose different times.');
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
    expect(host.textContent).toContain('You’re offline.');
  });
});
