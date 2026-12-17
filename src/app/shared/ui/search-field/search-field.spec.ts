import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SearchField } from './search-field';

@Component({
  imports: [SearchField],
  template: `<app-search-field
    [value]="value()"
    [label]="label"
    [placeholder]="placeholder"
    [ariaLabel]="ariaLabel"
    [clearable]="clearable"
    [appearance]="appearance"
    [disabled]="disabled()"
    [maxLength]="maxLength"
    [inputId]="inputId"
    (valueChange)="value.set($event); changes.push($event)"
    (submitted)="submissions.push($event)"
  />`,
})
class Host {
  readonly value = signal('');
  readonly changes: string[] = [];
  readonly submissions: string[] = [];
  readonly field = viewChild(SearchField);
  label = '';
  placeholder = '';
  ariaLabel = '';
  clearable = true;
  appearance: 'outline' | 'fill' = 'outline';
  readonly disabled = signal(false);
  maxLength: number | null = null;
  inputId = '';
}

function setup(configure?: (host: Host) => void) {
  const fixture = TestBed.createComponent(Host);
  configure?.(fixture.componentInstance);
  fixture.detectChanges();
  const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
  return { fixture, host: fixture.componentInstance, input };
}

describe('SearchField', () => {
  it('renders a Material outline field with search icon and placeholder', () => {
    const { fixture, input } = setup((host) => {
      host.placeholder = 'Search people';
      host.ariaLabel = 'Search connections by name';
    });
    expect(fixture.nativeElement.querySelector('mat-form-field')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('mat-icon')?.textContent).toContain('search');
    expect(input.placeholder).toBe('Search people');
    expect(input.getAttribute('aria-label')).toBe('Search connections by name');
    expect(input.getAttribute('autocomplete')).toBe('off');
  });

  it('keeps the filled search mounted and non-interactive until ready', () => {
    const { fixture, host, input } = setup((h) => {
      h.appearance = 'fill';
      h.disabled.set(true);
      h.value.set('Jilali');
    });
    expect(
      fixture.nativeElement.querySelector('.mat-mdc-form-field.mat-form-field-appearance-fill'),
    ).toBeTruthy();
    expect(input.disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('button[aria-label="Clear search"]')).toBeNull();
    host.disabled.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('input[type="search"]')).toBe(input);
    expect(input.disabled).toBe(false);
    expect(input.value).toBe('Jilali');
    expect(fixture.nativeElement.querySelector('button[aria-label="Clear search"]')).toBeTruthy();
  });

  it('defaults the accessible name to "Search" without label or ariaLabel', () => {
    const { input } = setup();
    expect(input.getAttribute('aria-label')).toBe('Search');
  });

  it('uses the floating label as the accessible name when ariaLabel is omitted', () => {
    const { fixture, input } = setup((host) => {
      host.label = 'Search your notebook';
    });
    expect(fixture.nativeElement.querySelector('mat-label')?.textContent).toContain(
      'Search your notebook',
    );
    expect(input.getAttribute('aria-label')).toBeNull();
  });

  it('emits valueChange on input and reflects the controlled value', () => {
    const { fixture, host, input } = setup();
    input.value = 'amina';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(host.changes).toEqual(['amina']);
    expect(input.value).toBe('amina');
  });

  it('shows clear only for a non-empty clearable value and clears with refocus', () => {
    const { fixture, host, input } = setup();
    const clearButton = () =>
      fixture.nativeElement.querySelector(
        'button[aria-label="Clear search"]',
      ) as HTMLButtonElement | null;
    expect(clearButton()).toBeNull();

    host.value.set('amina');
    fixture.detectChanges();
    expect(clearButton()).toBeTruthy();

    clearButton()?.click();
    fixture.detectChanges();
    expect(host.changes).toEqual(['']);
    expect(host.value()).toBe('');
    expect(document.activeElement).toBe(input);
    expect(clearButton()).toBeNull();
  });

  it('hides the clear button when clearable is false', () => {
    const { fixture, host } = setup((h) => {
      h.clearable = false;
    });
    host.value.set('amina');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button[aria-label="Clear search"]')).toBeNull();
  });

  it('emits submitted with the current text on Enter', () => {
    const { host, input } = setup();
    input.value = 'kyoto';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(host.submissions).toEqual(['kyoto']);
  });

  it('applies inputId and maxLength to the inner input', () => {
    const { input } = setup((host) => {
      host.inputId = 'pickerSearchInput';
      host.maxLength = 50;
    });
    expect(input.id).toBe('pickerSearchInput');
    expect(input.maxLength).toBe(50);
  });

  it('focus() focuses the inner input', () => {
    const { host, input } = setup();
    host.field()?.focus();
    expect(document.activeElement).toBe(input);
  });
});
