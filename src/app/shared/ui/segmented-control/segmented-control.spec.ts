import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { SegmentedControl, type SegmentedOption } from './segmented-control';

@Component({
  imports: [SegmentedControl],
  template: `<app-segmented-control
    [options]="options"
    [value]="value"
    ariaLabel="Connection lists"
    (valueChange)="valueChange($event)"
  />`,
})
class Host {
  options: readonly SegmentedOption[] = [
    { value: 'followers', label: 'Followers', count: 120 },
    { value: 'following', label: 'Following', count: 8, id: 'followingTab' },
  ];
  value = 'followers';
  readonly valueChange = vi.fn();
}

describe('SegmentedControl', () => {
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

  it('renders one segment per option with the group aria label and capped count', () => {
    const fixture = render();
    const group = fixture.nativeElement.querySelector('mat-button-toggle-group') as HTMLElement;
    expect(group.getAttribute('aria-label')).toBe('Connection lists');
    const segments = fixture.nativeElement.querySelectorAll('mat-button-toggle');
    expect(segments.length).toBe(2);
    expect(segments[0]?.textContent).toContain('Followers');
    expect(segments[0]?.textContent).toContain('· 99+');
    expect(segments[1]?.textContent).toContain('· 8');
    expect(fixture.nativeElement.querySelector('#followingTab')).not.toBeNull();
  });

  it('marks the segment matching value as checked', () => {
    const fixture = render((host) => (host.value = 'following'));
    const segments = fixture.nativeElement.querySelectorAll('mat-button-toggle');
    expect(segments[1]?.classList.contains('mat-button-toggle-checked')).toBe(true);
    expect(segments[0]?.classList.contains('mat-button-toggle-checked')).toBe(false);
  });

  it('emits valueChange on selection and ignores a null deselection', () => {
    const fixture = render();
    const control = fixture.debugElement.children[0]?.componentInstance as SegmentedControl;
    control.onValueChange('following');
    expect(fixture.componentInstance.valueChange).toHaveBeenCalledWith('following');
    control.onValueChange(null);
    expect(fixture.componentInstance.valueChange).toHaveBeenCalledTimes(1);
  });
});
