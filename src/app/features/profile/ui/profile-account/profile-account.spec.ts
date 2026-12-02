import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ProfileAccount } from './profile-account';

describe('ProfileAccount', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfileAccount],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('emits a partial notification change and disables synced controls offline', () => {
    const fixture = TestBed.createComponent(ProfileAccount);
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

  it('shows private email without repeating public profile identity, hides App section when not installable, and renders quiet Delete account action', () => {
    const fixture = TestBed.createComponent(ProfileAccount);
    fixture.componentRef.setInput('authEmail', 'jilali@example.com');
    const deleteSpy = vi.fn();
    const blockedSpy = vi.fn();
    fixture.componentInstance.deleteClicked.subscribe(deleteSpy);
    fixture.componentInstance.blockedAccountsClicked.subscribe(blockedSpy);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#accountEmailRow')?.textContent).toContain('jilali@example.com');
    expect(host.textContent).not.toContain('Signed in as');
    expect(host.textContent).not.toContain('Danger zone');
    expect(host.querySelector('#accountAppSection')).toBeNull();
    expect(host.querySelector('#installAppBtn')).toBeNull();

    const blockedBtn = host.querySelector('#blockedAccountsBtn') as HTMLButtonElement;
    expect(blockedBtn).toBeTruthy();
    blockedBtn.click();
    expect(blockedSpy).toHaveBeenCalledTimes(1);

    const btn = host.querySelector('#deleteAccountBtn') as HTMLButtonElement;
    btn.click();
    expect(deleteSpy).toHaveBeenCalledTimes(1);
  });

  it('emits themePreferenceChange when choosing System, Light, or Dark', () => {
    const fixture = TestBed.createComponent(ProfileAccount);
    fixture.componentRef.setInput('themePreference', 'system');
    const prefSpy = vi.fn();
    fixture.componentInstance.themePreferenceChange.subscribe(prefSpy);
    fixture.detectChanges();

    const darkBtn = fixture.nativeElement.querySelector(
      '#themeDarkBtn button',
    ) as HTMLButtonElement;
    darkBtn.click();
    fixture.detectChanges();
    expect(prefSpy).toHaveBeenCalledWith('dark');
  });

  it('shows App section and Install SadaFM app only when canInstall or iOS hint applies, and emits signOutClicked', () => {
    const fixture = TestBed.createComponent(ProfileAccount);
    fixture.componentRef.setInput('canInstall', true);
    const installSpy = vi.fn();
    const signOutSpy = vi.fn();
    fixture.componentInstance.installClicked.subscribe(installSpy);
    fixture.componentInstance.signOutClicked.subscribe(signOutSpy);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#accountAppSection')).toBeTruthy();
    const installBtn = fixture.nativeElement.querySelector('#installAppBtn') as HTMLButtonElement;
    expect(installBtn).toBeTruthy();
    installBtn.click();
    expect(installSpy).toHaveBeenCalledTimes(1);

    const signOutBtn = fixture.nativeElement.querySelector('#signOutBtn') as HTMLButtonElement;
    signOutBtn.click();
    expect(signOutSpy).toHaveBeenCalledTimes(1);
  });

  it('emits keepScreenOnChange when toggling Keep screen on in rooms', () => {
    const fixture = TestBed.createComponent(ProfileAccount);
    fixture.componentRef.setInput('keepScreenOn', true);
    fixture.componentRef.setInput('wakeLockSupported', true);
    const toggleSpy = vi.fn();
    fixture.componentInstance.keepScreenOnChange.subscribe(toggleSpy);
    fixture.detectChanges();

    const switchBtn = fixture.nativeElement.querySelector(
      '#keepScreenOnToggle button[role="switch"]',
    ) as HTMLButtonElement;
    expect(switchBtn).toBeTruthy();
    expect(switchBtn.disabled).toBe(false);
    expect(switchBtn.getAttribute('aria-checked')).toBe('true');

    switchBtn.click();
    fixture.detectChanges();
    expect(toggleSpy).toHaveBeenCalledWith(false);
  });

  it('disables Keep screen on toggle and shows fallback notice when Wake Lock is unsupported', () => {
    const fixture = TestBed.createComponent(ProfileAccount);
    fixture.componentRef.setInput('wakeLockSupported', false);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const switchBtn = host.querySelector(
      '#keepScreenOnToggle button[role="switch"]',
    ) as HTMLButtonElement;
    expect(switchBtn.disabled).toBe(true);
    expect(host.textContent).toContain('Not supported on this browser.');
  });
});
