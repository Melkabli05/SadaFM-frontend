import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { LanguageChipVariant } from '../language-chip/language-chip';
import { LanguageSummary, type LanguageSummaryCodes } from './language-summary';

@Component({
  imports: [LanguageSummary],
  template: `<app-language-summary
    [speaks]="speaks"
    [learning]="learning"
    [speaksLabel]="speaksLabel"
    [learningLabel]="learningLabel"
    [variant]="variant"
    [extraCount]="extraCount"
  />`,
})
class Host {
  speaks: LanguageSummaryCodes = 'ar';
  learning: LanguageSummaryCodes = 'en';
  speaksLabel: string | null = null;
  learningLabel: string | null = null;
  variant: LanguageChipVariant = 'capsule';
  extraCount = 0;
}

describe('LanguageSummary', () => {
  function render(setup: (host: Host) => void = () => undefined): HTMLElement {
    const fixture = TestBed.createComponent(Host);
    setup(fixture.componentInstance);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders the compact Speaks X ⇄ Learning Y exchange', () => {
    const host = render();
    const chips = host.querySelectorAll('app-language-chip .language-chip');
    expect(chips).toHaveLength(2);
    expect(chips[0]?.textContent?.trim()).toBe('Arabic');
    expect(chips[0]?.classList.contains('tone-spoken')).toBe(true);
    expect(chips[1]?.textContent?.trim()).toBe('English');
    expect(chips[1]?.classList.contains('tone-learning')).toBe(true);
    const exchange = host.querySelector('.language-summary-exchange') as HTMLElement;
    expect(exchange.textContent?.trim()).toBe('⇄');
    expect(exchange.getAttribute('aria-hidden')).toBe('true');
    // Role words are present for assistive tech.
    expect(host.textContent).toContain('Speaks');
    expect(host.textContent).toContain('Learning');
  });

  it('joins multiple codes per side into one chip, deduped', () => {
    const host = render((h) => {
      h.speaks = ['es', 'fr', 'ES', ' '];
      h.learning = ['en', 'de'];
    });
    const chips = host.querySelectorAll('.language-chip-label');
    expect(chips[0]?.textContent?.trim()).toBe('Spanish, French');
    expect(chips[1]?.textContent?.trim()).toBe('English, German');
    // A joined label does not claim a single lang.
    expect(host.querySelector('.language-chip')?.getAttribute('lang')).toBeNull();
  });

  it('renders one side alone without the exchange glyph', () => {
    const speaksOnly = render((h) => (h.learning = null));
    expect(speaksOnly.querySelectorAll('.language-chip')).toHaveLength(1);
    expect(speaksOnly.querySelector('.language-summary-exchange')).toBeNull();
    expect(speaksOnly.textContent).toContain('Arabic');

    const learningOnly = render((h) => (h.speaks = []));
    expect(learningOnly.querySelectorAll('.language-chip')).toHaveLength(1);
    expect(learningOnly.querySelector('.language-summary-exchange')).toBeNull();
    expect(learningOnly.textContent).toContain('English');
    expect(learningOnly.textContent).not.toContain('Speaks');
  });

  it('renders nothing when both sides are missing', () => {
    const host = render((h) => {
      h.speaks = null;
      h.learning = ['', '  '];
    });
    expect(host.querySelector('.language-chip')).toBeNull();
    expect(host.textContent?.trim()).toBe('');
    expect(host.textContent).not.toContain('English');
  });

  it('prefers explicit labels over resolved names', () => {
    const host = render((h) => {
      h.speaksLabel = 'العربية';
      h.learningLabel = 'Anglais';
    });
    const chips = host.querySelectorAll('.language-chip-label');
    expect(chips[0]?.textContent?.trim()).toBe('العربية');
    expect(chips[1]?.textContent?.trim()).toBe('Anglais');
  });

  it('passes the inline variant to both chips', () => {
    const host = render((h) => (h.variant = 'inline'));
    const chips = host.querySelectorAll('.language-chip.is-inline');
    expect(chips).toHaveLength(2);
  });

  it('shows extra languages as +N with an accessible expansion', () => {
    const host = render((h) => (h.extraCount = 2));
    expect(host.querySelector('.language-summary-more')?.textContent?.trim()).toBe('+2');
    expect(host.textContent).toContain('and 2 more languages');
  });

  it('passes unknown codes through', () => {
    const host = render((h) => {
      h.speaks = 'xx';
      h.learning = null;
    });
    expect(host.querySelector('.language-chip-label')?.textContent?.trim()).toBe('xx');
  });
});
