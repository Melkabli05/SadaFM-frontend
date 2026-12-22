import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  MatAutocompleteModule,
  type MatAutocompleteSelectedEvent,
} from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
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
  type AvailabilityPresetId,
} from '../../constants/profile-details.constants';
import {
  availabilityPresets,
  availabilityTimezoneLabel,
  describeAvailability,
  matchAvailabilityPreset,
} from '../../utils/profile-availability.utils';

export interface ProfileDetailsValue {
  readonly interests: readonly InterestCode[];
  readonly learningObjectives: readonly LearningObjectiveCode[];
  readonly availability: readonly AvailabilityEntry[];
  readonly timezone: string;
}

interface TimezoneOption {
  readonly timezone: string;
  readonly label: string;
}

function sameSet<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((value) => b.includes(value));
}

function availabilityKey(entry: AvailabilityEntry): string {
  return `${entry.dayOfWeek}:${entry.slot}`;
}

function detectBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function supportedTimezones(): readonly string[] {
  try {
    return typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('timeZone')
      : ['UTC'];
  } catch {
    return ['UTC'];
  }
}

/**
 * Edit profile interests, learning goals and conversation availability. The page owns saving;
 * this component keeps an editable draft and returns the existing API representation.
 */
@Component({
  selector: 'app-profile-details-form',
  imports: [
    MatAutocompleteModule,
    MatButtonModule,
    MatChipsModule,
    MatExpansionModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
  ],
  template: `
    <fieldset class="details-group">
      <legend>
        Why are you learning? <span class="details-hint">Pick up to {{ maxObjectives }}</span>
      </legend>
      @if (onboarding()) {
        <div class="objective-grid">
          @for (option of objectiveOptions; track option.code) {
            @let selected = objectives().includes(option.code);
            <button
              matButton="tonal"
              type="button"
              class="objective-choice"
              [attr.aria-pressed]="selected"
              [disabled]="!selected && objectives().length >= maxObjectives"
              (click)="toggleObjective(option.code)"
            >
              <span class="objective-content">
                <span class="objective-icons" aria-hidden="true">
                  <mat-icon class="objective-icon">{{ objectiveIcons[option.code] }}</mat-icon>
                  @if (selected) {
                    <mat-icon class="objective-check">check_circle</mat-icon>
                  }
                </span>
                <span>{{ option.label }}</span>
              </span>
            </button>
          }
        </div>
      } @else {
        <mat-chip-listbox multiple aria-label="Learning objectives">
          @for (option of objectiveOptions; track option.code) {
            <mat-chip-option
              [selected]="objectives().includes(option.code)"
              [disabled]="!objectives().includes(option.code) && objectives().length >= maxObjectives"
              (selectionChange)="$event.isUserInput && toggleObjective(option.code)"
            >{{ option.label }}</mat-chip-option>
          }
        </mat-chip-listbox>
      }
    </fieldset>

    <fieldset class="details-group">
      <legend>
        What do you enjoy talking about? <span class="details-hint">Pick up to {{ maxInterests }}</span>
      </legend>
      @if (onboarding()) {
        <div class="onboarding-interests" id="profileInterestOptions">
          @for (option of visibleInterests(); track option.code) {
            @let selected = interests().includes(option.code);
            <button
              matButton="tonal"
              type="button"
              class="interest-choice"
              [attr.data-interest]="option.code"
              [attr.aria-pressed]="selected"
              [disabled]="!selected && interests().length >= maxInterests"
              (click)="toggleInterest(option.code)"
            >
              <span class="interest-choice-content">
                @if (selected) {
                  <svg class="interest-check" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                    <path d="m5 12 4 4L19 6" fill="none" stroke="currentColor"
                      stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                }
                <span>{{ option.label }}</span>
              </span>
            </button>
          }
        </div>
        <button matButton="text" type="button" aria-controls="profileInterestOptions"
          [attr.aria-expanded]="showAllInterests()" (click)="toggleInterestOptions()">
          {{ showAllInterests() ? 'Fewer interests' : 'More interests' }}
        </button>
      } @else {
        <mat-chip-listbox multiple aria-label="Interests">
          @for (option of visibleInterests(); track option.code) {
            <mat-chip-option
              [selected]="interests().includes(option.code)"
              [disabled]="!interests().includes(option.code) && interests().length >= maxInterests"
              (selectionChange)="$event.isUserInput && toggleInterest(option.code)"
            >{{ option.label }}</mat-chip-option>
          }
        </mat-chip-listbox>
      }
    </fieldset>

    @if (!onboarding()) {
    <section class="availability-section" aria-labelledby="availabilityHeading">
      <div class="availability-intro">
        <h3 id="availabilityHeading">When do you like to talk?</h3>
        <p>Help people find a good time to practise with you.</p>
      </div>

      <div class="availability-presets" role="group" aria-label="Availability presets">
        @for (preset of presets; track preset.id) {
          <button
            matButton="tonal"
            type="button"
            class="availability-preset"
            [class.is-selected]="activePreset() === preset.id"
            [attr.aria-pressed]="activePreset() === preset.id"
            (click)="selectPreset(preset.id)"
          >
            <mat-icon aria-hidden="true">{{ preset.icon }}</mat-icon>
            <span>{{ preset.label }}</span>
            @if (activePreset() === preset.id) {
              <mat-icon class="preset-check" aria-hidden="true">check_circle</mat-icon>
            }
          </button>
        }
      </div>

      <mat-expansion-panel class="availability-customize">
        <mat-expansion-panel-header>
          <mat-panel-title>
            <mat-icon aria-hidden="true">calendar_view_week</mat-icon>
            Customize availability
          </mat-panel-title>
        </mat-expansion-panel-header>

        <div class="customize-content">
          <p class="customize-hint">Select a day or time to update the whole row or column.</p>
          <div class="availability-grid" role="group" aria-label="Weekly availability">
            <span class="availability-corner" aria-hidden="true"></span>
            @for (slot of slots; track slot.code) {
              <button
                matButton="text"
                type="button"
                class="availability-column"
                [attr.aria-pressed]="isSlotFullyAvailable(slot.code)"
                [attr.aria-label]="slot.label + ' ' + slot.hours + ': toggle all days'"
                (click)="toggleAvailabilityColumn(slot.code)"
              >
                <span>{{ slot.label }}</span>
                <small>{{ slot.hours }}</small>
              </button>
            }

            @for (day of days; track day.dayOfWeek) {
              <button
                matButton="text"
                type="button"
                class="availability-day"
                [attr.aria-pressed]="isDayFullyAvailable(day.dayOfWeek)"
                [attr.aria-label]="day.short + ': toggle all times for ' + day.long"
                (click)="toggleAvailabilityDay(day.dayOfWeek)"
              >
                {{ day.short }}
              </button>
              @for (slot of slots; track slot.code) {
                <button
                  matButton="tonal"
                  type="button"
                  class="availability-cell"
                  [class.is-on]="isAvailable(day.dayOfWeek, slot.code)"
                  [attr.aria-pressed]="isAvailable(day.dayOfWeek, slot.code)"
                  [attr.aria-label]="day.long + ' ' + slot.label"
                  (click)="toggleAvailability(day.dayOfWeek, slot.code)"
                >
                  <mat-icon aria-hidden="true">
                    {{ isAvailable(day.dayOfWeek, slot.code) ? 'check' : 'add' }}
                  </mat-icon>
                </button>
              }
            }
          </div>
        </div>
      </mat-expansion-panel>

      <div class="availability-timezone">
        <mat-icon class="timezone-icon" aria-hidden="true">public</mat-icon>
        <div class="timezone-copy">
          <strong>{{ timezoneLabel() }}</strong>
          <span>Availability uses this time zone.</span>
        </div>
        <button
          matButton="text"
          type="button"
          #timezoneToggle
          [attr.aria-label]="
            timezonePickerOpen() ? 'Done: finish changing time zone' : 'Change: change time zone'
          "
          [attr.aria-expanded]="timezonePickerOpen()"
          [attr.aria-controls]="timezonePickerOpen() ? 'availabilityTimezoneField' : null"
          (click)="toggleTimezonePicker()"
        >
          {{ timezonePickerOpen() ? 'Done' : 'Change' }}
        </button>
      </div>

      @if (timezonePickerOpen()) {
        <mat-form-field class="timezone-field" subscriptSizing="dynamic">
          <mat-label>Search time zones</mat-label>
          <input
            matInput
            #timezoneInput
            id="availabilityTimezoneField"
            type="text"
            autocomplete="off"
            [value]="timezoneSearch()"
            [matAutocomplete]="timezoneAutocomplete"
            (input)="setTimezoneQuery($event)"
          />
          <mat-autocomplete
            #timezoneAutocomplete="matAutocomplete"
            [autoActiveFirstOption]="true"
            (optionSelected)="selectTimezone($event)"
          >
            @for (option of filteredTimezones(); track option.timezone) {
              <mat-option [value]="option.timezone">
                <span>{{ option.label }}</span>
                <small class="timezone-id">{{ option.timezone }}</small>
              </mat-option>
            } @empty {
              <mat-option disabled>No matching time zones</mat-option>
            }
          </mat-autocomplete>
          <mat-hint>Time changes follow the local rules for each region.</mat-hint>
        </mat-form-field>
      }

      <div class="availability-summary" aria-live="polite" aria-atomic="true">
        <mat-icon aria-hidden="true">schedule</mat-icon>
        <div class="summary-copy">
          <span>Your availability</span>
          <strong>{{ availabilitySummary()?.headline ?? 'Not specified' }}</strong>
          @if (availabilitySummary(); as summary) {
            <small>{{ summary.details.join(' · ') }}</small>
          }
        </div>
        @if (availability().length) {
          <button matButton="text" type="button" (click)="clearAvailability()">Clear</button>
        }
      </div>
      <p class="availability-optional">Optional · You can change this anytime.</p>
    </section>
    }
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
    .objective-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--sp-s);
    }
    .objective-grid .objective-choice {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      align-content: start;
      min-block-size: var(--touch-min);
      block-size: auto;
      min-inline-size: 0;
      border-radius: var(--shape-l);
      padding: var(--sp-s) var(--sp-m);
      background: var(--mat-sys-surface-container-low);
      color: var(--mat-sys-on-surface);
      font: var(--mat-sys-title-small);
      white-space: normal;
      overflow-wrap: anywhere;
      text-align: start;
    }
    .objective-content {
      display: grid;
      align-content: start;
      gap: var(--sp-xs);
      inline-size: 100%;
    }
    .objective-icons {
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: var(--sp-xs);
      color: var(--mat-sys-primary);
    }
    .objective-icons mat-icon {
      flex: 0 0 var(--icon-m);
      inline-size: var(--icon-m);
      block-size: var(--icon-m);
      font-size: var(--icon-m);
      line-height: 1;
      overflow: hidden;
      white-space: nowrap;
    }
    .objective-grid .objective-choice[aria-pressed='true'] {
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
    }
    .objective-choice[aria-pressed='true'] .objective-icons {
      color: inherit;
    }
    .objective-choice:disabled {
      opacity: 0.55;
    }
    .onboarding-interests {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sp-xs);
    }
    .interest-choice {
      min-block-size: var(--touch-min);
      block-size: auto;
      min-inline-size: 0;
      max-inline-size: 100%;
      padding: var(--sp-xs) var(--sp-m);
      color: var(--mat-sys-on-surface-variant);
      background: var(--mat-sys-surface-container);
      font-weight: 500;
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .interest-choice-content {
      display: inline-flex;
      align-items: center;
      gap: var(--sp-xs);
      max-inline-size: 100%;
    }
    .interest-check {
      flex: 0 0 var(--icon-m);
      inline-size: var(--icon-m);
      block-size: var(--icon-m);
    }
    .interest-choice[aria-pressed='true'] {
      color: var(--selected-ink);
      background: var(--selected-bg);
    }
    .interest-choice:disabled {
      opacity: 0.55;
    }
    .availability-section {
      display: grid;
      gap: 1rem;
      min-width: 0;
    }
    .availability-intro h3 {
      margin: 0;
      font: var(--mat-sys-title-medium);
    }
    .availability-intro p,
    .customize-hint {
      margin: 0.25rem 0 0;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);
    }
    .availability-presets {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.625rem;
    }
    .availability-preset {
      justify-content: flex-start;
      min-height: 3.75rem;
      padding-inline: 1rem;
      gap: 0.625rem;
      text-align: start;
    }
    .availability-preset > span {
      flex: 1;
    }
    .availability-preset.is-selected {
      background: var(--selected-bg);
      color: var(--selected-ink);
    }
    .availability-preset mat-icon {
      color: var(--mat-sys-on-surface-variant);
    }
    .availability-preset.is-selected mat-icon {
      color: var(--selected-ink);
    }
    .availability-preset .preset-check {
      font-size: 1.125rem;
      inline-size: 1.125rem;
      block-size: 1.125rem;
    }
    .availability-customize {
      background: var(--mat-sys-surface-container-low);
      box-shadow: none;
    }
    .availability-customize mat-panel-title {
      align-items: center;
      gap: 0.625rem;
      color: var(--mat-sys-primary);
    }
    .customize-content {
      display: grid;
      gap: 0.75rem;
      padding-block: 0.25rem 0.5rem;
    }
    .customize-hint {
      margin: 0;
      font: var(--mat-sys-body-small);
    }
    .availability-grid {
      display: grid;
      grid-template-columns: minmax(3.25rem, 0.9fr) repeat(4, minmax(3rem, 1fr));
      gap: 0.25rem;
      align-items: center;
      min-width: 0;
    }
    .availability-column,
    .availability-day {
      inline-size: 100%;
      min-width: 0;
      min-height: var(--touch-min);
      padding-inline: 0.125rem;
      line-height: 1.15;
    }
    .availability-column {
      display: flex;
      flex-direction: column;
      justify-content: center;
      white-space: normal;
      font: var(--mat-sys-label-small);
    }
    .availability-column small {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-small);
    }
    .availability-day {
      justify-content: flex-start;
      font: var(--mat-sys-label-medium);
    }
    .availability-cell {
      inline-size: 100%;
      min-width: 0;
      min-inline-size: var(--touch-min);
      min-block-size: var(--touch-min);
      padding: 0;
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface-variant);
    }
    .availability-cell.is-on {
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
    }
    .availability-cell mat-icon {
      margin: 0;
      font-size: 1.125rem;
      inline-size: 1.125rem;
      block-size: 1.125rem;
    }
    .availability-timezone {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-width: 0;
    }
    .timezone-icon {
      color: var(--mat-sys-on-surface-variant);
    }
    .timezone-copy,
    .summary-copy {
      display: grid;
      gap: 0.125rem;
      min-width: 0;
    }
    .timezone-copy {
      flex: 1;
    }
    .timezone-copy strong,
    .summary-copy strong {
      color: var(--mat-sys-on-surface);
      font: var(--mat-sys-body-large);
      font-weight: 600;
    }
    .timezone-copy span,
    .summary-copy span,
    .summary-copy small {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
    .timezone-field {
      width: 100%;
    }
    .timezone-id {
      display: block;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-small);
    }
    .availability-summary {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-width: 0;
      padding: 0.875rem 1rem;
      border-radius: 1.25rem;
      background: var(--mat-sys-surface-container-high);
    }
    .availability-summary > mat-icon {
      flex: 0 0 auto;
      color: var(--mat-sys-primary);
    }
    .summary-copy {
      flex: 1;
    }
    .summary-copy small {
      overflow-wrap: anywhere;
    }
    .availability-optional {
      margin: -0.5rem 0 0;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
    @media (max-width: 36rem) {
      .availability-presets {
        gap: 0.5rem;
      }
      .availability-preset {
        min-height: 3.5rem;
        padding-inline: 0.75rem;
        gap: 0.375rem;
        font: var(--mat-sys-label-large);
      }
      .availability-preset mat-icon {
        font-size: 1.25rem;
        inline-size: 1.25rem;
        block-size: 1.25rem;
      }
      .availability-grid {
        grid-template-columns: minmax(2.75rem, 0.8fr) repeat(4, minmax(3rem, 1fr));
        gap: 0.125rem;
      }
    }
  `,
})
export class ProfileDetailsForm {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly timezoneToggle = viewChild('timezoneToggle', { read: ElementRef<HTMLButtonElement> });
  private readonly timezoneInput = viewChild('timezoneInput', { read: ElementRef<HTMLInputElement> });

