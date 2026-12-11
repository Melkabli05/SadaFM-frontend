import { Component, computed, DestroyRef, effect, inject, input, linkedSignal, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import type {
  AvailabilityEntry,
  AvailabilitySlot,
  InterestCode,
  LearningObjectiveCode,
  UpdateProfileRequest,
} from '../../../../core/auth/auth.models';
import {
  AVAILABILITY_SLOTS,
  INTEREST_OPTIONS,
  OBJECTIVE_OPTIONS,
  PROFILE_MAX_INTERESTS,
  PROFILE_MAX_OBJECTIVES,
  WEEK_DAYS,
} from '../../constants/profile-details.constants';

export interface ProfileDetailsValue {
  readonly interests: readonly InterestCode[];
  readonly learningObjectives: readonly LearningObjectiveCode[];
  readonly availability: readonly AvailabilityEntry[];
  readonly timezone: string;
}

function sameSet<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((value) => b.includes(value));
}

function availabilityKey(entry: AvailabilityEntry): string {
  return `${entry.dayOfWeek}:${entry.slot}`;
}

/**
 * Edit form for interests, learning objectives and weekly conversation availability.
 * Follows the profile-about-form pattern: the page owns saving, this form only reports
 * dirty/canSave and hands back a ready-to-send patch through {@link patch}.
 */
@Component({
  selector: 'app-profile-details-form',
  imports: [MatButtonModule, MatChipsModule, MatFormFieldModule, MatSelectModule],
  template: `
    <fieldset class="details-group">
      <legend>Interests <span class="details-hint">pick up to {{ maxInterests }}</span></legend>
      <mat-chip-listbox multiple aria-label="Interests">
        @for (option of interestOptions; track option.code) {
          <mat-chip-option
            [selected]="interests().includes(option.code)"
            [disabled]="!interests().includes(option.code) && interests().length >= maxInterests"
            (click)="toggleInterest(option.code)"
          >
            {{ option.label }}
          </mat-chip-option>
        }
      </mat-chip-listbox>
    </fieldset>

    <fieldset class="details-group">
      <legend>Why are you learning? <span class="details-hint">pick up to {{ maxObjectives }}</span></legend>
      <mat-chip-listbox multiple aria-label="Learning objectives">
        @for (option of objectiveOptions; track option.code) {
          <mat-chip-option
            [selected]="objectives().includes(option.code)"
            [disabled]="!objectives().includes(option.code) && objectives().length >= maxObjectives"
            (click)="toggleObjective(option.code)"
          >
            {{ option.label }}
          </mat-chip-option>
        }
      </mat-chip-listbox>
    </fieldset>

    <fieldset class="details-group">
      <legend>When are you usually free to talk?</legend>
      <div class="availability-grid" role="group" aria-label="Weekly availability">
        <span aria-hidden="true"></span>
        @for (slot of slots; track slot.code) {
          <span class="availability-head">{{ slot.label }}<small>{{ slot.hours }}</small></span>
        }
        @for (day of days; track day.dayOfWeek) {
          <span class="availability-day">{{ day.short }}</span>
          @for (slot of slots; track slot.code) {
            <button
              type="button"
              class="availability-cell"
              [class.is-on]="isAvailable(day.dayOfWeek, slot.code)"
              [attr.aria-pressed]="isAvailable(day.dayOfWeek, slot.code)"
              [attr.aria-label]="day.long + ' ' + slot.label"
              (click)="toggleAvailability(day.dayOfWeek, slot.code)"
            >
              {{ isAvailable(day.dayOfWeek, slot.code) ? '✓' : '' }}
            </button>
          }
        }
      </div>
      <mat-form-field class="timezone-field">
        <mat-label>Your timezone</mat-label>
        <mat-select [value]="timezone()" (selectionChange)="timezone.set($event.value)">
          @for (zone of timezones; track zone) {
            <mat-option [value]="zone">{{ zone }}</mat-option>
          }
        </mat-select>
        <mat-hint>Availability is read in this timezone</mat-hint>
      </mat-form-field>
    </fieldset>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .details-group {
      border: 0;
      margin: 0 0 1.25rem;
      padding: 0;
      min-width: 0;
    }
    .details-group legend {
      font: var(--mat-sys-title-small);
      margin-bottom: 0.5rem;
      padding: 0;
    }
    .details-hint {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
    .availability-grid {
      display: grid;
      grid-template-columns: 3rem repeat(4, minmax(0, 1fr));
      gap: 0.375rem;
      align-items: center;
      max-width: 34rem;
    }
    .availability-head {
      display: flex;
      flex-direction: column;
      text-align: center;
      font: var(--mat-sys-label-medium);
    }
    .availability-head small {
      color: var(--mat-sys-on-surface-variant);
    }
    .availability-day {
      font: var(--mat-sys-label-medium);
    }
    .availability-cell {
      min-height: 2.5rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 0.75rem;
      background: var(--mat-sys-surface);
      color: var(--mat-sys-on-primary-container);
      cursor: pointer;
    }
    .availability-cell.is-on {
      background: var(--mat-sys-primary-container);
      border-color: var(--mat-sys-primary);
    }
    .timezone-field {
      margin-top: 1rem;
      width: min(100%, 22rem);
    }
  `,
})
export class ProfileDetailsForm {
  private readonly destroyRef = inject(DestroyRef);

