import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NotFoundPage } from './not-found-page';

describe('NotFoundPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotFoundPage],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    }).compileComponents();
  });

  it('renders semantic landmarks, a single h1, and a real anchor back home', () => {
    const fixture = TestBed.createComponent(NotFoundPage);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('header').length).toBe(1);
    expect(el.querySelectorAll('main').length).toBe(1);
    expect(el.querySelectorAll('footer').length).toBe(1);
    expect(el.querySelectorAll('h1').length).toBe(1);
    expect(el.querySelector('h1')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Page not found.',
    );

    const homeLink = el.querySelector('main a[href="/"]') as HTMLAnchorElement | null;
    expect(homeLink?.textContent).toContain('Go home');
  });

  it('keeps a stable theme label with pressed state', () => {
    const fixture = TestBed.createComponent(NotFoundPage);
    fixture.detectChanges();

    const themeButton = fixture.nativeElement.querySelector(
      '.home-theme-btn',
    ) as HTMLButtonElement;
    expect(themeButton.getAttribute('aria-label')).toBe('Dark mode');
    expect(themeButton.getAttribute('aria-pressed')).toMatch(/^(true|false)$/);
  });
});
