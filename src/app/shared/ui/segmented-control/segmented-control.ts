import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';

export interface SegmentedOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
  /** Material icon name shown before the label (decorative). */
  readonly icon?: string;
  /**
   * Count shown after the label as "· N" (numbers capped at "99+"),
   * matching app-filter-chip-row. Omit (or pass null) to hide it.
   */
  readonly count?: number | string | null;
  readonly disabled?: boolean;
  /** Native id for the segment, where a surface or spec already names it. */
  readonly id?: string;
}

/**
 * The one shared segmented control for SadaFM (People sections,
 * Connections lists, achievement/invite filters, ...).
 *
 * Minimal API: `options`, `value`, `ariaLabel` (or `ariaLabelledBy`),
 * `disabled`, `fullWidth` and `valueChange`. It shares the
 * `--segmented-*` design tokens with app-filter-chip-row — same height,
 * pill radius, track, selected colour, label typography, count style
 * and spacing — so a segmented control and a filter chip row read as
 * the same control family on every surface. Scrollable many-option
 * filters stay on app-filter-chip-row; large choice cards (theme,
 * gender) stay local.
 */
@Component({
  selector: 'app-segmented-control',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonToggleModule, MatIconModule],
  templateUrl: './segmented-control.html',
  styleUrl: './segmented-control.scss',
})
export class SegmentedControl<T extends string = string> {
  private static nextId = 0;
  private readonly uid = SegmentedControl.nextId++;

  readonly options = input.required<readonly SegmentedOption<T>[]>();
  readonly value = input.required<T | null>();
  readonly ariaLabel = input<string>();
  readonly ariaLabelledBy = input<string>();
  readonly disabled = input(false);
  readonly fullWidth = input(true);
  readonly slidingIndicator = input(false);
  protected readonly selectedIndex = computed(() =>
    this.options().findIndex(({ value }) => value === this.value()),
  );
  readonly valueChange = output<T>();

  onValueChange(value: T | null): void {
    if (value !== null) {
      this.valueChange.emit(value);
    }
  }

  segmentId(option: SegmentedOption<T>): string {
    return option.id ?? `app-segmented-${this.uid}-${option.value.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  }

  countLabel(count: number | string): string {
    return typeof count === 'number' && count > 99 ? '99+' : String(count);
  }
}
