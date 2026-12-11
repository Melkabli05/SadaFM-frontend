import { Component, computed, input } from '@angular/core';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import type { AvailabilitySlot, UserProfileResponse } from '../../../../core/auth/auth.models';
import {
  interestLabel,
  objectiveLabel,
  slotLabel,
  WEEK_DAYS,
} from '../../constants/profile-details.constants';
import { formatTimezoneCity } from '../profile-preferences/profile-preferences.utils';

/**
 * Read-only interests, objectives and availability for a profile.
 * Shows nothing at all when the person has not filled any of it in.
 */
@Component({
  selector: 'app-profile-details-view',
  imports: [MatChipsModule, MatIconModule],
  template: `
    @if (hasAnything()) {
      <div class="details-view">
        @if (interests().length) {
          <mat-chip-set aria-label="Interests">
            @for (label of interests(); track label) {
              <mat-chip>{{ label }}</mat-chip>
            }
          </mat-chip-set>
        }
        @if (objectives().length) {
          <p class="details-line">
            <mat-icon aria-hidden="true">flag</mat-icon>
            Learning for {{ objectives().join(', ').toLowerCase() }}
          </p>
        }
        @if (availabilityText()) {
          <p class="details-line">
            <mat-icon aria-hidden="true">schedule</mat-icon>
            Usually free {{ availabilityText() }}
            @if (timezoneCity()) {
              <span>({{ timezoneCity() }} time)</span>
            }
          </p>
        }
      </div>
    }
  `,
  styles: `
    .details-view {
      display: flex;
      flex-direction: column;
      gap: 0.625rem;
      min-width: 0;
    }
    .details-line {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);
    }
    .details-line mat-icon {
      font-size: 1.125rem;
      width: 1.125rem;
      height: 1.125rem;
    }
  `,
})
export class ProfileDetailsView {
  readonly profile = input.required<UserProfileResponse>();

  readonly interests = computed(() => (this.profile().interests ?? []).map(interestLabel));
  readonly objectives = computed(() =>
    (this.profile().learningObjectives ?? []).map(objectiveLabel),
  );
  readonly timezoneCity = computed(() => {
    const timezone = this.profile().timezone;
    return timezone ? formatTimezoneCity(timezone) : '';
  });
  readonly availabilityText = computed(() => {
    const entries = this.profile().availability ?? [];
    if (!entries.length) return '';
    const bySlot = new Map<string, string[]>();
    for (const entry of entries) {
      const day = WEEK_DAYS.find((candidate) => candidate.dayOfWeek === entry.dayOfWeek);
      if (!day) continue;
      const days = bySlot.get(entry.slot) ?? [];
      days.push(day.short);
      bySlot.set(entry.slot, days);
    }
    return [...bySlot.entries()]
      .map(([slot, days]) => `${slotLabel(slot as AvailabilitySlot).toLowerCase()}s (${days.join(', ')})`)
      .join(' · ');
  });
  readonly hasAnything = computed(
    () =>
      this.interests().length > 0 || this.objectives().length > 0 || !!this.availabilityText(),
  );
}
