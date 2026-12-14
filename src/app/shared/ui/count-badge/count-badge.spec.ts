import { Component } from '@angular/core';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CountBadge } from './count-badge';

@Component({
  imports: [CountBadge],
  template: `
    <app-count-badge [count]="5" />
    <app-count-badge [count]="150" tone="error" size="sm" />
    <app-count-badge [count]="0" />
    <app-count-badge [count]="3" prefix="+" size="lg" ariaLabel="3 more people" />
    <app-count-badge [count]="12" label="unread" variant="inline" tone="muted" />
  `,
})
class CountsHost {}

@Component({
  imports: [CountBadge],
  template: `
    <app-count-badge status="live" variant="inline" />
    <app-count-badge status="ended" variant="inline" />
    <app-count-badge status="unread" variant="dot" ariaLabel="Unread notification" />
    <app-count-badge status="unread" [dot]="false" variant="inline" tone="muted" />
    <app-count-badge status="live" label="Live · 4 speaking" />
  `,
})
class StatusHost {}

describe('CountBadge', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CountsHost, StatusHost],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('caps counts at 99+, hides zero, and labels the overflow badge', () => {
    const fixture = TestBed.createComponent(CountsHost);
    fixture.detectChanges();
    const badges = (fixture.nativeElement as HTMLElement).querySelectorAll('app-count-badge');

    expect(badges[0]!.textContent?.trim()).toBe('5');
    expect(badges[0]!.querySelector('.count-badge')?.classList.contains('tone-neutral')).toBe(true);
    expect(badges[1]!.textContent?.trim()).toBe('99+');
    expect(badges[1]!.querySelector('.count-badge')?.classList.contains('tone-error')).toBe(true);
    expect(badges[1]!.querySelector('.count-badge')?.classList.contains('size-sm')).toBe(true);
    expect(badges[2]!.querySelector('.count-badge')).toBeNull();
    expect(badges[3]!.textContent?.trim()).toBe('+3');
    expect(badges[3]!.getAttribute('role')).toBe('img');
    expect(badges[3]!.getAttribute('aria-label')).toBe('3 more people');
    expect(badges[3]!.querySelector('.count-badge')?.getAttribute('aria-hidden')).toBe('true');
    expect(badges[4]!.textContent?.replace(/\s+/g, ' ').trim()).toBe('12 unread');
    expect(badges[4]!.querySelector('.count-badge')?.classList.contains('is-inline')).toBe(true);
  });

  it('renders live, ended and unread status presets with overridable label and dot', () => {
    const fixture = TestBed.createComponent(StatusHost);
    fixture.detectChanges();
    const badges = (fixture.nativeElement as HTMLElement).querySelectorAll('app-count-badge');

    expect(badges[0]!.textContent).toContain('Live now');
    expect(badges[0]!.querySelector('.count-badge-dot')).toBeTruthy();
    expect(badges[0]!.querySelector('.count-badge')?.classList.contains('tone-positive')).toBe(true);
    expect(badges[1]!.textContent).toContain('Room ended');
    expect(badges[1]!.querySelector('.count-badge-dot')).toBeNull();
    expect(badges[2]!.textContent?.trim()).toBe('');
    expect(badges[2]!.querySelector('.count-badge-dot')).toBeTruthy();
    expect(badges[2]!.getAttribute('role')).toBe('img');
    expect(badges[2]!.getAttribute('aria-label')).toBe('Unread notification');
    expect(badges[3]!.textContent).toContain('Unread');
    expect(badges[3]!.querySelector('.count-badge-dot')).toBeNull();
    expect(badges[4]!.textContent).toContain('Live · 4 speaking');
    expect(badges[4]!.querySelector('.count-badge-dot')).toBeTruthy();
  });
});