  readonly saved = input.required<ProfileDetailsValue>();
  readonly onboarding = input(false);
  readonly objectiveIcons: Record<LearningObjectiveCode, string> = {
    TRAVEL: 'flight',
    WORK: 'work',
    STUDY_EXAMS: 'school',
    MOVING_ABROAD: 'public',
    FAMILY_FRIENDS: 'group',
    CULTURE_MEDIA: 'movie',
    CONFIDENCE_SPEAKING: 'mic',
    JUST_FOR_FUN: 'sentiment_satisfied',
  };
  readonly dirtyChange = output<boolean>();
  readonly canSaveChange = output<boolean>();

  readonly showAllInterests = signal(false);
  readonly visibleInterests = computed(() =>
    this.onboarding() && !this.showAllInterests()
      ? INTEREST_OPTIONS.filter((option, index) => index < 12 || this.interests().includes(option.code))
      : INTEREST_OPTIONS,
  );
  readonly objectiveOptions = OBJECTIVE_OPTIONS;
  readonly slots = AVAILABILITY_SLOTS;
  readonly days = WEEK_DAYS;
  readonly presets = availabilityPresets();
  readonly maxInterests = PROFILE_MAX_INTERESTS;
  readonly maxObjectives = PROFILE_MAX_OBJECTIVES;
  readonly timezones = supportedTimezones();
  private readonly browserTimezone = signal('UTC');

