import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LanguageChip, type LanguageChipTone, type LanguageChipVariant } from './language-chip';

@Component({
  imports: [LanguageChip],
  template: `<app-language-chip
    [code]="code"
    [label]="label"
    [tone]="tone"
    [variant]="variant"
    [showFlag]="showFlag"
  />`,
})
class Host {
  code: string | null = 'ar';
  label: string | null = null;
  tone: LanguageChipTone = 'spoken';
  variant: LanguageChipVariant = 'capsule';
  showFlag = false;
}

describe('LanguageChip', () => {
  function render(setup: (host: Host) => void = () => undefined): HTMLElement {
    const fixture = TestBed.createComponent(Host);
    setup(fixture.componentInstance);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('resolves a code to its language name with lang and title', () => {
    const host = render();
    const chip = host.querySelector('.language-chip') as HTMLElement;
    expect(chip.textContent?.trim()).toBe('Arabic');
    expect(chip.getAttribute('lang')).toBe('ar');
    expect(chip.getAttribute('title')).toBe('Arabic');
    expect(chip.getAttribute('dir')).toBe('auto');
    expect(chip.classList.contains('tone-spoken')).toBe(true);
    expect(chip.classList.contains('is-inline')).toBe(false);
  });

  it('resolves regional codes by base subtag', () => {
    const host = render((h) => (h.code = 'pt-BR'));
    const chip = host.querySelector('.language-chip') as HTMLElement;
    expect(chip.textContent?.trim()).toBe('Portuguese');
    expect(chip.getAttribute('lang')).toBe('pt');
  });

  it('prefers an explicit label over the code', () => {
    const host = render((h) => (h.label = 'Spanish, French'));
    expect(host.querySelector('.language-chip')?.textContent?.trim()).toBe('Spanish, French');
  });

  it('renders a label without a code', () => {
    const host = render((h) => {
      h.code = null;
      h.label = 'Darija';
    });
    const chip = host.querySelector('.language-chip') as HTMLElement;
    expect(chip.textContent?.trim()).toBe('Darija');
    expect(chip.getAttribute('lang')).toBeNull();
  });

  it('renders nothing for missing code and label instead of fabricating English', () => {
    const host = render((h) => (h.code = null));
    expect(host.querySelector('.language-chip')).toBeNull();
    expect(host.textContent).not.toContain('English');
  });

  it('renders nothing for blank code and label', () => {
    const host = render((h) => {
      h.code = '  ';
      h.label = ' ';
    });
    expect(host.querySelector('.language-chip')).toBeNull();
  });

  it('passes an unknown code through as its own label', () => {
    const host = render((h) => (h.code = 'xx'));
    expect(host.querySelector('.language-chip')?.textContent?.trim()).toBe('xx');
  });

  it('applies learning tone and inline variant classes', () => {
    const host = render((h) => {
      h.tone = 'learning';
      h.variant = 'inline';
    });
    const chip = host.querySelector('.language-chip') as HTMLElement;
    expect(chip.classList.contains('tone-learning')).toBe(true);
    expect(chip.classList.contains('is-inline')).toBe(true);
  });

  it('shows the flag as decoration only when requested', () => {
    const withFlag = render((h) => {
      h.code = 'fr';
      h.showFlag = true;
    });
    const flag = withFlag.querySelector('.language-chip-flag') as HTMLElement;
    expect(flag.getAttribute('aria-hidden')).toBe('true');
    expect(flag.textContent?.trim()).toBe('🇫🇷');
    expect(withFlag.querySelector('.language-chip-label')?.textContent?.trim()).toBe('French');

    const withoutFlag = render((h) => (h.code = 'fr'));
    expect(withoutFlag.querySelector('.language-chip-flag')).toBeNull();
  });
});
