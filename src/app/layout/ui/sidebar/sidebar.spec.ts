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
    fixture.componentRef.setInput('activeView', 'people');
    const spy = vi.fn();
    fixture.componentInstance.startRoom.subscribe(spy);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-view="room"]')).toBeNull();
    const views = Array.from(
      fixture.nativeElement.querySelectorAll('.nav-pill-item') as NodeListOf<Element>,
    ).map((el) => el.getAttribute('data-view'));
    expect(views).toEqual(['rooms', 'people', 'notifications']);
    const cta: HTMLButtonElement | null = fixture.nativeElement.querySelector('.golive-cta');
    expect(cta).toBeTruthy();
    cta?.click();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('hides the create-room prompt while the user is in a room', () => {
    const fixture = TestBed.createComponent(Sidebar);
    fixture.componentRef.setInput('collapsed', false);
    fixture.componentRef.setInput('inRoom', true);
    fixture.componentRef.setInput('activeView', 'rooms');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.golive-card')).toBeNull();
    expect(fixture.nativeElement.querySelector('a.account[href="/profile"]')).toBeTruthy();
  });

  it('should render profile picture in bottom account button when avatarUrl is provided', () => {
    const fixture = TestBed.createComponent(Sidebar);
    fixture.componentRef.setInput('collapsed', false);
    fixture.componentRef.setInput('profileName', 'Amina');
    fixture.componentRef.setInput('avatarUrl', '/avatars/avatar-03.svg');
    fixture.detectChanges();

    const accountLink: HTMLAnchorElement | null = fixture.nativeElement.querySelector('a.account');
    expect(accountLink?.getAttribute('href')).toBe('/profile');
    const img: HTMLImageElement | null = fixture.nativeElement.querySelector(
      '.account .account-identity img',
    );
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

  it('never renders the theme action as selected in dark mode', () => {
    const fixture = TestBed.createComponent(Sidebar);
    fixture.componentRef.setInput('collapsed', false);
    fixture.componentRef.setInput('colorScheme', 'dark');
    fixture.detectChanges();

    const btn = fixture.nativeElement.querySelector('.theme-account-btn') as HTMLButtonElement;
    expect(btn.classList.contains('active')).toBe(false);
    expect(btn.hasAttribute('aria-pressed')).toBe(false);
    expect(btn.getAttribute('aria-label')).toBe('Light mode');
  });

  it('opens rail tooltips toward the inline end in RTL', () => {
    document.documentElement.dir = 'rtl';
    try {
      const fixture = TestBed.createComponent(Sidebar);
      fixture.componentRef.setInput('collapsed', true);
      fixture.detectChanges();
      expect(fixture.componentInstance.tooltipPosition()).toBe('left');
    } finally {
      document.documentElement.dir = '';
    }
  });

  it('keeps the collapsed sidebar control available to reopen the sidebar', () => {
    const fixture = TestBed.createComponent(Sidebar);
    fixture.componentRef.setInput('collapsed', true);
    const spy = vi.fn();
    fixture.componentInstance.toggleCollapse.subscribe(spy);
    fixture.detectChanges();

    const toggle = fixture.nativeElement.querySelector('.sidebar-toggle') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-label')).toBe('Show sidebar');
    toggle.click();
    expect(spy).toHaveBeenCalledOnce();
  });

  it('keeps room role details out of the navigation sidebar', () => {
    const fixture = TestBed.createComponent(Sidebar);
    fixture.componentRef.setInput('collapsed', false);
    fixture.componentRef.setInput('inRoom', true);
    fixture.componentRef.setInput('activeView', 'rooms');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.inroom-host-role')).toBeNull();
    expect(fixture.nativeElement.querySelector('.inroom-crown')).toBeNull();
  });

  it('does not duplicate the active room host profile action in the sidebar', () => {
    const fixture = TestBed.createComponent(Sidebar);
    fixture.componentRef.setInput('collapsed', false);
    fixture.componentRef.setInput('inRoom', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.inroom-host-avatar-btn')).toBeNull();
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
