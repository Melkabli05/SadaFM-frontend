import { Component, computed, input } from '@angular/core';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import type { UserProfileResponse } from '../../../../core/auth/auth.models';
import { interestLabel, objectiveLabel } from '../../constants/profile-details.constants';
import { describeAvailability } from '../../utils/profile-availability.utils';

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
          <section class="details-group" aria-labelledby="profileInterestsLabel">
            <h3 id="profileInterestsLabel">Let's talk about</h3>
            <!-- Display-only chips: stays local, app-filter-chip-row
                 is a single-select filter control. -->
            <mat-chip-set aria-label="Interests">
              @for (label of interests(); track label) {
                <mat-chip>{{ label }}</mat-chip>
              }
            </mat-chip-set>
          </section>
        }
        @if (objectives().length) {
          <p class="details-line">
            <mat-icon aria-hidden="true">school</mat-icon>
            <span><strong>Learning goals</strong> · {{ objectives().join(', ') }}</span>
          </p>
        }
        @if (availability(); as summary) {
          <section class="availability-summary" aria-labelledby="profileAvailabilityLabel">
            <h3 id="profileAvailabilityLabel">Let's talk</h3>
            <div class="availability-highlight">
              <span class="availability-icon"
                ><mat-icon aria-hidden="true">schedule</mat-icon></span
              >
              <div class="availability-copy">
                <strong>{{ summary.headline }}</strong>
                <span>{{ summary.days }}</span>
              </div>
            </div>
            <p class="availability-periods">
              <mat-icon aria-hidden="true">wb_twilight</mat-icon>
              <span>
                {{ summary.periods }}
                @if (summary.timezone) {
                  · {{ summary.timezone }}
                }
              </span>
            </p>
            <details class="availability-details">
              <summary>View weekly availability</summary>
              <ul>
                @for (detail of summary.details; track detail) {
                  <li>{{ detail }}</li>
                }
              </ul>
            </details>
          </section>
        }
      </div>
    }
  `,
  styles: `
    .details-view {
      display: flex;
      flex-direction: column;
      gap: 0.875rem;
      min-width: 0;
    }
    .details-group {
      display: grid;
      gap: 0.375rem;
      min-width: 0;
    }
    .details-group h3 {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-large);
    }
    .availability-summary {
      display: grid;
      gap: 0.875rem;
      min-width: 0;
      padding: 1rem;
      border-radius: 1.5rem;
      background: var(--mat-sys-tertiary-container);
      color: var(--mat-sys-on-tertiary-container);
    }
    .availability-summary h3 {
      margin: 0;
      color: inherit;
      font: var(--mat-sys-title-small);
    }
    .availability-highlight {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-width: 0;
    }
    .availability-icon {
      display: grid;
      flex: 0 0 2.75rem;
      inline-size: 2.75rem;
      block-size: 2.75rem;
      place-items: center;
      border-radius: 50%;
      background: var(--mat-sys-surface);
      color: var(--mat-sys-on-tertiary-container);
    }
    .availability-copy {
      display: grid;
      gap: 0.125rem;
      min-width: 0;
    }
    .availability-copy strong {
      font: var(--mat-sys-title-small);
    }
    .availability-copy span,
    .availability-periods {
      font: var(--mat-sys-body-medium);
    }
    .availability-periods {
      display: flex;
      align-items: flex-start;
      gap: 0.625rem;
      margin: 0;
      padding-block-start: 0.75rem;
      border-block-start: 1px solid color-mix(in srgb, currentColor 18%, transparent);
    }
    .availability-periods mat-icon {
      flex: 0 0 auto;
      font-size: 1.25rem;
      inline-size: 1.25rem;
      block-size: 1.25rem;
    }
    .availability-details {
      color: inherit;
    }
    .availability-details summary {
      min-block-size: var(--touch-min);
      display: flex;
      align-items: center;
      cursor: pointer;
      font: var(--mat-sys-body-medium);
    }
    .availability-details ul {
      display: grid;
      gap: 0.375rem;
      margin: 0;
      padding-inline-start: 1.5rem;
      font: var(--mat-sys-body-small);
    }
    .details-line {
      display: flex;
      align-items: flex-start;
      gap: 0.5rem;
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);
    }
    .details-line strong {
      color: var(--mat-sys-on-surface);
      font-weight: var(--mat-sys-title-small-weight);
    }
    .details-line mat-icon {
      flex: 0 0 auto;
      margin-block-start: 0.125rem;
      font-size: 1.125rem;
      inline-size: 1.125rem;
      block-size: 1.125rem;
    }
  `,
})
export class ProfileDetailsView {
  readonly profile = input.required<UserProfileResponse>();

  readonly interests = computed(() => (this.profile().interests ?? []).map(interestLabel));
  readonly objectives = computed(() =>
    (this.profile().learningObjectives ?? []).map(objectiveLabel),
  );
  readonly availability = computed(() =>
    describeAvailability(this.profile().availability ?? [], this.profile().timezone ?? ''),
  );
  readonly hasAnything = computed(
    () => this.interests().length > 0 || this.objectives().length > 0 || !!this.availability(),
  );
}
