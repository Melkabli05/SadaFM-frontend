import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { MobileTabbar } from './mobile-tabbar';

describe('MobileTabbar', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MobileTabbar],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    }).compileComponents();
  });

  it('should omit Room tab, render Alerts badge, compute avatar initial, and emit startRoom when FAB is clicked', () => {
    const fixture = TestBed.createComponent(MobileTabbar);
    fixture.componentRef.setInput('profileName', 'Nadia');
    fixture.componentRef.setInput('unreadNotificationsCount', 3);
    const spy = vi.fn();
    fixture.componentInstance.startRoom.subscribe(spy);
    fixture.detectChanges();

    const tabs = fixture.nativeElement.querySelectorAll('.mobile-tab');
    expect(tabs.length).toBe(4);
    const labels = Array.from(tabs as NodeListOf<Element>).map((el) =>
      el.querySelector('.mobile-tab-label')?.textContent?.trim(),
    );
    expect(labels).toEqual(['Rooms', 'People', 'Alerts', 'Profile']);
    expect(fixture.nativeElement.textContent).not.toContain('Room\n');
    expect(fixture.nativeElement.querySelector('.mobile-tab-badge')?.textContent?.trim()).toBe('3');
    expect(tabs[2]?.querySelector('.sr-only')?.textContent).toContain('3 unread');
    expect(tabs[2]?.querySelector('.mobile-tab-badge')?.getAttribute('aria-hidden')).toBe('true');
    expect(tabs[3]?.querySelector('.mobile-tab-label')?.textContent).toBe('Profile');
    expect(fixture.componentInstance.avatarInitial()).toBe('N');

    const fab: HTMLButtonElement | null = fixture.nativeElement.querySelector('.mobile-golive-fab');
    fab?.click();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
