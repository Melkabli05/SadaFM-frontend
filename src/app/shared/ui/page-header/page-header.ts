import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

export type PageHeaderVariant = 'page' | 'section';

/**
 * The one shared page/section header for SadaFM.
 *
 * Minimal API: `title`, optional `subtitle`, `headingLevel` (1 by default,
 * 2/3 for sections), `showBack` with an optional visible `backLabel`
 * (omit it for an icon-only back button) emitting `back`, and projected
 * actions. `variant="section"` only changes the type scale and gap; use
 * `app-section-header` for the section defaults. The remaining inputs
 * preserve surface-specific ids, aria labels and dialog-title semantics
 * where they already exist.
 *
 * Slots, in layout order:
 * - `[headerLeading]` inline before the title (live dot, activity icon)
 * - `[headerTitleMeta]` inline after the title (badge, status pill)
 * - `[headerSubtitle]` rich subtitle content instead of the string
 * - `[headerActions]` (or plain content) at the trailing edge
 *
 * Bespoke sizing stays with the surface through CSS variables on the
 * host: `--page-header-gap`, `--page-header-align`, `--page-header-wrap`,
 * `--page-header-copy-gap`, `--page-header-title-size`,
 * `--page-header-title-line-height`, `--page-header-title-weight`,
 * `--page-header-title-letter-spacing`, `--page-header-title-row-align`,
 * `--page-header-title-meta-margin-inline-start`,
 * `--page-header-title-color`, `--page-header-subtitle-size`,
 * `--page-header-subtitle-line-height`, `--page-header-subtitle-color`,
 * `--page-header-actions-gap`, `--page-header-back-display`,
 * `--page-header-back-color`, `--page-header-back-radius` and
 * `--page-header-back-padding-inline`.
 */
@Component({
  selector: 'app-page-header',
  imports: [MatButtonModule, MatDialogModule, MatIconModule, MatTooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.is-section]': "variant() === 'section'",
    // The static title="..." input would otherwise leak as a native tooltip.
    '[attr.title]': 'null',
  },
  templateUrl: './page-header.html',
  styleUrl: './page-header.scss',
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
  readonly headingLevel = input<1 | 2 | 3>(1);
  readonly variant = input<PageHeaderVariant>('page');
  readonly showBack = input(false);
  /** Visible back text; omit for an icon-only back button. */
  readonly backLabel = input<string | null>(null);
  /** Accessible back label; defaults to `backLabel`, then "Back". */
  readonly backAriaLabel = input<string | null>(null);
  readonly backIcon = input('arrow_back');
  readonly backTooltip = input<string | null>(null);
  readonly backId = input<string | null>(null);
  readonly titleId = input<string | null>(null);
  /** Render the title for assistive tech only (sr-only). */
  readonly titleHidden = input(false);
  readonly titleTabIndex = input<number | null>(null);
  /** Apply Material's mat-dialog-title to the heading (dialogs only). */
  readonly dialogTitle = input(false);

  readonly back = output<void>();

  readonly resolvedBackAriaLabel = computed(
    () => this.backAriaLabel() ?? this.backLabel() ?? 'Back',
  );
}