  readonly interests = linkedSignal<readonly InterestCode[]>(() => [...this.saved().interests]);
  readonly objectives = linkedSignal<readonly LearningObjectiveCode[]>(() => [
    ...this.saved().learningObjectives,
  ]);
  readonly availability = linkedSignal<readonly AvailabilityEntry[]>(() => [
    ...this.saved().availability,
  ]);
  readonly timezone = linkedSignal<string>(() => this.saved().timezone || this.browserTimezone());
  readonly timezonePickerOpen = signal(false);
  readonly timezoneSearch = signal('');

  readonly activePreset = computed(() => matchAvailabilityPreset(this.availability()));
  readonly availabilitySummary = computed(() =>
    describeAvailability(this.availability(), this.timezone()),
  );
  readonly timezoneLabel = computed(() => availabilityTimezoneLabel(this.timezone()));
  readonly timezoneOptions = computed<readonly TimezoneOption[]>(() => {
    const zones = [...new Set(['UTC', ...this.timezones, this.timezone()])];
    return zones.map((timezone) => ({
      timezone,
      label: availabilityTimezoneLabel(timezone),
    }));
  });
  readonly filteredTimezones = computed(() => {
    const query = this.timezoneSearch().trim().toLocaleLowerCase();
    const matches = query
      ? this.timezoneOptions().filter(
          (option) =>
            option.label.toLocaleLowerCase().includes(query) ||
            option.timezone.toLocaleLowerCase().includes(query),
        )
      : this.timezoneOptions();
    return matches.slice(0, 40);
  });

