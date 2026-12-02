import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { Sidebar } from './sidebar';

@Component({ selector: 'app-sidebar-test-stub', template: '' })
class SidebarTestStub {}

describe('Sidebar', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Sidebar],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([{ path: 'people', component: SidebarTestStub }]),
      ],
    }).compileComponents();
  });

  it('should omit Room from navigation tabs and render Go live card by default', () => {
    const fixture = TestBed.createComponent(Sidebar);
    fixture.componentRef.setInput('collapsed', false);
    const spy = vi.fn();
    fixture.componentInstance.startRoom.subscribe(spy);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-view="room"]')).toBeNull();
    const views = Array.from(
      fixture.nativeElement.querySelectorAll('.nav-pill-item') as NodeListOf<Element>,
    ).map((el) => el.getAttribute('data-view'));
    expect(views).toEqual(['rooms', 'people', 'profile', 'notifications']);
    const cta: HTMLButtonElement | null = fixture.nativeElement.querySelector('.golive-cta');
    expect(cta).toBeTruthy();
    cta?.click();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('should render in-room card when user is in a room on another view', () => {
    const fixture = TestBed.createComponent(Sidebar);
    fixture.componentRef.setInput('collapsed', false);
    fixture.componentRef.setInput('inRoom', true);
    fixture.componentRef.setInput('activeView', 'rooms');
    fixture.componentRef.setInput('activeRoomTitle', 'Spanish Café');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.inroom-card')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Spanish Café');
  });

  it('should render profile picture in bottom account button when avatarUrl is provided', () => {
    const fixture = TestBed.createComponent(Sidebar);
    fixture.componentRef.setInput('collapsed', false);
    fixture.componentRef.setInput('profileName', 'Amina');
    fixture.componentRef.setInput('avatarUrl', '/avatars/avatar-03.svg');
    fixture.detectChanges();

    const accountLink: HTMLAnchorElement | null =
      fixture.nativeElement.querySelector('a.account');
    expect(accountLink?.getAttribute('href')).toBe('/profile/account');
    const img: HTMLImageElement | null =
      fixture.nativeElement.querySelector('.account .avatar img');
    expect(img).toBeTruthy();
    expect(img?.getAttribute('src')).toBe('/avatars/avatar-03.svg');
  });

  it('should emit toggleTheme when clicking the sidebar theme button', () => {
    const fixture = TestBed.createComponent(Sidebar);
    fixture.componentRef.setInput('collapsed', false);
    fixture.componentRef.setInput('colorScheme', 'light');
    const spy = vi.fn();
    fixture.componentInstance.toggleTheme.subscribe(spy);
    fixture.detectChanges();

    const btn = fixture.nativeElement.querySelector(
      '.theme-account-btn',
    ) as HTMLButtonElement | null;
    expect(btn).toBeTruthy();
    expect(btn?.textContent).toContain('Dark mode');
    btn?.click();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('should display the user role accurately and show crown only for host', () => {
    const fixture = TestBed.createComponent(Sidebar);
    fixture.componentRef.setInput('collapsed', false);
    fixture.componentRef.setInput('inRoom', true);
    fixture.componentRef.setInput('activeView', 'rooms');
    fixture.componentRef.setInput('activeRoomRole', 'listener');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.inroom-host-role')?.textContent).toContain(
      'Listening',
    );
    expect(fixture.nativeElement.querySelector('.inroom-crown')).toBeNull();

    fixture.componentRef.setInput('activeRoomRole', 'speaker');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.inroom-host-role')?.textContent).toContain(
      'Speaker · You',
    );
    expect(fixture.nativeElement.querySelector('.inroom-crown')).toBeNull();

    fixture.componentRef.setInput('activeRoomRole', 'host');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.inroom-host-role')?.textContent).toContain(
      'Host · You',
    );
    expect(fixture.nativeElement.querySelector('.inroom-crown')).toBeTruthy();
  });

  it('should emit openHostProfile when clicking the in-room host avatar button', () => {
    const fixture = TestBed.createComponent(Sidebar);
    fixture.componentRef.setInput('collapsed', false);
    fixture.componentRef.setInput('inRoom', true);
    fixture.componentRef.setInput('activeView', 'rooms');
    fixture.componentRef.setInput('activeRoomHostId', 'host-1');
    fixture.componentRef.setInput('activeRoomHostName', 'Nadia');
    const spy = vi.fn();
    fixture.componentInstance.openHostProfile.subscribe(spy);
    fixture.detectChanges();

    const btn: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('.inroom-host-avatar-btn');
    expect(btn).toBeTruthy();
    btn?.click();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('should emit toggleNotifications when clicking Alerts and closeNotifications on other nav items', async () => {
    const fixture = TestBed.createComponent(Sidebar);
    fixture.componentRef.setInput('collapsed', false);
    fixture.componentRef.setInput('notificationsOpen', false);
    const toggleSpy = vi.fn();
    const closeSpy = vi.fn();
    fixture.componentInstance.toggleNotifications.subscribe(toggleSpy);
    fixture.componentInstance.closeNotifications.subscribe(closeSpy);
    fixture.detectChanges();

    const alertsBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      '[data-view="notifications"]',
    );
    expect(alertsBtn).toBeTruthy();
    expect(alertsBtn?.getAttribute('aria-expanded')).toBe('false');
    alertsBtn?.click();
    expect(toggleSpy).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('notificationsOpen', true);
    fixture.detectChanges();
    expect(alertsBtn?.getAttribute('aria-expanded')).toBe('true');
    expect(alertsBtn?.classList.contains('active')).toBe(true);

    const peopleLink: HTMLAnchorElement | null =
      fixture.nativeElement.querySelector('[data-view="people"]');
    peopleLink?.click();
    expect(closeSpy).toHaveBeenCalledTimes(1);
    await fixture.whenStable();
  });
});
