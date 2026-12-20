import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { UserListItem } from './user-list-item';

describe('UserListItem', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserListItem],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  function create(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(UserListItem);
    fixture.componentRef.setInput('displayName', 'Marisel V');
    fixture.componentRef.setInput('username', 'mariselv_ml28n3');
    fixture.componentRef.setInput('fallbackText', 'M');
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
    return fixture;
  }

  it('renders compact identity with language and country, low-emphasis Following', () => {
    const fixture = create({
      language: 'Spanish',
      country: 'United States',
      action: 'following',
    });
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Marisel V');
    expect(text).toContain('@mariselv_ml28n3');
    expect(text).toContain('Spanish');
    expect(text).toContain('United States');
    const button = fixture.nativeElement.querySelector(
      'app-follow-button button',
    ) as HTMLButtonElement;
    expect(button.textContent).toContain('Following');
    expect(button.classList.contains('is-following')).toBe(true);
    expect(button.getAttribute('aria-label')).toBe('Unfollow Marisel V');
    expect(button.getAttribute('aria-pressed')).toBe('true');
  });

  it('emits open and action separately without nested interactive controls', () => {
    const fixture = create({ action: 'follow-back' });
    const openSpy = vi.fn();
    const actionSpy = vi.fn();
    fixture.componentInstance.openProfile.subscribe(openSpy);
    fixture.componentInstance.actionSelected.subscribe(actionSpy);

    const identity = fixture.nativeElement.querySelector('.user-identity') as HTMLButtonElement;
    expect(identity.querySelector('button')).toBeNull();
    identity.click();
    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(actionSpy).not.toHaveBeenCalled();

    const button = fixture.nativeElement.querySelector(
      'app-follow-button button',
    ) as HTMLButtonElement;
    expect(button.textContent).toContain('Follow back');
    button.click();
    expect(actionSpy).toHaveBeenCalledTimes(1);
    expect(openSpy).toHaveBeenCalledTimes(1);
  });

  it('renders a static identity with an invite action', () => {
    const fixture = create({
      action: 'invited',
      interactive: false,
      showMenu: false,
      actionDisabled: true,
    });
    const identity = fixture.nativeElement.querySelector('.user-identity');
    expect(identity.tagName).toBe('DIV');
    const button = fixture.nativeElement.querySelector('.user-action-button') as HTMLButtonElement;
    expect(button.textContent).toContain('Invited');
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-label')).toBe('Invited Marisel V');
    expect(button.hasAttribute('aria-pressed')).toBe(false);
  });

  it('announces username, spoken language and country with the identity', () => {
    const fixture = create({
      language: 'Spanish, French',
      country: 'United States',
      action: 'follow',
    });
    const identity = fixture.nativeElement.querySelector('.user-identity') as HTMLButtonElement;
    expect(identity.getAttribute('aria-label')).toBe(
      'View Marisel V profile, @mariselv_ml28n3, speaks Spanish, French, United States',
    );
    const capsule = fixture.nativeElement.querySelector('.user-language-capsule [title]') as HTMLElement;
    expect(capsule.title).toBe('Spanish, French');
  });

  it('renders without country or avatar photo using the fallback initial', () => {
    const fixture = create({ language: 'Arabic', action: 'follow' });
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Arabic');
    expect(text).toContain('M');
    const identity = fixture.nativeElement.querySelector('.user-identity') as HTMLButtonElement;
    expect(identity.getAttribute('aria-label')).toContain('speaks Arabic');
    expect(identity.getAttribute('aria-label')).not.toContain('undefined');
  });

  it('hides action and menu when not applicable', () => {
    const fixture = create({ action: 'none', showMenu: false });
    expect(fixture.nativeElement.querySelector('.user-action-button')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-follow-button')).toBeNull();
    expect(fixture.nativeElement.querySelector('.user-more-button')).toBeNull();
  });
});
