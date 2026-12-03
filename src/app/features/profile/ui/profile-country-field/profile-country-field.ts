import { BreakpointObserver } from '@angular/cdk/layout';
import {
  Component,
  computed,
  ElementRef,
  inject,
  linkedSignal,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { MatAutocompleteModule, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  normalizeSearchText,
  partitionPickerOptions,
  type PickerOptionItem,
} from '../../../../core/utils/picker-search.utils';
import { getIndexedCountryOptions } from '../../../../shared/ui/searchable-picker-dialog/picker-catalogs';
import { openSearchablePicker } from '../../../../shared/ui/searchable-picker-dialog/searchable-picker-dialog';
import { countryFlagCodeFor, displayCountryName } from '../../utils/profile-format.utils';

@Component({
  selector: 'app-profile-country-field',
  imports: [
    MatAutocompleteModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatTooltipModule,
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

    .pe-suffix {
      display: inline-flex;
      align-items: center;
    }

    .pe-country-option {
      display: flex;
      align-items: center;
      gap: var(--sp-s);
      min-width: 0;
    }

    .pe-country-native {
      color: var(--muted);
      font-size: var(--mat-sys-body-small-size);
      unicode-bidi: isolate;
    }

    .pe-sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
      border: 0;
    }
  `,
  template: `
    @let part = partition();

    <mat-form-field class="full-width">
      <mat-label>Country</mat-label>
      @if (selectedCountryFlag(); as flagCode) {
        <span matTextPrefix class="pe-flag-prefix">
          <span [class]="'fi fi-' + flagCode" aria-hidden="true"></span>
        </span>
      }
      <input
        #countryInput
        matInput
        id="profileCountryInput"
        type="text"
        inputmode="search"
        enterkeyhint="done"
        autocomplete="off"
        autocapitalize="words"
        autocorrect="off"
        spellcheck="false"
        aria-autocomplete="list"
        [value]="countryQuery()"
        [matAutocomplete]="countryAuto"
        placeholder="Search country…"
        aria-label="Country"
        (focus)="onCountryFocus($event)"
        (input)="onCountryInput($event)"
        (blur)="onCountryBlur()"
      />
      <div matSuffix class="pe-suffix">
        @if (countryCode() || countryQuery()) {
          <button
            matIconButton
            type="button"
            id="clearCountryBtn"
            aria-label="Clear country"
            matTooltip="Clear country"
            (mousedown)="$event.preventDefault(); $event.stopPropagation()"
            (click)="clearCountry(true, $event)"
          >
            <mat-icon aria-hidden="true">close</mat-icon>
          </button>
        }
        <button
          matIconButton
          type="button"
          id="browseCountriesBtn"
          aria-label="Browse all countries"
          matTooltip="Browse countries"
          (mousedown)="$event.preventDefault(); $event.stopPropagation()"
          (click)="openBrowseDialog($event)"
        >
          <mat-icon aria-hidden="true">expand_more</mat-icon>
        </button>
      </div>
      <mat-autocomplete
        #countryAuto="matAutocomplete"
        (optionSelected)="onCountrySelected($event.option.value)"
      >
        @if (part.mode === 'browse') {
          <mat-option value="">Not set</mat-option>
          @if (part.popular.length > 0) {
            <mat-optgroup label="Popular">
              @for (country of part.popular; track country.value) {
                <mat-option [value]="country.value">
                  <span class="pe-country-option">
                    @if (country.flagCode; as cc) {
                      <span [class]="'fi fi-' + cc" aria-hidden="true"></span>
                    }
                    <span>{{ country.label }}</span>
                    @if (country.sublabel; as nat) {
                      <span class="pe-country-native" dir="auto">{{ nat }}</span>
                    }
                  </span>
                </mat-option>
              }
            </mat-optgroup>
          }
          @if (part.rest.length > 0) {
            <mat-optgroup label="All countries">
              @for (country of part.rest; track country.value) {
                <mat-option [value]="country.value">
                  <span class="pe-country-option">
                    @if (country.flagCode; as cc) {
                      <span [class]="'fi fi-' + cc" aria-hidden="true"></span>
                    }
                    <span>{{ country.label }}</span>
                    @if (country.sublabel; as nat) {
                      <span class="pe-country-native" dir="auto">{{ nat }}</span>
                    }
                  </span>
                </mat-option>
              }
            </mat-optgroup>
          }
        } @else {
          @for (country of part.results; track country.value) {
            <mat-option [value]="country.value">
              <span class="pe-country-option">
                @if (country.flagCode; as cc) {
                  <span [class]="'fi fi-' + cc" aria-hidden="true"></span>
                }
                <span>{{ country.label }}</span>
                @if (country.sublabel; as nat) {
                  <span class="pe-country-native" dir="auto">{{ nat }}</span>
                }
              </span>
            </mat-option>
          } @empty {
            <mat-option disabled value="">No matching countries</mat-option>
          }
        }
      </mat-autocomplete>
    </mat-form-field>
    <span class="pe-sr-only" role="status" aria-live="polite">{{ searchStatus() }}</span>
  `,
})
export class ProfileCountryField {
  private readonly dialog = inject(MatDialog);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly autocompleteTrigger = viewChild(MatAutocompleteTrigger);
  private readonly countryInputRef = viewChild<ElementRef<HTMLInputElement>>('countryInput');

  private readonly indexedCountries = getIndexedCountryOptions();

  readonly countryCode = model<string>('');
  private readonly editedSinceFocus = signal(false);

  readonly countryQuery = linkedSignal<string>(() => {
    const code = this.countryCode();
    return code ? displayCountryName(code) : '';
  });

  readonly partition = computed(() => {
    const q = this.countryQuery();
    const currentName = this.countryCode() ? displayCountryName(this.countryCode()) : '';
    const browseAll =
      !q.trim() || (!this.editedSinceFocus() && normalizeSearchText(q) === normalizeSearchText(currentName));
    return partitionPickerOptions(this.indexedCountries, q, {
      browseAll,
      maxSearchResults: 60,
    });
  });

  readonly filteredCountries = computed<readonly PickerOptionItem[]>(() => {
    const part = this.partition();
    return part.mode === 'browse' ? [...part.popular, ...part.rest] : part.results;
  });

  readonly searchStatus = computed(() => {
    const part = this.partition();
    if (part.mode !== 'search') return '';
    if (part.totalCount === 0) return 'No matching countries';
    return part.totalCount === 1 ? '1 matching country' : `${part.totalCount} matching countries`;
  });

  readonly selectedCountryFlag = computed(() => countryFlagCodeFor(this.countryCode()));

  onCountryFocus(event: FocusEvent): void {
    this.editedSinceFocus.set(false);
    const input = event.target;
    if (
      input instanceof HTMLInputElement &&
      input.value &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer: fine)').matches
    ) {
      try {
        input.select();
      } catch {
        // Ignore selection errors on unsupported environments.
      }
    }
  }

  onCountryInput(event: Event): void {
    this.editedSinceFocus.set(true);
    const value = event.target instanceof HTMLInputElement ? event.target.value : '';
    this.countryQuery.set(value);
    const normalized = normalizeSearchText(value);
    if (!normalized) {
      this.countryCode.set('');
      return;
    }
    const exact = this.indexedCountries.find(
      (entry) =>
        entry.normalizedCode === normalized ||
        entry.normalizedLabel === normalized ||
        entry.normalizedTerms.includes(normalized),
    );
    if (exact) {
      this.countryCode.set(exact.item.value);
    }
  }

  onCountrySelected(code: string): void {
    this.editedSinceFocus.set(false);
    this.countryCode.set(code);
    this.countryQuery.set(code ? displayCountryName(code) : '');
  }

  onCountryBlur(): void {
    this.editedSinceFocus.set(false);
    const current = this.countryCode();
    this.countryQuery.set(current ? displayCountryName(current) : '');
  }

  syncQuery(): void {
    this.editedSinceFocus.set(false);
    const current = this.countryCode();
    this.countryQuery.set(current ? displayCountryName(current) : '');
  }

  clearCountry(reopen = false, event?: Event): void {
    event?.stopPropagation();
    this.editedSinceFocus.set(false);
    this.countryCode.set('');
    this.countryQuery.set('');
    if (reopen) {
      this.countryInputRef()?.nativeElement.focus({ preventScroll: true });
      this.autocompleteTrigger()?.openPanel();
    }
  }

  openBrowseDialog(event?: Event): void {
    event?.stopPropagation();
    this.autocompleteTrigger()?.closePanel();
    this.countryInputRef()?.nativeElement.blur();
    if (event?.currentTarget instanceof HTMLElement) {
      event.currentTarget.focus({ preventScroll: true });
    }
    openSearchablePicker(this.dialog, this.breakpoints, {
      title: 'Choose country',
      searchLabel: 'Search countries',
      searchPlaceholder: 'Country, native name, or code…',
      allGroupLabel: 'All countries',
      emptyNoun: 'countries',
      options: this.indexedCountries,
      selectedValue: this.countryCode(),
      allowClear: true,
      clearLabel: 'Not set',
    }).subscribe((selected) => {
      if (selected !== undefined) {
        this.onCountrySelected(selected);
      }
    });
  }
}
