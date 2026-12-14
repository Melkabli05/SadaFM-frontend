import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { MatChipListboxChange } from '@angular/material/chips';
import { vi } from 'vitest';
import { FilterChipRow, type FilterChipOption } from './filter-chip-row';

@Component({
  imports: [FilterChipRow],
  template: `<app-filter-chip-row
    [options]="options"
    [value]="value"
    ariaLabel="Filter by language"
    (valueChange)="valueChange($event)"
  />`,
})
class Host {
  options: readonly FilterChipOption[] = [
    { value: '', label: 'All' },
    { value: 'en', label: 'English', icon: 'language', count: 120 },
    { value: 'fr', label: 'French', count: 0 },
    { value: 'ar', label: 'Arabic' },
  ];
  value = '';
  readonly valueChange = vi.fn();
}

describe('FilterChipRow', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  function render(setup: (host: Host) => void = () => undefined) {
    const fixture = TestBed.createComponent(Host);
    setup(fixture.componentInstance);
    fixture.detectChanges();
    return fixture;
  }

  it('renders one chip option per option with the listbox aria label', () => {
    const fixture = render();
    const listbox = fixture.nativeElement.querySelector('mat-chip-listbox') as HTMLElement;
    expect(listbox.getAttribute('aria-label')).toBe('Filter by language');
    const options = fixture.nativeElement.querySelectorAll('mat-chip-option');
    expect(options.length).toBe(4);
    expect(options[1]?.textContent).toContain('English');
  });

  it('marks the chip matching value as selected', () => {
    const fixture = render((host) => (host.value = 'fr'));
    const options = fixture.nativeElement.querySelectorAll('mat-chip-option');
    expect(options[2]?.querySelector('[role="option"]')?.getAttribute('aria-selected')).toBe('true');
    expect(options[0]?.querySelector('[role="option"]')?.getAttribute('aria-selected')).toBe('false');
  });

  it('renders icon and capped count, shows 0, and omits a missing count', () => {
    const fixture = render();
    const counts = fixture.nativeElement.querySelectorAll('.filter-chip-count');
    expect(counts.length).toBe(2);
    expect(counts[0]?.textContent?.trim()).toBe('· 99+');
    expect(counts[1]?.textContent?.trim()).toBe('· 0');
    const icon = fixture.nativeElement.querySelector('.filter-chip-icon') as HTMLElement;
    expect(icon.textContent?.trim()).toBe('language');
    expect(icon.getAttribute('aria-hidden')).toBe('true');
  });

  it('emits valueChange on selection', () => {
    const fixture = render();
    const row = fixture.debugElement.children[0]?.componentInstance as FilterChipRow;
    row.onSelectionChange({ value: 'en' } as MatChipListboxChange);
    expect(fixture.componentInstance.valueChange).toHaveBeenCalledWith('en');
  });

  it('emits the first option when the selected chip is re-tapped (deselection)', () => {
    const fixture = render((host) => (host.value = 'en'));
    const row = fixture.debugElement.children[0]?.componentInstance as FilterChipRow;
    row.onSelectionChange({ value: undefined } as MatChipListboxChange);
    expect(fixture.componentInstance.valueChange).toHaveBeenCalledWith('');
  });
});