  readonly saved = input.required<ProfileDetailsValue>();
  readonly dirtyChange = output<boolean>();
  readonly canSaveChange = output<boolean>();

  readonly interestOptions = INTEREST_OPTIONS;
  readonly objectiveOptions = OBJECTIVE_OPTIONS;
  readonly slots = AVAILABILITY_SLOTS;
  readonly days = WEEK_DAYS;
  readonly maxInterests = PROFILE_MAX_INTERESTS;
  readonly maxObjectives = PROFILE_MAX_OBJECTIVES;
  readonly timezones: readonly string[] =
    typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('timeZone')
      : [Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'];

  readonly interests = linkedSignal<readonly InterestCode[]>(() => [...this.saved().interests]);
  readonly objectives = linkedSignal<readonly LearningObjectiveCode[]>(() => [
    ...this.saved().learningObjectives,
  ]);
  readonly availability = linkedSignal<readonly AvailabilityEntry[]>(() => [
    ...this.saved().availability,
  ]);
  readonly timezone = linkedSignal<string>(
    () => this.saved().timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  );

  readonly dirty = computed(() => {
    const saved = this.saved();
    return (
      !sameSet(this.interests(), saved.interests) ||
      !sameSet(this.objectives(), saved.learningObjectives) ||
      !sameSet(this.availability().map(availabilityKey), saved.availability.map(availabilityKey)) ||
      this.timezone() !== (saved.timezone || this.timezone())
    );
  });
  readonly canSave = computed(() => this.dirty());

  constructor() {
    effect(() => {
      if (this.destroyRef.destroyed) return;
      this.dirtyChange.emit(this.dirty());
    });
    effect(() => {
      if (this.destroyRef.destroyed) return;
      this.canSaveChange.emit(this.canSave());
    });
  }

  toggleInterest(code: InterestCode): void {
    this.interests.update((current) =>
      current.includes(code)
        ? current.filter((value) => value !== code)
        : current.length >= PROFILE_MAX_INTERESTS
          ? current
          : [...current, code],
    );
  }

  toggleObjective(code: LearningObjectiveCode): void {
    this.objectives.update((current) =>
      current.includes(code)
        ? current.filter((value) => value !== code)
        : current.length >= PROFILE_MAX_OBJECTIVES
          ? current
          : [...current, code],
    );
  }

  isAvailable(dayOfWeek: number, slot: AvailabilitySlot): boolean {
    return this.availability().some(
      (entry) => entry.dayOfWeek === dayOfWeek && entry.slot === slot,
    );
  }

  toggleAvailability(dayOfWeek: number, slot: AvailabilitySlot): void {
    this.availability.update((current) =>
      current.some((entry) => entry.dayOfWeek === dayOfWeek && entry.slot === slot)
        ? current.filter((entry) => !(entry.dayOfWeek === dayOfWeek && entry.slot === slot))
        : [...current, { dayOfWeek, slot }],
    );
  }

  /** The exact PATCH body for profile.store.patchSection. */
  patch(): UpdateProfileRequest {
    return {
      interests: this.interests(),
      learningObjectives: this.objectives(),
      availability: this.availability(),
      timezone: this.timezone(),
    };
  }

  reset(): void {
    const saved = this.saved();
    this.interests.set([...saved.interests]);
    this.objectives.set([...saved.learningObjectives]);
    this.availability.set([...saved.availability]);
    this.timezone.set(saved.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  }
}

