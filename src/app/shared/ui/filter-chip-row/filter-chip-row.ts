import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatChipsModule, type MatChipListboxChange } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';

export interface FilterChipOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
  /** Material icon name shown before the label (decorative). */
  readonly icon?: string;
  /**
   * Count shown after the label as "· N" (capped at "99+").
   * Omit (or pass null) to hide it; 0 is shown when passed.
   */
  readonly count?: number | null;
}

/**
 * The one shared single-select filter chip row for SadaFM.
 *
 * Minimal API: `options`, `value`, `ariaLabel` and `valueChange`.
 * Renders a Material `mat-chip-listbox` in a horizontally scrollable
 * row (scrollbar hidden, inline overscroll contained); the host is the
 * scroll container, so a consumer class on the host can still style
 * the surrounding surface (margin, container background, padding).
 *
 * The row always has a selection: re-tapping the selected chip (which
 * Material reports as a deselection) emits the first option's value,
 * matching the reset-to-"All" behaviour every consumer had locally.
 * Put the reset/all option first. The single-selection checkmark is
 * hidden by default, or visible when the consumer opts in.
 *
 * Multi-select chip groups (e.g. profile interests/objectives, which
 * cap and disable options) and display-only chip sets are deliberately
 * not this component; they stay local to their features.
 */
@Component({
  selector: 'app-filter-chip-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatChipsModule, MatIconModule],
  templateUrl: './filter-chip-row.html',
  styleUrl: './filter-chip-row.scss',
})
export class FilterChipRow<T extends string = string> {
  readonly options = input.required<readonly FilterChipOption<T>[]>();
  readonly value = input.required<T>();
  readonly showSelectionIndicator = input(false);
  readonly ariaLabel = input.required<string>();
  readonly valueChange = output<T>();

  onSelectionChange(event: MatChipListboxChange): void {
    const selected = this.options().find((option) => option.value === event.value);
    const next = selected?.value ?? this.options()[0]?.value;
    if (next !== undefined) {
      this.valueChange.emit(next);
    }
  }
}
