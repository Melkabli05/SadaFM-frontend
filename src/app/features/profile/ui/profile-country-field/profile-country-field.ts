import { Component, computed, linkedSignal, model } from '@angular/core';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { COUNTRY_CATALOG } from '../../../../core/utils/language-codes';
import { countryFlagCodeFor, displayCountryName } from '../../utils/profile-format.utils';

interface CountryOption {
  readonly code: string;
  readonly name: string;
  readonly flagCode: string;
  readonly searchText: string;
}

const COUNTRY_OPTIONS: readonly CountryOption[] = COUNTRY_CATALOG.map((entry) => {
  const name = displayCountryName(entry.code) || entry.name;
  return {
    code: entry.code,
    name,
    flagCode: entry.flagCode,
    searchText: `${name} ${entry.name} ${entry.code}`.toLowerCase(),
  };
}).sort((a, b) => a.name.localeCompare(b.name));

@Component({
  selector: 'app-profile-country-field',
  imports: [
    MatAutocompleteModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
  ],
  styles: `
    :host {
      display: contents;
    }

    .pe-flag-prefix {
      display: inline-flex;
      align-items: center;
      padding-inline-end: var(--sp-s);
    }

    .pe-country-option {
      display: inline-flex;
      align-items: center;
      gap: var(--sp-s);
    }
  `,
  template: `
    <mat-form-field class="full-width">
      <mat-label>Country</mat-label>
      @if (selectedCountryFlag(); as flagCode) {
        <span matTextPrefix class="pe-flag-prefix">
          <span [class]="'fi fi-' + flagCode" aria-hidden="true"></span>
        </span>
      }
      <input
        matInput
        id="profileCountryInput"
        type="text"
        [value]="countryQuery()"
        [matAutocomplete]="countryAuto"
        placeholder="Search country…"
        aria-label="Country"
        (input)="onCountryInput($event)"
        (blur)="onCountryBlur()"
      />
      @if (countryCode() || countryQuery()) {
        <button
          matIconButton
          matSuffix
          type="button"
          aria-label="Clear country"
          (click)="clearCountry()"
        >
          <mat-icon aria-hidden="true">close</mat-icon>
        </button>
      }
      <mat-autocomplete
        #countryAuto="matAutocomplete"
        (optionSelected)="onCountrySelected($event.option.value)"
      >
        <mat-option value="">Not set</mat-option>
        @for (country of filteredCountries(); track country.code) {
          <mat-option [value]="country.code">
            <span class="pe-country-option">
              <span [class]="'fi fi-' + country.flagCode" aria-hidden="true"></span>
              <span>{{ country.name }}</span>
            </span>
          </mat-option>
        }
      </mat-autocomplete>
    </mat-form-field>
  `,
})
export class ProfileCountryField {
  readonly countryCode = model<string>('');

  readonly countryQuery = linkedSignal<string>(() => {
    const code = this.countryCode();
    return code ? displayCountryName(code) : '';
  });

  readonly filteredCountries = computed<readonly CountryOption[]>(() => {
    const q = this.countryQuery().trim().toLowerCase();
    const currentName = this.countryCode() ? displayCountryName(this.countryCode()).toLowerCase() : '';
    if (!q || q === currentName) {
      return COUNTRY_OPTIONS.slice(0, 60);
    }
    return COUNTRY_OPTIONS.filter((opt) => opt.searchText.includes(q)).slice(0, 40);
  });

  readonly selectedCountryFlag = computed(() => countryFlagCodeFor(this.countryCode()));

  onCountryInput(event: Event): void {
    const value = event.target instanceof HTMLInputElement ? event.target.value : '';
    this.countryQuery.set(value);
    const trimmed = value.trim();
    if (!trimmed) {
      this.countryCode.set('');
      return;
    }
    const lower = trimmed.toLowerCase();
    const exact = COUNTRY_OPTIONS.find(
      (opt) => opt.name.toLowerCase() === lower || opt.code.toLowerCase() === lower,
    );
    if (exact) {
      this.countryCode.set(exact.code);
    }
  }

  onCountrySelected(code: string): void {
    this.countryCode.set(code);
    this.countryQuery.set(code ? displayCountryName(code) : '');
  }

  onCountryBlur(): void {
    const current = this.countryCode();
    this.countryQuery.set(current ? displayCountryName(current) : '');
  }

  syncQuery(): void {
    const current = this.countryCode();
    this.countryQuery.set(current ? displayCountryName(current) : '');
  }

  clearCountry(): void {
    this.countryCode.set('');
    this.countryQuery.set('');
  }
}
