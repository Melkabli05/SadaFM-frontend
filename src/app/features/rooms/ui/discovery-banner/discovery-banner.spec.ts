import { TestBed } from '@angular/core/testing';
import { DiscoveryBanner } from './discovery-banner';

describe('DiscoveryBanner', () => {
  it('renders state and emits action', async () => {
    await TestBed.configureTestingModule({ imports: [DiscoveryBanner] }).compileComponents();
    const fixture = TestBed.createComponent(DiscoveryBanner);
    fixture.componentRef.setInput('state', {
      variant: 'starter',
      eyebrow: 'Conversation starter',
      headline: 'What makes a perfect weekend?',
      subtext: 'English · Everyday conversation',
      ctaLabel: 'Start room',
      icon: 'forum',
    });
    let actions = 0;
    fixture.componentInstance.action.subscribe(() => actions++);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('What makes a perfect weekend?');
    el.querySelector('button')?.click();
    expect(actions).toBe(1);
  });
});
