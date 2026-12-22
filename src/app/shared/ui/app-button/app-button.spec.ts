import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { AppButton, type AppButtonVariant } from './app-button';

@Component({
  imports: [AppButton],
  template: `
    <app-button
      [variant]="variant()"
      [routerLink]="route()"
      [queryParams]="query()"
      [navigationInfo]="info()"
      [iconOnly]="iconOnly()"
      [size]="size()"
      [type]="type()"
      [icon]="icon()"
      [iconPosition]="iconPosition()"
      [loading]="loading()"
      [busy]="busy()"
      [disabled]="disabled()"
      [lowEmphasis]="lowEmphasis()"
      [fullWidth]="fullWidth()"
      [ariaLabel]="ariaLabel()"
      [ariaPressed]="ariaPressed()"
      [buttonId]="buttonId()"
      [buttonClass]="buttonClass()"
      (clicked)="clicks = clicks + 1"
    >
      Save changes
    </app-button>
  `,
})
class AppButtonHost {
  readonly variant = signal<AppButtonVariant>('primary');
  readonly route = signal<string | null>(null);
  readonly query = signal<{ recipientId: string } | null>(null);
  readonly info = signal<{ chatRecipient: { id: string } } | undefined>(undefined);
  readonly iconOnly = signal(false);
  readonly size = signal<'compact' | 'regular'>('regular');
  readonly type = signal<'button' | 'submit'>('button');
  readonly icon = signal<string | null>(null);
  readonly iconPosition = signal<'start' | 'end'>('start');
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly disabled = signal(false);
  readonly lowEmphasis = signal(false);
  readonly fullWidth = signal(false);
  readonly ariaLabel = signal<string | null>(null);
  readonly ariaPressed = signal<boolean | null>(null);
  readonly buttonId = signal<string | null>(null);
  readonly buttonClass = signal<string | null>(null);
  clicks = 0;
}

describe('AppButton', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppButtonHost],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    }).compileComponents();
  });

  function create() {
    const fixture = TestBed.createComponent(AppButtonHost);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    return { fixture, host: fixture.componentInstance, button };
  }

  function refresh(fixture: ReturnType<typeof create>['fixture']) {
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('button') as HTMLButtonElement;
  }

  it('renders a filled primary button with the projected label by default', () => {
    const { fixture, button } = create();
    expect(button.textContent).toContain('Save changes');
    expect(button.classList.contains('mat-mdc-unelevated-button')).toBe(true);
    expect(button.type).toBe('button');
    expect(button.disabled).toBe(false);
    expect(fixture.nativeElement.querySelector('app-button').classList).toContain('is-regular');
  });

  it('keeps an icon action a named link and forwards its recipient and navigation context', () => {
    const { fixture, host } = create();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    host.route.set('/chats');
    host.query.set({ recipientId: 'person-1' });
    const info = { chatRecipient: { id: 'person-1' } };
    host.info.set(info);
    host.iconOnly.set(true);
    host.ariaLabel.set('Message Amina');
    host.ariaPressed.set(true);
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/chats?recipientId=person-1');
    expect(link.getAttribute('aria-label')).toBe('Message Amina');
    expect(link.getAttribute('aria-pressed')).toBe('true');
    link.click();
    expect(navigate).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ info }));
  });

  it.each([
    ['tonal', 'mat-tonal-button'],
    ['outlined', 'mat-mdc-outlined-button'],
    ['text', 'mat-mdc-button'],
  ] as const)('maps variant %s onto the Material %s appearance', (variant, className) => {
    const { fixture, host } = create();
    host.variant.set(variant);
    expect(refresh(fixture).classList.contains(className)).toBe(true);
  });

  it('renders destructive as filled with the destructive treatment class', () => {
    const { fixture, host } = create();
    host.variant.set('destructive');
    const button = refresh(fixture);
    expect(button.classList.contains('mat-mdc-unelevated-button')).toBe(true);
    expect(button.classList.contains('is-destructive')).toBe(true);
  });

  it('marks low-emphasis tonal buttons', () => {
    const { fixture, host } = create();
    host.variant.set('tonal');
    host.lowEmphasis.set(true);
    expect(refresh(fixture).classList.contains('is-low-emphasis')).toBe(true);
  });

  it('renders the icon before the label, or after it when iconPosition is end', () => {
    const { fixture, host, button } = create();
    host.icon.set('check');
    let refreshed = refresh(fixture);
    expect(refreshed.querySelector('mat-icon')?.textContent).toContain('check');
    expect(refreshed.querySelector('mat-icon')?.classList.contains('is-end')).toBe(false);
    host.iconPosition.set('end');
    refreshed = refresh(fixture);
    expect(refreshed.querySelector('mat-icon')?.classList.contains('is-end')).toBe(true);
    expect(button).toBeTruthy();
  });

  it('disables, announces busy and swaps the icon for the loading indicator while loading', () => {
    const { fixture, host } = create();
    host.icon.set('check');
    host.loading.set(true);
    const button = refresh(fixture);
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.querySelector('app-loading-indicator')).toBeTruthy();
    expect(button.querySelector('mat-icon')).toBeNull();
    expect(button.textContent).toContain('Save changes');
    button.click();
    expect(host.clicks).toBe(0);
  });

  it('treats busy as the same state as loading', () => {
    const { fixture, host } = create();
    host.busy.set(true);
    const button = refresh(fixture);
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
  });

  it('disables without busy when disabled is set', () => {
    const { fixture, host } = create();
    host.disabled.set(true);
    const button = refresh(fixture);
    expect(button.disabled).toBe(true);
    expect(button.hasAttribute('aria-busy')).toBe(false);
  });

  it('carries size, full width, type, id, class and aria state onto the native button', () => {
    const { fixture, host } = create();
    host.size.set('compact');
    host.fullWidth.set(true);
    host.type.set('submit');
    host.buttonId.set('saveBtn');
    host.buttonClass.set('legacy-hook');
    host.ariaLabel.set('Save profile changes');
    host.ariaPressed.set(true);
    const button = refresh(fixture);
    const hostEl = fixture.nativeElement.querySelector('app-button') as HTMLElement;
    expect(hostEl.classList.contains('is-compact')).toBe(true);
    expect(hostEl.classList.contains('is-full-width')).toBe(true);
    expect(button.type).toBe('submit');
    expect(button.id).toBe('saveBtn');
    expect(button.classList.contains('legacy-hook')).toBe(true);
    expect(button.getAttribute('aria-label')).toBe('Save profile changes');
    expect(button.getAttribute('aria-pressed')).toBe('true');
  });

  it('emits clicked with the native event', () => {
    const fixture = TestBed.createComponent(AppButton);
    fixture.detectChanges();
    const spy = vi.fn();
    fixture.componentInstance.clicked.subscribe(spy);
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toBeInstanceOf(MouseEvent);
  });
});
