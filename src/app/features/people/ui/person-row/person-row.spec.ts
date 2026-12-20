import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { DiscoveredUserResponse } from '../../../../core/auth/auth.models';
import { PersonRow } from './person-row';

describe('PersonRow', () => {
  const samplePerson: DiscoveredUserResponse = {
    id: 'p1',
    displayName: 'Amira',
    username: 'amira_lang',
    avatarUrl: null,
    countryCode: 'MA',
    nativeLanguage: 'ar',
    followedByMe: false,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PersonRow],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    }).compileComponents();
  });

  it('shows at most one recognized, server-confirmed interest only when enabled', () => {
    const fixture = TestBed.createComponent(PersonRow);
    fixture.componentRef.setInput('person', {
      ...samplePerson,
      matchExplanation: {
        score: 80,
        reasons: [{ code: 'SHARED_INTERESTS', values: ['UNKNOWN', 'PHOTOGRAPHY', 'TRAVEL'] }],
      },
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.person-shared-interest')).toBeNull();

    fixture.componentRef.setInput('showSharedInterest', true);
    fixture.detectChanges();
    const line = fixture.nativeElement.querySelectorAll('.person-shared-interest');
    expect(line).toHaveLength(1);
    expect(line[0].textContent).toBe('You both like travel');

    fixture.componentRef.setInput('person', samplePerson);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.person-shared-interest')).toBeNull();
  });

  it('renders the name, one known spoken language and emits follow', () => {
    const fixture = TestBed.createComponent(PersonRow);
    fixture.componentRef.setInput('person', samplePerson);
    const followSpy = vi.fn();
    fixture.componentInstance.followToggle.subscribe(followSpy);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Amira');
    expect(fixture.nativeElement.textContent).toContain('@amira_lang');
    expect(fixture.nativeElement.textContent).not.toContain('Morocco');
    expect(fixture.nativeElement.textContent).toContain('Speaks');
    expect(fixture.nativeElement.textContent).toContain('Arabic');
    expect(fixture.nativeElement.querySelector('.person-match-info')).toBeNull();
    fixture.nativeElement.querySelector('app-follow-button button')?.click();
    expect(followSpy).toHaveBeenCalledWith(samplePerson);
  });

  it('shows reciprocal language matches and removes repeated language explanations', () => {
    const fixture = TestBed.createComponent(PersonRow);
    fixture.componentRef.setInput('person', {
      ...samplePerson,
      matchExplanation: {
        score: 82,
        reasons: [
          { code: 'NATIVE_TARGET_MATCH', values: ['en', 'fr', 'es'] },
          { code: 'TARGET_NATIVE_MATCH', values: ['ar'] },
          { code: 'SIMILAR_LEVEL', values: [] },
          { code: 'SHARED_INTERESTS', values: ['MUSIC'] },
        ],
      },
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Speaks');
    expect(fixture.nativeElement.textContent).toContain('English');
    expect(fixture.nativeElement.textContent).toContain('Arabic');
    expect(fixture.nativeElement.querySelectorAll('.person-language-group')).toHaveLength(2);
    expect(fixture.nativeElement.textContent).not.toContain('French');
    expect(fixture.nativeElement.textContent).not.toContain('Spanish');
    expect(fixture.nativeElement.querySelector('summary')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Similar learning levels');
    expect(fixture.nativeElement.textContent).not.toContain('82% fit');
    expect(fixture.nativeElement.textContent).not.toContain(
      'Speaks English, which you are learning',
    );
  });

  it('does not imply reciprocity when no learning language is confirmed', () => {
    const fixture = TestBed.createComponent(PersonRow);
    fixture.componentRef.setInput('person', {
      ...samplePerson,
      matchExplanation: {
        score: 82,
        reasons: [{ code: 'SIMILAR_LEVEL', values: [] }],
      },
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Learning');
    expect(fixture.nativeElement.textContent).not.toContain('Similar learning levels');
    expect(fixture.nativeElement.textContent).not.toContain('82% fit');
  });

  it('opens the quick profile from identity and labels an existing follow state accessibly', () => {
    const fixture = TestBed.createComponent(PersonRow);
    fixture.componentRef.setInput('person', {
      ...samplePerson,
      followedByMe: true,
    });
    const openSpy = vi.fn();
    fixture.componentInstance.openProfile.subscribe(openSpy);
    fixture.detectChanges();

    const profileButton = fixture.nativeElement.querySelector(
      '.person-identity-button',
    ) as HTMLButtonElement;
    profileButton.click();
    expect(fixture.nativeElement.querySelector('.person-more-button')).toBeNull();
    expect(openSpy).toHaveBeenCalledWith({
      ...samplePerson,
      followedByMe: true,
    });
    expect(fixture.nativeElement.querySelector('.person-follow-status')?.textContent).toContain(
      'Following',
    );
    expect(profileButton.hasAttribute('aria-label')).toBe(false);
    expect(profileButton.textContent).toContain('Amira');
    expect(profileButton.querySelector('.person-language-label')?.textContent).toBe('Speaks');
    expect(profileButton.querySelector('.person-language-names')?.textContent).toBe('Arabic');
    expect(fixture.nativeElement.querySelector('app-follow-button')).toBeNull();
    expect(fixture.nativeElement.querySelector('a[href*="/chats"]')).toBeNull();
  });

  it('supports a compact search-row layout without changing profile or action behavior', () => {
    const fixture = TestBed.createComponent(PersonRow);
    fixture.componentRef.setInput('person', samplePerson);
    fixture.componentRef.setInput('layout', 'row');
    fixture.detectChanges();

    expect(fixture.nativeElement.getAttribute('data-layout')).toBe('row');
    expect(fixture.nativeElement.querySelector('app-user-list-item')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.person-card')).toBeNull();
    expect(fixture.nativeElement.querySelector('.person-exchange')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Arabic');
    expect(fixture.nativeElement.textContent).not.toContain('Morocco');
    expect(fixture.nativeElement.textContent).not.toContain('@amira_lang');
    expect(
      fixture.nativeElement.querySelector('.user-identity').getAttribute('aria-label'),
    ).toContain('@amira_lang');
    expect(fixture.nativeElement.querySelector('.user-identity')).toBeTruthy();
    expect(
      fixture.nativeElement.querySelector('.user-actions app-follow-button button'),
    ).toBeTruthy();
    const openSpy = vi.fn();
    fixture.componentInstance.openProfile.subscribe(openSpy);
    fixture.nativeElement.querySelector('.user-identity').click();
    expect(openSpy).toHaveBeenCalledExactlyOnceWith(samplePerson);
    expect(fixture.nativeElement.querySelector('.user-actions .user-more-button')).toBeNull();
  });
  it.each(['card', 'row'] as const)(
    'shows one action and preserves chat navigation in the %s layout',
    (layout) => {
      const fixture = TestBed.createComponent(PersonRow);
      fixture.componentRef.setInput('person', samplePerson);
      fixture.componentRef.setInput('layout', layout);
      fixture.componentRef.setInput('showMessage', true);
      fixture.detectChanges();

      const follow: HTMLButtonElement = fixture.nativeElement.querySelector(
        'app-follow-button button',
      );
      expect(follow.getAttribute('aria-label')).toBe('Follow Amira');
      expect(follow.classList.contains('is-low-emphasis')).toBe(layout === 'card');
      expect(follow.classList.contains(layout === 'card' ? 'is-tonal' : 'is-primary')).toBe(true);
      expect(fixture.nativeElement.querySelector('a[href*="/chats"]')).toBeNull();

      follow.focus();
      follow.click();
      fixture.componentRef.setInput('person', { ...samplePerson, followedByMe: true });
      fixture.detectChanges();
      const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a[href*="/chats"]');

      expect(link.getAttribute('href')).toContain('recipientId=p1');
      expect(link.getAttribute('aria-label')).toBe('Message Amira');
      expect(link.textContent).toContain('Message');
      expect(link.classList.contains('is-tonal')).toBe(true);
      expect(fixture.nativeElement.querySelector('.person-follow-status')?.textContent).toContain(
        'Following',
      );
      expect(link.classList.contains('is-low-emphasis')).toBe(layout === 'row');
      expect(fixture.nativeElement.querySelector('app-follow-button')).toBeNull();
      expect(document.activeElement).toBe(link);
      expect(fixture.componentInstance.chatInfo()).toEqual({
        chatRecipient: { id: 'p1', displayName: 'Amira', avatarUrl: null, nativeLanguage: 'ar' },
      });
    },
  );
});
