import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { FollowButton } from './follow-button';

describe('FollowButton', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FollowButton],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  function create(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(FollowButton);
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    return { fixture, button };
  }

  it('renders filled Follow with person_add and a named aria label', () => {
    const { button } = create({ state: 'follow', name: 'Amira' });
    expect(button.textContent).toContain('Follow');
    expect(button.textContent).toContain('person_add');
    expect(button.classList.contains('is-following')).toBe(false);
    expect(button.getAttribute('aria-label')).toBe('Follow Amira');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.disabled).toBe(false);
  });

  it('renders Follow back', () => {
    const { button } = create({ state: 'follow-back', name: 'Amira' });
    expect(button.textContent).toContain('Follow back');
    expect(button.textContent).toContain('person_add');
    expect(button.getAttribute('aria-label')).toBe('Follow back Amira');
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  it('renders low-emphasis Following with check and pressed state', () => {
    const { button } = create({ state: 'following', name: 'Amira' });
    expect(button.textContent).toContain('Following');
    expect(button.textContent).toContain('check');
    expect(button.classList.contains('is-following')).toBe(true);
    expect(button.getAttribute('aria-label')).toBe('Unfollow Amira');
    expect(button.getAttribute('aria-pressed')).toBe('true');
  });

  it('omits the aria label when no name is given', () => {
    const { button } = create({ state: 'follow' });
    expect(button.hasAttribute('aria-label')).toBe(false);
  });

  it('disables and announces busy, keeping the state label by default', () => {
    const { button } = create({ state: 'follow', name: 'Amira', busy: true });
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.textContent).toContain('Follow');
  });

  it('shows the busy label while busy when one is given', () => {
    const { button } = create({
      state: 'follow-back',
      name: 'Amira',
      busy: true,
      busyLabel: 'Following…',
    });
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Following…');
  });

  it('disables without busy when disabled is set', () => {
    const { button } = create({ state: 'following', name: 'Amira', disabled: true });
    expect(button.disabled).toBe(true);
    expect(button.hasAttribute('aria-busy')).toBe(false);
  });

  it('emits clicked with the native event and carries the button id', () => {
    const { fixture, button } = create({
      state: 'follow',
      name: 'Amira',
      size: 'regular',
      buttonId: 'followBtn',
    });
    const clickedSpy = vi.fn();
    fixture.componentInstance.clicked.subscribe(clickedSpy);
    expect(button.id).toBe('followBtn');
    expect(fixture.nativeElement.classList.contains('is-regular')).toBe(true);
    button.click();
    expect(clickedSpy).toHaveBeenCalledTimes(1);
    expect(clickedSpy.mock.calls[0]?.[0]).toBeInstanceOf(MouseEvent);
  });

  it('does not emit clicked while busy', () => {
    const { fixture, button } = create({ state: 'follow', name: 'Amira', busy: true });
    const clickedSpy = vi.fn();
    fixture.componentInstance.clicked.subscribe(clickedSpy);
    button.click();
    expect(clickedSpy).not.toHaveBeenCalled();
  });
});
