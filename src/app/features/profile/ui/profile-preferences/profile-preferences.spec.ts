import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import type { UserPreferences } from '../../../../core/preferences/preferences.store';
import { ProfilePreferences } from './profile-preferences';

function makePrefs(overrides?: Partial<UserPreferences>): UserPreferences {
  return {
    theme: 'SYSTEM',
    uiLanguage: 'en',
    roomLanguages: [],
    notifications: {
      hostWentLive: true,
      roomDirectInvite: true,
      commentMentions: true,
      commentReply: true,
      newFollower: true,
      stageHandRaiseSound: true,
      stageHandRaiseVibration: false,
      privateMessages: true,
      messageRequests: true,
      messagePreviews: false,
      messageSounds: false,
      quietHours: null,
      ...overrides?.notifications,
    },
    privacy: {
      allowRoomInvites: 'EVERYONE',
      showOnlineStatus: true,
      ...overrides?.privacy,
    },
    engagement: {
      personalizationEnabled: false,
      preferredCategories: [],
      ...overrides?.engagement,
    },
  };
}

describe('ProfilePreferences', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfilePreferences],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('offers an off-by-default Read receipts privacy switch with mutual opt-in copy', () => {
    const fixture = TestBed.createComponent(ProfilePreferences);
    fixture.componentRef.setInput('category', 'privacy');
    fixture.componentRef.setInput('preferences', makePrefs());
    fixture.componentRef.setInput('preferencesOnline', true);
    fixture.componentRef.setInput('readReceiptsAvailable', true);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const toggle = host.querySelector<HTMLButtonElement>('#showReadReceiptsToggle button')!;
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(host.querySelector('#read-receipts-note')?.textContent).toContain('both turn this on');
    const change = vi.fn();
    fixture.componentInstance.preferencesChange.subscribe(change);
    toggle.click();
    expect(change).toHaveBeenCalledWith({
      privacy: { showReadReceipts: true },
    });
  });

  it('renders social notification controls separately from privacy with an accurate summary', async () => {
    const fixture = TestBed.createComponent(ProfilePreferences);
    fixture.componentRef.setInput('preferences', makePrefs());
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const radios = Array.from(host.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
    expect(radios).toHaveLength(0);
    expect(host.textContent).toContain('7 of 7 alert preferences enabled');
    const groups = Array.from(
      host.querySelectorAll<HTMLDetailsElement>('details[name="notification-preference-group"]'),
    );
    expect(
      groups.map((group) => group.querySelector('summary strong')?.textContent?.trim()),
    ).toEqual(['Messaging', 'Rooms & people', 'Delivery']);
    expect(groups.every((group) => !group.open)).toBe(true);
    expect(host.querySelector('#prefToggleAllBtn')?.closest('details')).toBeNull();
    expect(host.querySelectorAll('[role="switch"][aria-checked="true"]')).toHaveLength(7);
    expect(
      host.querySelector('#quietHoursToggle button[role="switch"]')?.getAttribute('aria-checked'),
    ).toBe('false');
  });

  it('emits a messaging-only merge patch from the Notifications settings', () => {
    const fixture = TestBed.createComponent(ProfilePreferences);
    fixture.componentRef.setInput('preferences', makePrefs());
    const changes = vi.fn();
    fixture.componentInstance.preferencesChange.subscribe(changes);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const messaging = host.querySelector('[aria-labelledby="messaging-notifications-h"]')!;
    expect(messaging.querySelectorAll('button[role="switch"]')).toHaveLength(4);
    messaging
      .querySelector<HTMLButtonElement>('button[aria-labelledby="messagePreviews-label"]')!
      .click();
    expect(changes).toHaveBeenCalledWith({ notifications: { messagePreviews: true } });
  });

  it('reflects invite privacy context and supports pausing social alerts', () => {
    const fixture = TestBed.createComponent(ProfilePreferences);
    fixture.componentRef.setInput(
      'preferences',
      makePrefs({ privacy: { allowRoomInvites: 'NOBODY', showOnlineStatus: true } }),
    );
    fixture.componentRef.setInput('category', 'notifications');
    const changes = vi.fn();
    fixture.componentInstance.preferencesChange.subscribe(changes);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Paused while room invites are turned off');

    host.querySelector<HTMLButtonElement>('#prefToggleAllBtn')!.click();
    expect(changes).toHaveBeenCalledWith({
      notifications: {
        hostWentLive: false,
        roomDirectInvite: false,
        commentMentions: false,
        commentReply: false,
        newFollower: false,
        privateMessages: false,
        messageRequests: false,
      },
    });

    expect(host.querySelectorAll('[role="radio"]')).toHaveLength(0);
  });

  it('keeps invite visibility, online presence and blocked people in Privacy & safety', () => {
    const fixture = TestBed.createComponent(ProfilePreferences);
    fixture.componentRef.setInput('category', 'privacy');
    fixture.componentRef.setInput(
      'preferences',
      makePrefs({ privacy: { allowRoomInvites: 'NOBODY', showOnlineStatus: true } }),
    );
    const changes = vi.fn();
    const blockedSpy = vi.fn();
    fixture.componentInstance.preferencesChange.subscribe(changes);
    fixture.componentInstance.blockedAccountsClicked.subscribe(blockedSpy);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const inviteGroup = host.querySelector<HTMLDetailsElement>(
      'details:has(#invites-policy-label)',
    )!;
    expect(inviteGroup.open).toBe(false);
    expect(inviteGroup.querySelector('summary')?.textContent).toContain('No one');
    inviteGroup.querySelector('summary')!.click();
    expect(inviteGroup.open).toBe(true);
    const radios = Array.from(
      host.querySelectorAll<HTMLInputElement>('input[name="room-invite-policy"]'),
    );
    expect(radios.map((radio) => radio.value)).toEqual(['EVERYONE', 'FOLLOWING', 'NOBODY']);
    expect(radios[2]?.checked).toBe(true);
    expect(host.querySelector('#room-invite-option-FOLLOWING')?.textContent?.trim()).toBe(
      'People you follow',
    );
    expect(host.textContent).toContain('Show when I’m in a room');
    expect(host.querySelector('[aria-labelledby="notifications-h"]')).toBeNull();

    radios[1]!.click();
    expect(changes).toHaveBeenCalledWith({ privacy: { allowRoomInvites: 'FOLLOWING' } });

    const blockedButton = host.querySelector<HTMLButtonElement>('#blockedPeopleBtn')!;
    blockedButton.click();
    expect(blockedSpy).toHaveBeenCalledTimes(1);
  });

  it('groups optional game topics behind a summary without changing the saved selections', () => {
    const fixture = TestBed.createComponent(ProfilePreferences);
    fixture.componentRef.setInput('category', 'activities');
    fixture.componentRef.setInput(
      'preferences',
      makePrefs({ engagement: { personalizationEnabled: true, preferredCategories: ['music'] } }),
    );
    fixture.detectChanges();

    const topics = (fixture.nativeElement as HTMLElement).querySelector<HTMLDetailsElement>(
      'details:has(#favorite-game-topics-h)',
    )!;
    expect(topics.open).toBe(false);
    expect(topics.querySelector('summary')?.textContent).toContain('1 selected');
    topics.querySelector('summary')!.click();
    expect(topics.open).toBe(true);
    expect(
      topics.querySelector('input[type="checkbox"]:checked')?.closest('mat-checkbox')?.textContent,
    ).toContain('Music');
  });

  it('loads the saved messaging choice in Privacy and changes only this preference', () => {
    const fixture = TestBed.createComponent(ProfilePreferences);
    fixture.componentRef.setInput('category', 'privacy');
    fixture.componentRef.setInput(
      'preferences',
      makePrefs({
        privacy: {
          allowRoomInvites: 'NOBODY',
          showOnlineStatus: true,
          messagingContactPolicy: 'ALLOW_REQUESTS',
        },
      }),
    );
    const changes = vi.fn();
    fixture.componentInstance.messagingPolicyChange.subscribe(changes);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const label = host.querySelector('#messaging-policy-label');
    expect(label?.textContent?.trim()).toBe('Who can message me?');
    const disclosure = label!.closest('details')!;
    expect(disclosure.open).toBe(false);
    expect(disclosure.querySelector('summary')?.textContent).toContain('Everyone');
    disclosure.querySelector('summary')!.click();
    expect(disclosure.open).toBe(true);
    const choices = label!
      .closest('.pp-privacy-card')!
      .querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(choices[2]?.checked).toBe(true);
    choices[1]!.click();
    expect(changes).toHaveBeenCalledExactlyOnceWith('MUTUALS');

    fixture.componentRef.setInput('category', 'notifications');
    fixture.detectChanges();
    expect(host.querySelector('#messaging-policy-label')).toBeNull();
  });

  it('hides the messaging preference on an older backend instead of showing an invented choice', () => {
    const fixture = TestBed.createComponent(ProfilePreferences);
    fixture.componentRef.setInput('category', 'privacy');
    fixture.componentRef.setInput('preferences', makePrefs());
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#messaging-policy-label')).toBeNull();
  });

  it('toggles quiet hours in one tap, applies presets directly, and validates custom hours', async () => {
    const fixture = TestBed.createComponent(ProfilePreferences);
    fixture.componentRef.setInput('preferences', makePrefs());
    const changes = vi.fn();
    fixture.componentInstance.preferencesChange.subscribe(changes);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const quietSwitch = host.querySelector<HTMLButtonElement>(
      '#quietHoursToggle button[role="switch"]',
    )!;
    quietSwitch.click();
    expect(changes).toHaveBeenCalledWith({
      notifications: {
        quietHours: {
          start: '22:00',
          end: '07:00',
          timezone: fixture.componentInstance.deviceTimezone,
        },
      },
    });

    fixture.componentRef.setInput(
      'preferences',
      makePrefs({
        notifications: {
          hostWentLive: true,
          roomDirectInvite: true,
          commentMentions: true,
          commentReply: true,
          newFollower: true,
          stageHandRaiseSound: true,
          stageHandRaiseVibration: false,
          privateMessages: true,
          messageRequests: true,
          messagePreviews: false,
          messageSounds: false,
          quietHours: { start: '22:00', end: '07:00', timezone: 'UTC' },
        },
      }),
    );
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const presets = Array.from(host.querySelectorAll<HTMLButtonElement>('.pp-preset-btn'));
    expect(presets).toHaveLength(3);
    presets[2]!.click();
    expect(changes).toHaveBeenCalledWith({
      notifications: {
        quietHours: { start: '09:00', end: '17:00', timezone: 'UTC' },
      },
    });

    // Editing custom times shows Save schedule button and blocks identical start/end times
    fixture.componentInstance.startTime.set(new Date(2000, 0, 1, 21, 0));
    fixture.componentInstance.endTime.set(new Date(2000, 0, 1, 6, 0));
    fixture.detectChanges();
    expect(host.textContent).toContain('Ends next morning');
    const saveBtn = host.querySelector<HTMLButtonElement>('#saveQuietHoursBtn')!;
    expect(saveBtn.disabled).toBe(false);
    saveBtn.click();
    expect(changes).toHaveBeenCalledWith({
      notifications: {
        quietHours: { start: '21:00', end: '06:00', timezone: 'UTC' },
      },
    });

    fixture.componentInstance.endTime.set(fixture.componentInstance.startTime());
    fixture.detectChanges();
    expect(saveBtn.disabled).toBe(true);
    expect(host.textContent).toContain('Start and end times must differ.');
  });

  it('shows skeleton while loading and disables controls cleanly when offline', () => {
    const fixture = TestBed.createComponent(ProfilePreferences);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[aria-busy="true"]')).toBeTruthy();

    fixture.componentRef.setInput('preferences', makePrefs());
    fixture.componentRef.setInput('preferencesOnline', false);
    fixture.detectChanges();

    const toggle = host.querySelector<HTMLButtonElement>(
      '[role="switch"][aria-labelledby="newFollower-label"]',
    )!;
    expect(toggle.disabled).toBe(true);
    expect(host.textContent).toContain('Offline — changes pause until you reconnect.');
  });

  it('renders browser push status and emits pushToggle across promptable, active, paused, and blocked states', () => {
    const fixture = TestBed.createComponent(ProfilePreferences);
    fixture.componentRef.setInput('preferences', makePrefs());
    fixture.componentRef.setInput('pushCapability', 'promptable');
    fixture.componentRef.setInput('pushEnabled', false);
    const pushToggles = vi.fn();
    fixture.componentInstance.pushToggle.subscribe(pushToggles);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const browserAction = (): HTMLButtonElement =>
      host.querySelector<HTMLButtonElement>('#browserPushAction')!;

    expect(browserAction().disabled).toBe(false);
    expect(browserAction().textContent?.trim()).toBe('Enable');
    browserAction().click();
    expect(pushToggles).toHaveBeenCalledWith(true);

    fixture.componentRef.setInput('pushCapability', 'granted');
    fixture.componentRef.setInput('pushEnabled', true);
    fixture.detectChanges();
    expect(host.textContent).toContain('Enabled');
    expect(browserAction().textContent?.trim()).toBe('Turn off');
    browserAction().click();
    expect(pushToggles).toHaveBeenCalledWith(false);

    fixture.componentRef.setInput('pushEnabled', false);
    fixture.detectChanges();
    expect(host.textContent).toContain('Not enabled on this browser');

    fixture.componentRef.setInput('pushCapability', 'denied');
    fixture.detectChanges();
    expect(browserAction()).toBeNull();
    expect(host.textContent).toContain('Blocked in browser settings');
  });
});
