import { TestBed } from '@angular/core/testing';
import { DiscoveryBanner } from './discovery-banner';

describe('DiscoveryBanner', () => {
  it('renders state and emits action', async () => {
    await TestBed.configureTestingModule({ imports: [DiscoveryBanner] }).compileComponents();
    const fixture = TestBed.createComponent(DiscoveryBanner);
    fixture.componentRef.setInput('state', {
      variant: 'starter',
      eyebrow: "Today's conversation",
      headline: 'What makes a perfect weekend?',
      headlineLanguage: 'en',
      meta: 'English · Everyday conversation',
      ctaLabel: 'Start a conversation',
      icon: 'more_horiz',
      timePeriod: 'evening',
    });
    let actions = 0;
    fixture.componentInstance.action.subscribe(() => actions++);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain("Today's conversation");
    expect(el.textContent).toContain('What makes a perfect weekend?');
    expect(el.textContent).toContain('English · Everyday conversation');
    expect(el.querySelector('h2')?.getAttribute('lang')).toBe('en');
    expect(el.querySelectorAll('button')).toHaveLength(1);
    el.querySelector<HTMLButtonElement>('.banner-cta')?.click();
    expect(actions).toBe(1);
  });
});
