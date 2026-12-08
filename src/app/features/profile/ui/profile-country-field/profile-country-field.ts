import { BreakpointObserver } from '@angular/cdk/layout';
import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatAutocompleteModule, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { IonButton } from '@ionic/angular';
import { map } from 'rxjs';
import { isNative } from '../../../../core/native/platform';
import {
  normalizeSearchText,
  partitionPickerOptions,
  type PickerOptionItem,
} from '../../../../core/utils/picker-search.utils';
import { getIndexedCountryOptions } from '../../../../shared/ui/searchable-picker-dialog/picker-catalogs';
import { openSearchablePicker } from '../../../../shared/ui/searchable-picker-dialog/searchable-picker-dialog';
import { AppDialogService } from '../../../../core/services/app-dialog';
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
    IonButton,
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

    .pe-globe-prefix {
      color: var(--muted);
      padding-inline-end: var(--sp-xs);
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

    .pcf-mobile-shell {
      display: flex;
      align-items: center;
      gap: var(--sp-xs);
      width: 100%;
      min-width: 0;
    }

    .pcf-mobile-btn {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      justify-content: center;
      gap: 2px;
      flex: 1 1 auto;
      min-width: 0;
      min-height: 58px;
      padding: var(--sp-s) var(--sp-m);
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--r-m);
      background: var(--mat-sys-surface);
      color: var(--mat-sys-on-surface);
      font: inherit;
      text-align: left;
      cursor: pointer;
      touch-action: manipulation;
      transition:
        border-color 140ms ease,
        background-color 140ms ease;

      &:hover {
        border-color: var(--mat-sys-on-surface-variant);
        background: var(--mat-sys-surface-container-low);
      }

      &:focus-visible {
        outline: 2px solid var(--focus-ring);
        outline-offset: 2px;
        border-color: var(--mat-sys-primary);
      }
    }

    .pcf-native-picker {
      width: 100%;
      min-width: 0;
      min-height: 58px;
      margin: 0;
      --background: var(--mat-sys-surface);
      --background-hover: var(--mat-sys-surface-container-low);
      --border-color: var(--mat-sys-outline-variant);
      --border-radius: var(--r-m);
      --border-width: 1px;
      --color: var(--mat-sys-on-surface);
      --padding-start: var(--sp-m);
      --padding-end: var(--sp-m);
      font: inherit;
      letter-spacing: normal;
      text-transform: none;
    }

    .pcf-native-picker::part(native) {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      justify-content: center;
      text-align: start;
    }

    .pcf-mobile-kicker {
      font-size: var(--mat-sys-label-small-size);
      line-height: 1.2;
      color: var(--muted);
      font-weight: 500;
    }

    .pcf-mobile-value-row {
      display: flex;
      align-items: center;
      gap: var(--sp-s);
      width: 100%;
      min-width: 0;
    }

    .pcf-mobile-flag {
      width: var(--icon-m);
      height: var(--icon-s);
      border-radius: var(--r-xs);
      flex: 0 0 auto;
    }

    .pcf-mobile-fallback {
      font-size: var(--icon-m);
      width: var(--icon-m);
      height: var(--icon-m);
      color: var(--muted);
      flex: 0 0 auto;
    }

    .pcf-mobile-value {
      font-size: max(1rem, 16px);
      font-weight: 500;
      line-height: 1.3;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;

      &.is-placeholder {
        color: var(--muted);
        font-weight: 400;
      }
    }

    .pcf-mobile-native {
      font-size: var(--mat-sys-body-small-size);
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
      unicode-bidi: isolate;
    }

    .pcf-mobile-chevron {
      margin-inline-start: auto;
      flex: 0 0 auto;
      color: var(--muted);
    }

    .pcf-mobile-clear {
      flex: 0 0 auto;
      min-width: var(--touch-min);
      min-height: var(--touch-min);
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

    @media (prefers-reduced-motion: reduce) {
      .pcf-mobile-btn {
        transition: none;
      }
    }
  `,
  template: `
    @if (isMobilePicker()) {
      @let selectedOpt = selectedCountryOption();
      @let flagCode = selectedCountryFlag();
      <div class="pcf-mobile-shell">
        @if (useIonicControls) {
          <ion-button
            type="button"
            id="profileCountryPickerBtn"
            class="pcf-native-picker"
            expand="block"
            fill="outline"
            [disabled]="disabled()"
            aria-haspopup="dialog"
            [attr.aria-label]="mobilePickerAriaLabel()"
            (click)="openBrowseDialog($event)"
          >
            <span class="pcf-mobile-kicker">Country</span>
            <span class="pcf-mobile-value-row">
              @if (flagCode) {
                <span class="pcf-mobile-flag" [class]="'fi fi-' + flagCode" aria-hidden="true"></span>
              } @else {
                <mat-icon class="pcf-mobile-fallback" aria-hidden="true">public</mat-icon>
              }
              @if (selectedOpt) {
                <span class="pcf-mobile-value">{{ selectedOpt.label }}</span>
                @if (selectedOpt.sublabel; as sub) {
                  <span
                    class="pcf-mobile-native"
                    [attr.dir]="selectedOpt.rtlSublabel ? 'rtl' : 'auto'"
                  >
                    {{ sub }}
                  </span>
                }
              } @else {
                <span class="pcf-mobile-value is-placeholder">Choose country</span>
              }
              <mat-icon class="pcf-mobile-chevron" aria-hidden="true">expand_more</mat-icon>
            </span>
          </ion-button>
        } @else {
          <button
            type="button"
            id="profileCountryPickerBtn"
            class="pcf-mobile-btn"
            [disabled]="disabled()"
            aria-haspopup="dialog"
            [attr.aria-label]="mobilePickerAriaLabel()"
            (click)="openBrowseDialog($event)"
          >
            <span class="pcf-mobile-kicker">Country</span>
            <span class="pcf-mobile-value-row">
              @if (flagCode) {
                <span class="pcf-mobile-flag" [class]="'fi fi-' + flagCode" aria-hidden="true"></span>
              } @else {
                <mat-icon class="pcf-mobile-fallback" aria-hidden="true">public</mat-icon>
              }
              @if (selectedOpt) {
                <span class="pcf-mobile-value">{{ selectedOpt.label }}</span>
                @if (selectedOpt.sublabel; as sub) {
                  <span
                    class="pcf-mobile-native"
                    [attr.dir]="selectedOpt.rtlSublabel ? 'rtl' : 'auto'"
                  >
                    {{ sub }}
                  </span>
                }
              } @else {
                <span class="pcf-mobile-value is-placeholder">Choose country</span>
              }
              <mat-icon class="pcf-mobile-chevron" aria-hidden="true">expand_more</mat-icon>
            </span>
          </button>
        }
        @if (countryCode()) {
          <button
            matIconButton
            type="button"
            id="clearCountryBtn"
            class="pcf-mobile-clear"
            aria-label="Clear country"
            matTooltip="Clear country"
            [disabled]="disabled()"
            (click)="clearCountry(false, $event)"
          >
            <mat-icon aria-hidden="true">close</mat-icon>
          </button>
        }
      </div>
    } @else {
      @let part = partition();

      <mat-form-field class="full-width" subscriptSizing="dynamic">
        <mat-label>Country</mat-label>
        @if (selectedCountryFlag(); as flagCode) {
          <span matTextPrefix class="pe-flag-prefix">
            <span [class]="'fi fi-' + flagCode" aria-hidden="true"></span>
          </span>
        } @else {
          <mat-icon matTextPrefix class="pe-globe-prefix" aria-hidden="true">public</mat-icon>
        }
        <input
          #countryInput
          matInput
          id="profileCountryInput"
          type="text"
          [disabled]="disabled()"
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
          (keydown.enter)="onCountryEnter($event)"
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
              [disabled]="disabled()"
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
            [disabled]="disabled()"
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
            @if (countryCode()) {
              <mat-option value="">Not set</mat-option>
            }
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
                        <span
                          class="pe-country-native"
                          [attr.dir]="country.rtlSublabel ? 'rtl' : 'auto'"
                        >
                          {{ nat }}
                        </span>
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
                        <span
                          class="pe-country-native"
                          [attr.dir]="country.rtlSublabel ? 'rtl' : 'auto'"
                        >
                          {{ nat }}
                        </span>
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
                    <span
                      class="pe-country-native"
                      [attr.dir]="country.rtlSublabel ? 'rtl' : 'auto'"
                    >
                      {{ nat }}
                    </span>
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
    }
  `,
})
export class ProfileCountryField {
  private readonly dialog = inject(AppDialogService);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly autocompleteTrigger = viewChild(MatAutocompleteTrigger);
  private readonly countryInputRef = viewChild<ElementRef<HTMLInputElement>>('countryInput');

  private readonly indexedCountries = getIndexedCountryOptions();
  private readonly countryByCode = new Map(
    this.indexedCountries.map((entry) => [entry.item.value.toUpperCase(), entry.item]),
  );

  readonly isMobilePicker = toSignal(
    this.breakpoints
      .observe(['(max-width: 47.99rem)', '(pointer: coarse)'])
      .pipe(map((state) => state.matches || isNative())),
    { initialValue: isNative() },
  );
  readonly useIonicControls = isNative();

  readonly countryCode = model<string>('');
  readonly disabled = input(false);
  private readonly editedSinceFocus = signal(false);

  readonly countryQuery = linkedSignal<string>(() => {
    const code = this.countryCode();
    return code ? displayCountryName(code) : '';
  });

  readonly selectedCountryOption = computed<PickerOptionItem | null>(() => {
    const upper = this.countryCode().trim().toUpperCase();
    if (!upper) return null;
    const normalized = upper === 'EH' ? 'MA' : upper;
    return this.countryByCode.get(normalized) ?? null;
  });

  readonly mobilePickerAriaLabel = computed(() => {
    const opt = this.selectedCountryOption();
    return opt
      ? `Country: ${opt.label}. Choose country`
      : 'Country: Not set. Choose country';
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
    const exact = this.findExactCountry(normalized);
    if (exact) {
      this.countryCode.set(exact);
    }
  }

  onCountryEnter(event: Event): void {
    const trigger = this.autocompleteTrigger();
    if (trigger?.activeOption) {
      event.preventDefault();
      return;
    }
    const part = this.partition();
    if (part.mode !== 'search') return;

    const exact = this.findExactCountry(normalizeSearchText(this.countryQuery()));
    const matchCode = exact ?? (part.results.length === 1 ? part.results[0]!.value : null);
    if (matchCode) {
      event.preventDefault();
      this.onCountrySelected(matchCode);
      trigger?.closePanel();
    } else if (part.results.length > 1) {
      event.preventDefault();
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
    if (reopen && !this.isMobilePicker()) {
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
      fallbackIcon: 'public',
    }).subscribe((selected) => {
      if (selected !== undefined) {
        this.onCountrySelected(selected);
      }
    });
  }

  private findExactCountry(normalized: string): string | null {
    if (!normalized) return null;
    const exact = this.indexedCountries.find(
      (entry) =>
        entry.normalizedCode === normalized ||
        entry.normalizedLabel === normalized ||
        entry.normalizedTerms.includes(normalized),
    );
    return exact ? exact.item.value : null;
  }
}
