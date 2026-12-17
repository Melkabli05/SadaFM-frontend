import { TestBed } from '@angular/core/testing';
import { DiscoveryBanner } from './discovery-banner';

describe('DiscoveryBanner', () => {
  it('renders state and emits action', async () => {
    await TestBed.configureTestingModule({ imports: [DiscoveryBanner] }).compileComponents();
    const fixture = TestBed.createComponent(DiscoveryBanner);
    fixture.componentRef.setInput('state', {
      variant: 'starter',
      eyebrow: 'Today · English',
      headline: 'What makes a perfect weekend?',
      headlineLanguage: 'en',
      meta: '',
      ctaLabel: 'Start a conversation',
      icon: 'chat_bubble_outline',
      timePeriod: 'evening',
    });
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
  });
});