  readonly dirty = computed(() => {
    const saved = this.saved();
    const savedTimezone = saved.timezone || this.browserTimezone();
    return (
      !sameSet(this.interests(), saved.interests) ||
      !sameSet(this.objectives(), saved.learningObjectives) ||
      !sameSet(this.availability().map(availabilityKey), saved.availability.map(availabilityKey)) ||
      this.timezone() !== savedTimezone
    );
  });
  readonly canSave = computed(() => this.dirty());

  constructor() {
    afterNextRender(() => this.browserTimezone.set(detectBrowserTimezone()));
    effect(() => {
      if (this.destroyRef.destroyed) return;
      this.dirtyChange.emit(this.dirty());
    });
    effect(() => {
      if (this.destroyRef.destroyed) return;
      this.canSaveChange.emit(this.canSave());
    });
  }

  toggleInterestOptions(): void {
    this.showAllInterests.update((open) => !open);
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

  isDayFullyAvailable(dayOfWeek: number): boolean {
    return this.slots.every((slot) => this.isAvailable(dayOfWeek, slot.code));
  }

  isSlotFullyAvailable(slot: AvailabilitySlot): boolean {
    return this.days.every((day) => this.isAvailable(day.dayOfWeek, slot));
  }

  toggleAvailability(dayOfWeek: number, slot: AvailabilitySlot): void {
    this.availability.update((current) =>
      current.some((entry) => entry.dayOfWeek === dayOfWeek && entry.slot === slot)
        ? current.filter((entry) => !(entry.dayOfWeek === dayOfWeek && entry.slot === slot))
        : [...current, { dayOfWeek, slot }],
    );
  }

  toggleAvailabilityDay(dayOfWeek: number): void {
    const removeDay = this.isDayFullyAvailable(dayOfWeek);
    this.availability.update((current) => {
      const withoutDay = current.filter((entry) => entry.dayOfWeek !== dayOfWeek);
      return removeDay
        ? withoutDay
        : [...withoutDay, ...this.slots.map(({ code }) => ({ dayOfWeek, slot: code }))];
    });
  }

  toggleAvailabilityColumn(slot: AvailabilitySlot): void {
    const removeSlot = this.isSlotFullyAvailable(slot);
    this.availability.update((current) => {
      const withoutSlot = current.filter((entry) => entry.slot !== slot);
      return removeSlot
        ? withoutSlot
        : [...withoutSlot, ...this.days.map(({ dayOfWeek }) => ({ dayOfWeek, slot }))];
    });
  }

  selectPreset(id: AvailabilityPresetId): void {
    const preset = this.presets.find((candidate) => candidate.id === id);
    if (preset) this.availability.set(preset.entries.map((entry) => ({ ...entry })));
  }

  clearAvailability(): void {
    this.availability.set([]);
  }

  toggleTimezonePicker(): void {
    this.timezonePickerOpen.update((open) => !open);
    this.timezoneSearch.set('');
    if (this.timezonePickerOpen()) {
      afterNextRender(() => this.timezoneInput()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  setTimezoneQuery(event: Event): void {
    this.timezoneSearch.set((event.target as HTMLInputElement).value);
  }

  selectTimezone(event: MatAutocompleteSelectedEvent): void {
    this.timezone.set(event.option.value as string);
    this.timezoneSearch.set('');
    this.timezonePickerOpen.set(false);
    this.timezoneToggle()?.nativeElement.focus();
  }

  /** The existing PATCH body for profile.store.patchSection. */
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
    this.timezone.set(saved.timezone || this.browserTimezone());
    this.timezoneSearch.set('');
    this.timezonePickerOpen.set(false);
  }
}
