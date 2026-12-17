import { TestBed } from '@angular/core/testing';
import { DiscoveryBanner, type DiscoveryBannerState } from './discovery-banner';

describe('DiscoveryBanner', () => {
  it('renders state and emits action', async () => {
    await TestBed.configureTestingModule({ imports: [DiscoveryBanner] }).compileComponents();
    const fixture = TestBed.createComponent(DiscoveryBanner);
    const starter = {
      variant: 'starter',
      eyebrow: 'Today · English',
      headline: 'What makes a perfect weekend?',
      headlineLanguage: 'en',
      meta: '',
      ctaLabel: 'Start a conversation',
      icon: 'chat_bubble_outline',
      timePeriod: 'evening',
    } satisfies DiscoveryBannerState;
    fixture.componentRef.setInput('state', starter);
    let actions = 0;
    fixture.componentInstance.action.subscribe(() => actions++);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Today · English');
    expect(el.textContent).toContain('What makes a perfect weekend?');
    expect(el.querySelector('.banner-meta')).toBeNull();
    expect(el.querySelector('.banner-mark')?.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelector('h2')?.getAttribute('lang')).toBe('en');
    expect(el.querySelectorAll('button')).toHaveLength(1);
    el.querySelector<HTMLButtonElement>('.banner-cta')?.click();
    expect(actions).toBe(1);

    expect(el.getAttribute('data-color-context')).toBeNull();
    fixture.componentRef.setInput('browsingLanguage', true);
    fixture.detectChanges();
    expect(el.getAttribute('data-color-context')).toBe('language-filter');
    expect(el.querySelector('h2')?.textContent).toContain(starter.headline);

    for (const variant of ['social', 'for-you', 'welcome'] as const) {
      fixture.componentRef.setInput('state', { ...starter, variant, ctaLabel: 'Join room' });
      fixture.detectChanges();
      expect(el.getAttribute('data-color-context')).toBe('live');
    }

    fixture.componentRef.setInput('joining', true);
    fixture.detectChanges();
    expect(el.getAttribute('data-color-context')).toBe('joining');
    expect(el.querySelector('.banner-cta')?.textContent).toContain('Joining…');

    fixture.componentRef.setInput('joining', false);
    fixture.detectChanges();
    expect(el.getAttribute('data-color-context')).toBe('live');
  });
});
