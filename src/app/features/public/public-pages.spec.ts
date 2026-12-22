import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AboutPage } from './pages/about-page/about-page';
import { PrivacyPage } from './pages/privacy-page/privacy-page';

describe('Public pages (About & Privacy)', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AboutPage, PrivacyPage],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    }).compileComponents();
  });

  it('renders AboutPage with SadaFM header, 3-step cards, 2x2 FAQ grid, and primary rooms CTA', () => {
    const fixture = TestBed.createComponent(AboutPage);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.home-header')).toBeTruthy();
    expect(host.querySelector('.home-eq')).toBeTruthy();
    expect(host.querySelectorAll('.public-step-card')).toHaveLength(3);
    expect(host.querySelectorAll('.public-faq-item')).toHaveLength(4);
    expect(host.querySelector('.public-primary-cta a')?.getAttribute('href')).toBe('/rooms');
    // One filled primary per surface: the closing repeat is tonal.
    expect(host.querySelectorAll('.is-primary')).toHaveLength(1);
    expect(host.querySelector('.public-closing-band .is-tonal')).toBeTruthy();
    expect(host.querySelector('.home-brand')?.getAttribute('dir')).toBe('ltr');
    expect(host.querySelector('button[aria-label="Dark mode"]')?.getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('renders PrivacyPage with highlights strip, 8 indexed sections, table of contents, and privacy@sadafm.com', () => {
    const fixture = TestBed.createComponent(PrivacyPage);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('.public-promise-card')).toHaveLength(4);
    expect(host.querySelectorAll('.public-toc-link')).toHaveLength(8);
    expect(host.querySelectorAll('.public-policy-section')).toHaveLength(8);
    expect(host.textContent).toContain('privacy@sadafm.com');
    expect(host.textContent).toContain('Casablanca, Morocco');
  });
});
