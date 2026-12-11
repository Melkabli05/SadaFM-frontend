import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { UserProfileResponse } from '../../../../core/auth/auth.models';
import { availabilityPresets } from '../../utils/profile-availability.utils';
import { ProfileDetailsView } from './profile-details-view';

const profile: UserProfileResponse = {
  id: 'user-1',
  username: 'jilali',
  displayName: 'Jilali',
  nativeLanguage: 'ar',
  nativeLanguages: ['ar'],
  learningLanguages: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  availability: availabilityPresets().find((preset) => preset.id === 'WEEKDAY_EVENINGS')!.entries,
  timezone: 'Africa/Casablanca',
};

describe('ProfileDetailsView availability', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfileDetailsView],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('shows a compact summary first and keeps day details behind disclosure', () => {
    const fixture = TestBed.createComponent(ProfileDetailsView);
    fixture.componentRef.setInput('profile', profile);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const summary = host.querySelector('.availability-summary');
    expect(summary?.textContent).toContain('Usually free in the evenings');
    expect(summary?.textContent).toContain('Monday – Friday');
    expect(summary?.textContent).toContain('6 PM–11 PM');
    expect(summary?.textContent).toContain('Casablanca');
    expect(summary?.querySelector('details')?.open).toBe(false);
    expect(summary?.querySelector('table')).toBeNull();
  });

  it('does not render an availability section when no schedule was provided', () => {
    const fixture = TestBed.createComponent(ProfileDetailsView);
    fixture.componentRef.setInput('profile', { ...profile, availability: [] });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.availability-summary')).toBeNull();
  });
});
