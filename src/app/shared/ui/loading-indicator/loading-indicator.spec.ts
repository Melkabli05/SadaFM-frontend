import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LoadingIndicator } from './loading-indicator';

@Component({
  imports: [LoadingIndicator],
  template: `
    <app-loading-indicator label="Loading people…" [size]="32" />
    <app-loading-indicator label="" [size]="16" [contained]="true" />
  `,
})
class Host {}

describe('LoadingIndicator', () => {
  it('announces the label once and hides the decorative shape', async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const statuses = el.querySelectorAll('[role="status"]');
    expect(statuses.length).toBe(1);
    expect(statuses[0]?.textContent).toContain('Loading people…');
    expect(el.querySelectorAll('.loading-indicator-shape[aria-hidden="true"]').length).toBe(2);
    expect(el.querySelectorAll('app-loading-indicator.is-contained').length).toBe(1);
  });
});
