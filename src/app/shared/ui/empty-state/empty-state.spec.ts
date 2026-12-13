import { Component } from '@angular/core';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EmptyState } from './empty-state';

@Component({
  imports: [EmptyState],
  template: `
    <app-empty-state icon="mic" title="Rooms will appear here" message="Check back soon.">
      <button type="button">Start a room</button>
    </app-empty-state>
  `,
})
class EmptyHost {}

@Component({
  imports: [EmptyState],
  template: `
    <app-empty-state
      variant="error"
      icon="wifi_off"
      title="Couldn't load rooms"
      [headingLevel]="3"
    />
  `,
})
class ErrorHost {}

@Component({
  imports: [EmptyState],
  template: `<app-empty-state message="No people yet." />`,
})
class MessageOnlyHost {}

describe('EmptyState', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EmptyHost, ErrorHost, MessageOnlyHost],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('renders icon, title, message and projected action as a status', () => {
    const fixture = TestBed.createComponent(EmptyHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const state = root.querySelector('app-empty-state') as HTMLElement;

    expect(state.getAttribute('role')).toBe('status');
    expect(state.classList.contains('is-error')).toBe(false);
    expect(state.querySelector('.empty-state-icon mat-icon')?.textContent).toContain('mic');
    expect(state.querySelector('h2')?.textContent).toContain('Rooms will appear here');
    expect(state.querySelector('.empty-state-message')?.textContent).toContain('Check back soon.');
    expect(state.querySelector('.empty-state-actions button')?.textContent).toContain(
      'Start a room',
    );
  });

  it('renders the error variant as an alert with the requested heading level', () => {
    const fixture = TestBed.createComponent(ErrorHost);
    fixture.detectChanges();
    const state = (fixture.nativeElement as HTMLElement).querySelector(
      'app-empty-state',
    ) as HTMLElement;

    expect(state.getAttribute('role')).toBe('alert');
    expect(state.classList.contains('is-error')).toBe(true);
    expect(state.querySelector('h3')?.textContent).toContain("Couldn't load rooms");
    expect(state.querySelector('h2')).toBeNull();
    expect(state.querySelector('.empty-state-message')).toBeNull();
  });

  it('renders a message-only state without icon, title or actions', () => {
    const fixture = TestBed.createComponent(MessageOnlyHost);
    fixture.detectChanges();
    const state = (fixture.nativeElement as HTMLElement).querySelector(
      'app-empty-state',
    ) as HTMLElement;

    expect(state.getAttribute('role')).toBe('status');
    expect(state.querySelector('.empty-state-icon')).toBeNull();
    expect(state.querySelector('h2, h3')).toBeNull();
    expect(state.querySelector('.empty-state-message')?.textContent).toContain('No people yet.');
    expect(state.querySelector('.empty-state-actions')?.childElementCount).toBe(0);
  });
});
