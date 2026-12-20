import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { describe, expect, it } from 'vitest';
import type { AvailabilityEntry } from '../../../../core/auth/auth.models';
import type { ProfileDetailsValue } from './profile-details-form';
import { ProfileDetailsForm } from './profile-details-form';

const emptyDetails: ProfileDetailsValue = {
  interests: [],
  learningObjectives: [],
  availability: [],
  timezone: '',
};

describe('ProfileDetailsForm', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfileDetailsForm],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('uses one pressed state for visible onboarding interests and the saved draft', () => {
    const fixture = TestBed.createComponent(ProfileDetailsForm);
    fixture.componentRef.setInput('saved', emptyDetails);
    fixture.componentRef.setInput('onboarding', true);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const sport = host.querySelector<HTMLButtonElement>('[data-interest="SPORT"]')!;
    expect(sport.getAttribute('aria-pressed')).toBe('false');
    expect(sport.type).toBe('button');

    sport.click();
    fixture.detectChanges();
    expect(sport.getAttribute('aria-pressed')).toBe('true');
    expect(sport.querySelector('.interest-check')?.getAttribute('aria-hidden')).toBe('true');
    expect(fixture.componentInstance.patch().interests).toEqual(['SPORT']);

    sport.click();
    fixture.detectChanges();
    expect(sport.getAttribute('aria-pressed')).toBe('false');
    expect(fixture.componentInstance.patch().interests).toEqual([]);
  });

  it('keeps a goal icon visible with a separate selected check and enforces the goal limit', () => {
    const fixture = TestBed.createComponent(ProfileDetailsForm);
    fixture.componentRef.setInput('saved', emptyDetails);
    fixture.componentRef.setInput('onboarding', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const cards = [...host.querySelectorAll<HTMLButtonElement>('.objective-choice')];
    const work = cards.find((card) => card.textContent?.includes('Work'))!;
    const icon = work.querySelector('.objective-icon');
    expect(cards).toHaveLength(8);
    expect(work.type).toBe('button');
    expect(work.getAttribute('aria-pressed')).toBe('false');
    expect(work.querySelector('.objective-check')).toBeNull();

    work.click();
    fixture.detectChanges();
    expect(work.getAttribute('aria-pressed')).toBe('true');
    expect(work.querySelector('.objective-icon')).toBe(icon);
    expect(work.querySelector('.objective-check')?.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(fixture.componentInstance.patch().learningObjectives).toEqual(['WORK']);

    for (const card of cards.filter((card) => card !== work).slice(0, 3)) {
      card.click();
      fixture.detectChanges();
    }
    expect(cards.filter((card) => card.disabled)).toHaveLength(4);
    work.click();
    fixture.detectChanges();
    expect(work.getAttribute('aria-pressed')).toBe('false');
    expect(work.querySelector('.objective-check')).toBeNull();
    expect(cards.every((card) => !card.disabled)).toBe(true);
  });

  it('shows availability only in the profile editor', () => {
    const fixture = TestBed.createComponent(ProfileDetailsForm);
    fixture.componentRef.setInput('saved', emptyDetails);
    fixture.componentRef.setInput('onboarding', true);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.availability-section')).toBeNull();
    expect(host.textContent).not.toContain('Add availability');

    fixture.componentRef.setInput('onboarding', false);
    fixture.detectChanges();
    expect(host.querySelector('.availability-section')).not.toBeNull();
    expect(host.querySelectorAll('.availability-preset')).toHaveLength(4);
  });

  it('applies quick presets and supports whole-day and whole-period selection', () => {
    const fixture = TestBed.createComponent(ProfileDetailsForm);
    fixture.componentRef.setInput('saved', emptyDetails);
    fixture.detectChanges();
    const form = fixture.componentInstance;

    form.selectPreset('WEEKDAY_EVENINGS');
    expect(form.availability()).toHaveLength(5);
    expect(form.activePreset()).toBe('WEEKDAY_EVENINGS');

    form.toggleAvailabilityColumn('NIGHT');
    expect(form.availability()).toHaveLength(12);
    expect(form.isSlotFullyAvailable('NIGHT')).toBe(true);
    expect(form.activePreset()).toBeNull();

    form.toggleAvailabilityColumn('NIGHT');
    expect(form.availability()).toHaveLength(5);
    form.toggleAvailabilityDay(6);
    expect(form.availability()).toHaveLength(9);
    expect(form.isDayFullyAvailable(6)).toBe(true);
    form.toggleAvailabilityDay(6);
    expect(form.availability()).toHaveLength(5);
  });

  it('restores saved schedules and explicit timezone preferences without changing them', () => {
    const savedSchedule: AvailabilityEntry[] = [
      { dayOfWeek: 2, slot: 'NIGHT' },
      { dayOfWeek: 4, slot: 'EVENING' },
    ];
    const fixture = TestBed.createComponent(ProfileDetailsForm);
    fixture.componentRef.setInput('saved', {
      ...emptyDetails,
      availability: savedSchedule,
      timezone: 'America/New_York',
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.availability()).toEqual(savedSchedule);
    expect(fixture.componentInstance.timezone()).toBe('America/New_York');
    expect(fixture.componentInstance.dirty()).toBe(false);

    fixture.componentInstance.clearAvailability();
    fixture.componentInstance.reset();
    expect(fixture.componentInstance.availability()).toEqual(savedSchedule);
    expect(fixture.componentInstance.timezone()).toBe('America/New_York');
    expect(fixture.componentInstance.dirty()).toBe(false);
  });

  it('uses the browser timezone when no explicit preference was saved', async () => {
    const fixture = TestBed.createComponent(ProfileDetailsForm);
    fixture.componentRef.setInput('saved', emptyDetails);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.timezone()).toBe(
      Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    );
    expect(fixture.componentInstance.dirty()).toBe(false);
  });

  it('searches friendly timezone names but saves the selected IANA identifier', async () => {
    const fixture = TestBed.createComponent(ProfileDetailsForm);
    fixture.componentRef.setInput('saved', emptyDetails);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const form = fixture.componentInstance;
    const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const selectedTimezone =
      browserTimezone === 'Pacific/Auckland' ? 'America/New_York' : 'Pacific/Auckland';

    const changeTimezone = fixture.nativeElement.querySelector(
      'button[aria-label="Change: change time zone"]',
    ) as HTMLButtonElement;
    expect(changeTimezone.hasAttribute('aria-controls')).toBe(false);
    changeTimezone.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(changeTimezone.getAttribute('aria-controls')).toBe('availabilityTimezoneField');
    expect(document.activeElement?.id).toBe('availabilityTimezoneField');

    form.timezoneSearch.set('Casablanca');
    expect(form.filteredTimezones().some((option) => option.timezone === 'Africa/Casablanca')).toBe(
      true,
    );

    form.selectTimezone({ option: { value: selectedTimezone } } as MatAutocompleteSelectedEvent);
    expect(document.activeElement).toBe(changeTimezone);
    expect(form.timezone()).toBe(selectedTimezone);
    expect(form.patch().timezone).toBe(selectedTimezone);
    expect(form.dirty()).toBe(true);
  });

  it('renders the presets and keeps detailed availability collapsed initially', () => {
    const fixture = TestBed.createComponent(ProfileDetailsForm);
    fixture.componentRef.setInput('saved', emptyDetails);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('.availability-preset')).toHaveLength(4);
    expect(
      host
        .querySelector('.availability-customize .mat-expansion-panel-header')
        ?.getAttribute('aria-expanded'),
    ).toBe('false');
    expect(host.textContent).toContain('Not specified');
  });
});
